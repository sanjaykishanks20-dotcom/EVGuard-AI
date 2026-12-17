"""Phase 7 readiness, failure isolation, cleanup and async service checks."""
from concurrent.futures import ThreadPoolExecutor
from threading import Event
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.research_main import create_research_app


class ReleaseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_research_app()
        cls.client = TestClient(cls.app, raise_server_exceptions=False)
        cls.client.__enter__()

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def test_readiness_is_explicit_and_does_not_infer_or_reload(self):
        detector = self.app.state.multiclass_detector
        with patch.object(detector, "predict", side_effect=AssertionError("No inference in health")):
            for _ in range(3):
                self.assertEqual(self.client.get("/api/v1/health").status_code, 200)
                response = self.client.get("/api/v1/research/health")
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.json()["multiclass_ready"])
                self.assertTrue(response.json()["occlusion_ready"])
                self.assertTrue(response.json()["multiclass_experimental"])
                self.assertIs(self.app.state.multiclass_detector, detector)
                self.assertNotIn("C:\\", response.text)

    def test_unavailable_research_is_503_and_production_remains_available(self):
        with patch.object(self.app.state, "multiclass_detector", None):
            self.assertEqual(self.client.get("/api/v1/research/health").status_code, 503)
            response = self.client.get("/api/v1/research/multiclass/contract")
            self.assertEqual(response.status_code, 503)
            self.assertNotIn("dataset_replay", response.text)
            self.assertEqual(self.client.get("/api/v1/health").status_code, 200)

    def test_errors_describe_correct_contract_without_paths_or_payloads(self):
        response = self.client.post("/api/v1/research/multiclass/predict", json={"observations": [], "C:\\private\\checkpoint": "secret"})
        self.assertEqual(response.status_code, 422)
        self.assertIn("96 research", response.json()["error"]["message"])
        self.assertNotIn("33 required", response.text)
        self.assertNotIn("private", response.text)
        self.assertNotIn("secret", response.text)
        response = self.client.post("/api/v1/research/explain", json={})
        self.assertIn("source indices", response.json()["error"]["message"])
        self.assertNotIn("33 required", response.text)
        response = self.client.post("/api/v1/predict", json={})
        self.assertIn("33 required", response.json()["error"]["message"])

    def test_repeated_sessions_release_tasks_and_subscribers(self):
        service = self.app.state.replay_service
        for _ in range(3):
            sid = self.client.post("/api/v1/replay/sessions", json={"run_ids": [6]}).json()["session_id"]
            with self.client.websocket_connect(f"/api/v1/replay/ws/{sid}") as socket:
                self.assertEqual(socket.receive_json()["event_type"], "replay_status")
                self.assertEqual(self.client.delete(f"/api/v1/replay/sessions/{sid}").status_code, 200)
            self.assertNotIn(sid, service.sessions)
            self.assertNotIn(sid, service.connections.subscribers)

    def test_research_work_does_not_block_health_event_loop(self):
        # Pause the real CPU worker at its entry; health must respond before it is released.
        entered, release = Event(), Event()
        detector = self.app.state.multiclass_detector
        original = detector.predict
        from app.research.multiclass_verification import saved_windows
        _, frames = saved_windows(detector)

        def held(observations):
            entered.set()
            if not release.wait(15):
                raise RuntimeError("Test release timed out")
            return original(observations)

        with patch.object(detector, "predict", side_effect=held), ThreadPoolExecutor(max_workers=2) as pool:
            prediction = pool.submit(self.client.post, "/api/v1/research/multiclass/predict", json={"observations": frames[0].to_dict("records")})
            try:
                self.assertTrue(entered.wait(10))
                health = pool.submit(self.client.get, "/api/v1/research/health")
                self.assertEqual(health.result(timeout=5).status_code, 200)
                self.assertFalse(prediction.done())
            finally:
                release.set()
            self.assertEqual(prediction.result(timeout=10).status_code, 200)


class ReleaseStartupTests(unittest.TestCase):
    def test_failed_reproduction_prevents_research_startup(self):
        with patch("app.research_main.verify", side_effect=ValueError("Gate deliberately failed")):
            app = create_research_app()
            with self.assertRaisesRegex(ValueError, "Gate deliberately failed"):
                with TestClient(app):
                    self.fail("Failed verification must not serve requests")
            self.assertIsNone(app.state.multiclass_detector)
            self.assertIsNone(app.state.detector)


if __name__ == "__main__":
    unittest.main()
