"""Phase 3 state machine, streaming transport, and independent numerical gates."""
import asyncio
from functools import lru_cache
import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
import torch
from pydantic import ValidationError
from fastapi.testclient import TestClient
from app.core.config import ArtifactPaths, FEATURES
from app.main import create_app
from app.schemas.replay import CreateSession, PredictionEvent, TelemetryEvent
from app.services.predictions import PredictionService
from app.services.replay import ReplayDataset, ReplayService, ReplayError
from app.websocket.manager import SubscriptionManager
from tests.support import detector, splits, windows


@lru_cache(maxsize=1)
def replay_dataset():
    return ReplayDataset.load()


class ReplayEngineTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.service = ReplayService(replay_dataset(), PredictionService(detector()))

    async def asyncTearDown(self):
        await self.service.shutdown()

    def session(self, runs=None, speed=5.0):
        return self.service.create(CreateSession(run_ids=runs, observations_per_second=speed))

    async def test_unique_idle_sessions(self):
        a, b = self.session(), self.session()
        self.assertNotEqual(a.session_id, b.session_id)
        self.assertIsNot(a.buffer, b.buffer)
        self.assertEqual(a.view().status, "idle")
        self.assertEqual(a.view().mode, "dataset_replay")
        self.assertEqual(a.cursor, 0)
        self.assertEqual(a.view().total_observations, 3167)

    async def test_speed_and_run_validation(self):
        for speed in (0, -1, 101, float("nan"), float("inf"), True, "5"):
            with self.subTest(speed=speed), self.assertRaises(ValidationError):
                CreateSession(observations_per_second=speed)
        for runs in ([], [4, 4]):
            with self.assertRaises(ValidationError):
                CreateSession(run_ids=runs)
        with self.assertRaises(ReplayError):
            self.session([999])
        with self.assertRaises(ReplayError):
            self.service.get("unknown")
        a = self.session([4])
        await self.service.control(a.session_id, "speed", 10.0)
        self.assertEqual(a.speed, 10)

    async def test_start_pause_resume_stop_and_independence(self):
        a, b = self.session([4], 0.5), self.session([6], 0.5)
        await self.service.control(a.session_id, "start")
        for _ in range(100):
            if a.cursor:
                break
            await asyncio.sleep(.01)
        self.assertEqual(a.cursor, 1)
        paused = await self.service.control(a.session_id, "pause")
        self.assertEqual(paused.status, "paused")
        self.assertEqual(await self.service.advance(a), [])
        self.assertEqual(a.cursor, paused.cursor)
        self.assertEqual(b.cursor, 0)
        resumed = await self.service.control(a.session_id, "start")
        self.assertEqual(resumed.status, "playing")
        stopped = await self.service.control(a.session_id, "stop")
        self.assertEqual(stopped.status, "stopped")
        self.assertEqual(stopped.buffer_size, 0)
        self.assertEqual(b.status, "idle")
        self.assertEqual(len(b.buffer), 0)

    async def test_warmup_and_deterministic_order(self):
        a = self.session([4])
        a.status = "playing"
        for index in range(10):
            events = await self.service.advance(a)
            telemetry = events[0]
            TelemetryEvent.model_validate(telemetry)
            self.assertEqual(telemetry["source_index"], a.rows[index].source_index)
            self.assertEqual(telemetry["raw_row_id"], a.rows[index].raw_row_id)
            self.assertEqual(telemetry["recorded_time"], a.rows[index].recorded_time)
            self.assertEqual(telemetry["buffer_size"], index + 1)
            self.assertEqual(telemetry["window_ready"], index == 9)
            predictions = [e for e in events if e["event_type"] == "prediction"]
            self.assertEqual(len(predictions), int(index == 9))
        self.assertEqual(a.emitted_predictions, 1)

    async def test_run_boundary_resets_buffer(self):
        a = self.session([4, 6])
        # Last 10 observations of run 4, then first 10 of run 6.
        start = next(i for i, row in enumerate(a.rows) if row.run_id == 6) - 10
        await self.service.control(a.session_id, "seek", a.rows[start].source_index)
        a.status = "playing"
        for index in range(20):
            events = await self.service.advance(a)
            expected_size = index + 1 if index < 10 else index - 9
            self.assertEqual(events[0]["buffer_size"], expected_size)
            for event in events:
                if event["event_type"] == "prediction":
                    self.assertIn(index, (9, 19))
                    runs = {self.service.dataset.rows[i].run_id for i in event["window_source_indices"]}
                    self.assertEqual(runs, {event["run_id"]})
        self.assertEqual(a.emitted_predictions, 2)

    async def test_restart_seek_clear_only_selected_session(self):
        a, b = self.session([4, 6]), self.session([4])
        a.status = b.status = "playing"
        for _ in range(5):
            await self.service.advance(a)
            await self.service.advance(b)
        await self.service.control(a.session_id, "restart")
        self.assertEqual((a.cursor, len(a.buffer), a.emitted_observations, a.status), (0, 0, 0, "idle"))
        self.assertEqual((b.cursor, len(b.buffer)), (5, 5))
        run6 = next(r for r in a.rows if r.run_id == 6)
        await self.service.control(a.session_id, "seek", run6.source_index)
        self.assertEqual(a.view().next_source_index, run6.source_index)
        self.assertEqual((len(a.buffer), a.status, a.current_run_id), (0, "paused", None))
        with self.assertRaises(ReplayError):
            await self.service.control(a.session_id, "seek", 999999)

    async def test_prediction_schema_and_alert_rule(self):
        for run, code in [(4, 0), (6, 1)]:
            a = self.session([run])
            a.status = "playing"
            for _ in range(10):
                events = await self.service.advance(a)
            prediction = next(e for e in events if e["event_type"] == "prediction")
            PredictionEvent.model_validate(prediction)
            self.assertEqual(prediction["prediction_code"], code)
            self.assertEqual(prediction["recorded_ground_truth_code"], code)
            self.assertEqual(prediction["mode"], "dataset_replay")
            self.assertEqual(prediction["threshold"], .5)
            self.assertEqual(sum(e["event_type"] == "alert" for e in events), code)

    async def test_completion_delete_and_limits(self):
        a = self.session([6])
        await self.service.control(a.session_id, "seek", a.rows[-1].source_index)
        a.status = "playing"
        events = await self.service.advance(a)
        self.assertEqual(events[-1]["event_type"], "replay_complete")
        self.assertEqual(a.status, "completed")
        with self.assertRaises(ReplayError):
            await self.service.control(a.session_id, "start")
        await self.service.delete(a.session_id)
        with self.assertRaises(ReplayError):
            self.service.get(a.session_id)
        self.service.max_sessions = 1
        self.session([4])
        with self.assertRaises(ReplayError):
            self.session([6])

    async def test_inference_error_stops_safely(self):
        a = self.session([4]); a.status = "playing"
        for _ in range(9):
            await self.service.advance(a)
        with patch.object(self.service.predictions, "predict", side_effect=RuntimeError("C:/private/checkpoint.pt")):
            with self.assertLogs("app.services.replay", level="ERROR"):
                events = await self.service.advance(a)
        self.assertEqual(a.status, "stopped")
        self.assertEqual(len(a.buffer), 0)
        error = next(e for e in events if e["event_type"] == "error")
        self.assertNotIn("private", str(error))
        self.assertEqual(error["mode"], "dataset_replay")

    async def test_slow_client_queue_bounded(self):
        manager = SubscriptionManager(queue_size=2)
        queue = manager.subscribe("test")
        event = {"generation": 0, "event_sequence": 1, "mode": "dataset_replay"}
        for _ in range(3):
            manager.publish("test", event)
        self.assertEqual(queue.qsize(), 1)
        self.assertEqual((await queue.get())["code"], "slow_consumer")
        self.assertNotIn("test", manager.subscribers)


class StreamingNumericalTests(unittest.IsolatedAsyncioTestCase):
    async def test_held_out_streaming_gate(self):
        locked = detector()
        frame = splits()[2]
        fixture = windows(frame)
        saved = pd.read_csv(ArtifactPaths().predictions)
        source = pd.read_csv(ArtifactPaths().dataset)
        raw_to_source = dict(zip(source.raw_row_id, range(len(source))))
        expected_indices = np.asarray([[raw_to_source[int(frame.iloc[p].raw_row_id)]
            for p in positions] for positions in fixture.source_positions])
        with torch.no_grad():
            full_logits = locked.model(torch.tensor(fixture.windows)).numpy().copy()
        independent = np.asarray([locked.predict(window[None]).probability_dos[0]
            for window in fixture.windows], dtype=np.float32)
        service = ReplayService(replay_dataset(), PredictionService(locked))
        session = service.create(CreateSession(run_ids=[4, 6, 7, 10, 12]))
        session.status = "playing"  # Drive the production advancement method without wall-clock delays.
        observed_logits, observed_inputs, feature_orders, predictions, alerts = [], [], [], [], []
        original_transform = locked.preprocessor.transform
        original_predict = locked.predict

        def inspect_transform(observations):
            feature_orders.append(tuple(observations.columns))
            return original_transform(observations)

        def inspect_predict(values):
            observed_inputs.append(values.copy())
            return original_predict(values)

        hook = locked.model.register_forward_hook(lambda module, args, output: observed_logits.append(output.detach().numpy().copy()))
        try:
            with patch("torch.load", side_effect=AssertionError("Checkpoint reload forbidden")), \
                 patch.object(locked.preprocessor, "transform", side_effect=inspect_transform), \
                 patch.object(locked, "predict", side_effect=inspect_predict):
                while session.status == "playing":
                    for event in await service.advance(session):
                        if event["event_type"] == "prediction":
                            predictions.append(event)
                        elif event["event_type"] == "alert":
                            alerts.append(event)
        finally:
            hook.remove()
            await service.shutdown()
        self.assertEqual(len(predictions), 1359)
        self.assertTrue(all(names == FEATURES for names in feature_orders))
        # Explicitly excludes target, Label, Attack, Scenario, identifiers and time.
        forbidden = {"target", "Label", "Attack", "Scenario", "run_id", "raw_row_id", "time", "time_numeric"}
        self.assertTrue(all(not forbidden.intersection(names) for names in feature_orders))
        np.testing.assert_array_equal(np.concatenate(observed_inputs), fixture.windows)
        np.testing.assert_array_equal(np.concatenate(observed_logits), full_logits)
        np.testing.assert_array_equal([e["window_source_indices"] for e in predictions], expected_indices)
        for event in predictions:
            self.assertEqual(set(source.iloc[event["window_source_indices"]].run_id), {event["run_id"]})
        labels = np.asarray([e["recorded_ground_truth_code"] for e in predictions])
        classes = np.asarray([e["prediction_code"] for e in predictions])
        probabilities = np.asarray([e["dos_probability"] for e in predictions], dtype=np.float32)
        expected = saved.probability_dos.to_numpy(dtype=np.float32)
        np.testing.assert_array_equal(labels, saved.y_true.to_numpy())
        np.testing.assert_array_equal(classes, saved.prediction.to_numpy())
        np.testing.assert_array_equal(probabilities, independent)
        ulps = np.abs(probabilities.view(np.int32).astype(np.int64) - expected.view(np.int32).astype(np.int64))
        self.assertLessEqual(int(ulps.max()), 2)
        self.assertEqual(int((classes == 0).sum()), 1142)
        self.assertEqual(int((classes == 1).sum()), 217)
        self.assertEqual(int((classes == labels).sum()), 1359)
        self.assertEqual(len(alerts), 217)
        self.assertTrue(all(e["prediction_code"] == 1 for e in alerts))
        difference = np.abs(probabilities - expected)
        print('STREAMING GATE: windows=1359; Benign=1142; DoS=217; correct=1359; exact input/logit/order/single-window equality')
        print(f'Streaming-vs-saved differing probabilities: {np.count_nonzero(difference)}')
        print(f'Streaming-vs-saved maximum absolute probability difference: {float(difference.max())}')
        print(f'Streaming-vs-saved mean absolute probability difference: {float(difference.mean())}')
        print(f'Maximum float32 ULP difference: {int(ulps.max())}')


class ReplayAPITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.client = TestClient(cls.app)
        cls.client.__enter__()
        cls.addClassCleanup(cls.client.__exit__, None, None, None)

    def setUp(self):
        response = self.client.post('/api/v1/replay/sessions', json={'run_ids': [6], 'observations_per_second': 100.0})
        self.assertEqual(response.status_code, 201, response.text)
        self.session = response.json()
        self.url = '/api/v1/replay/sessions/' + self.session['session_id']
        self.ws = '/api/v1/replay/ws/' + self.session['session_id']

    def tearDown(self):
        self.client.delete(self.url)

    def test_rest_lifecycle(self):
        self.assertEqual(self.session['status'], 'idle')
        self.assertEqual(self.session['mode'], 'dataset_replay')
        for action, state in [('start','playing'),('pause','paused'),('start','playing'),('stop','stopped'),('restart','idle')]:
            response = self.client.post(self.url + '/' + action)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()['status'], state)
        status = self.client.get(self.url).json()
        self.assertEqual(status['cursor'], 0)
        self.assertEqual(status['buffer_size'], 0)
        self.assertEqual(self.client.post(self.url + '/speed', json={'observations_per_second': 10.0}).json()['observations_per_second'], 10)
        self.assertEqual(self.client.post(self.url + '/seek', json={'source_index': self.session['next_source_index']}).json()['buffer_size'], 0)

    def test_invalid_requests(self):
        for speed in (0, 101, 'fast', True):
            response = self.client.post('/api/v1/replay/sessions', json={'observations_per_second': speed})
            self.assertEqual(response.status_code, 422)
            self.assertEqual(response.json()['mode'], 'dataset_replay')
        response = self.client.get('/api/v1/replay/sessions/unknown')
        self.assertEqual(response.status_code, 404)
        self.assertNotIn('OneDrive', response.text)

    def test_websocket_order_warmup_prediction_completion(self):
        with self.client.websocket_connect(self.ws) as ws:
            self.assertEqual(ws.receive_json()['event_type'], 'replay_status')
            with patch('torch.load', side_effect=AssertionError('WebSocket checkpoint reload forbidden')):
                self.client.post(self.url + '/start')
                telemetry, predictions, alerts, events = [], [], [], []
                for _ in range(250):
                    event = ws.receive_json()
                    events.append(event)
                    self.assertEqual(event['mode'], 'dataset_replay')
                    if event['event_type'] == 'telemetry':
                        telemetry.append(event)
                    if event['event_type'] == 'prediction':
                        self.assertGreaterEqual(len(telemetry), 10)
                        predictions.append(event)
                    if event['event_type'] == 'alert':
                        alerts.append(event)
                    if event['event_type'] == 'replay_complete':
                        break
                else:
                    self.fail('Missing completion event')
            self.assertEqual(len(telemetry), 67)
            self.assertEqual(len(predictions), 58)
            self.assertEqual(len(alerts), 58)
            self.assertEqual([t['buffer_size'] for t in telemetry[:10]], list(range(1,11)))
            self.assertEqual([t['window_ready'] for t in telemetry[:10]], [False]*9+[True])
            sequence = [e['event_sequence'] for e in events]
            self.assertEqual(sequence, sorted(set(sequence)))
            indices = [t['source_index'] for t in telemetry]
            self.assertEqual(indices, list(range(indices[0], indices[0]+67)))

    def test_disconnect_reconnect_and_unknown(self):
        with self.client.websocket_connect(self.ws) as ws:
            self.assertEqual(ws.receive_json()['status'], 'idle')
        self.assertEqual(self.client.post(self.url + '/start').status_code, 200)
        with self.client.websocket_connect(self.ws) as ws:
            self.assertIn(ws.receive_json()['status'], ('playing', 'completed'))
            self.client.post(self.url + '/pause')
            while True:
                event = ws.receive_json()
                if event['event_type'] == 'replay_status' and event['status'] == 'paused':
                    break
        self.assertEqual(self.client.get(self.url).json()['status'], 'paused')
        with self.client.websocket_connect('/api/v1/replay/ws/unknown') as ws:
            error = ws.receive_json()
            self.assertEqual(error['event_type'], 'error')
            self.assertEqual(error['code'], 'session_not_found')
            self.assertEqual(error['mode'], 'dataset_replay')

    def test_websocket_stop_restart_status(self):
        with self.client.websocket_connect(self.ws) as ws:
            ws.receive_json()
            for action, expected in [('stop','stopped'),('restart','idle')]:
                self.client.post(self.url + '/' + action)
                event = ws.receive_json()
                self.assertEqual(event['status'], expected)
                self.assertEqual(event['buffer_size'], 0)
