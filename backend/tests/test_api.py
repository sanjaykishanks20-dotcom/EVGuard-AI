"""Real held-out windows exercise the complete HTTP-to-detector path."""
import copy
import json
import unittest
from unittest.mock import patch
import numpy as np
from fastapi.testclient import TestClient
from app.core.config import FEATURES
from app.inference.detector import Detector
from app.main import create_app
from app.schemas.prediction import PredictionRequest
from tests.support import splits


class APITests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_app()
        cls.loader_patch = patch("app.main.Detector", wraps=Detector)
        cls.loader = cls.loader_patch.start()
        cls.addClassCleanup(cls.loader_patch.stop)
        cls.client = TestClient(cls.app, raise_server_exceptions=False)
        cls.client.__enter__()
        cls.addClassCleanup(cls.client.__exit__, None, None, None)
        test = splits()[2]
        cls.payloads = {}
        for target in (0, 1):
            run = next(group for _, group in test.groupby("run_id", sort=False)
                       if len(group) >= 10 and (group.target == target).all())
            rows = run.iloc[:10].loc[:, list(FEATURES)]
            cls.payloads[target] = {"observations": json.loads(rows.to_json(orient="records", double_precision=15))}

    def assert_safe_error(self, response, status, code):
        self.assertEqual(response.status_code, status, response.text)
        self.assertEqual(response.json()["error"]["code"], code)
        for forbidden in ("C:\\", "C:/", "OneDrive", "Traceback", "model_state_dict", "/private/"):
            self.assertNotIn(forbidden, response.text)

    def test_health_no_inference(self):
        with patch.object(self.app.state.detector, "predict", side_effect=AssertionError("Health inference forbidden")):
            response = self.client.get("/api/v1/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok", "service": "EVGuard AI", "mode": "inference-ready"})

    def test_model_metadata(self):
        response = self.client.get("/api/v1/model")
        self.assertEqual(response.status_code, 200)
        info = response.json()
        for key, expected in {"num_features": 33, "window_size": 10, "stride": 1,
                              "threshold": 0.5, "parameters": 69185, "classes": ["Benign", "DoS"],
                              "device": "cpu", "status": "ready"}.items():
            self.assertEqual(info[key], expected)
        self.assertNotIn("checkpoint", response.text)
        self.assertNotIn("OneDrive", response.text)

    def check_real_window(self, code):
        payload = self.payloads[code]
        # Same single-window call verifies HTTP preserves the full returned float.
        expected = self.app.state.prediction_service.predict(PredictionRequest.model_validate(payload))
        response = self.client.post("/api/v1/predict", json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        result = response.json()
        self.assertEqual(result["prediction_code"], code)
        self.assertEqual(result["prediction"], ["Benign", "DoS"][code])
        self.assertEqual(result["dos_probability"], expected.dos_probability)
        self.assertEqual(result["threshold"], 0.5)
        self.assertEqual(result["window_size"], 10)
        self.assertEqual(result["dos_probability"] >= 0.5, bool(code))
        print(f"API real {'DoS' if code else 'Benign'} window: {result}")

    def test_real_benign_window(self):
        self.check_real_window(0)

    def test_real_dos_window(self):
        self.check_real_window(1)

    def test_wrong_lengths(self):
        for length in (0, 9, 11):
            with self.subTest(length=length):
                rows = (self.payloads[0]["observations"] * 2)[:length]
                self.assert_safe_error(self.client.post("/api/v1/predict", json={"observations": rows}), 422, "invalid_request")

    def test_missing_feature(self):
        payload = copy.deepcopy(self.payloads[0])
        del payload["observations"][3][FEATURES[0]]
        response = self.client.post("/api/v1/predict", json=payload)
        self.assert_safe_error(response, 422, "invalid_request")
        self.assertTrue(any(item["code"] == "missing" for item in response.json()["error"]["issues"]))

    def test_malformed_and_extra_fields(self):
        self.assert_safe_error(self.client.post("/api/v1/predict", content="{", headers={"Content-Type": "application/json"}), 422, "invalid_request")
        for value in ([], {}, True):
            payload = copy.deepcopy(self.payloads[0])
            payload["observations"][0][FEATURES[0]] = value
            self.assert_safe_error(self.client.post("/api/v1/predict", json=payload), 422, "invalid_request")
        for field in ("target", "run_id", "C:\\private\\checkpoint.pt"):
            payload = copy.deepcopy(self.payloads[0])
            payload["observations"][0][field] = 1
            self.assert_safe_error(self.client.post("/api/v1/predict", json=payload), 422, "invalid_request")

    def test_saved_median_recovery_and_feature_order(self):
        payload = copy.deepcopy(self.payloads[0])
        payload["observations"][0][FEATURES[0]] = None
        payload["observations"][1][FEATURES[0]] = "not numeric"
        equivalent = copy.deepcopy(payload)
        median = float(self.app.state.detector.artifacts.medians[FEATURES[0]])
        for index in (0, 1):
            equivalent["observations"][index][FEATURES[0]] = median
        payload["observations"] = [dict(reversed(list(row.items()))) for row in payload["observations"]]
        actual = self.client.post("/api/v1/predict", json=payload)
        expected = self.client.post("/api/v1/predict", json=equivalent)
        self.assertEqual(actual.status_code, 200, actual.text)
        self.assertEqual(actual.json(), expected.json())

    def test_unrecoverable_values(self):
        payload = copy.deepcopy(self.payloads[0])
        payload["observations"][0][FEATURES[0]] = "inf"
        self.assert_safe_error(self.client.post("/api/v1/predict", json=payload), 422, "unusable_telemetry")

    def test_one_detector_no_request_reload(self):
        initial = self.app.state.detector
        with patch("torch.load", side_effect=AssertionError("Request checkpoint reload forbidden")):
            for code in (0, 1, 0):
                response = self.client.post("/api/v1/predict", json=self.payloads[code])
                self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.loader.call_count, 1)
        self.assertIs(self.app.state.detector, initial)

    def test_uninitialized_detector(self):
        detector = self.app.state.detector
        self.app.state.detector = None
        try:
            self.assert_safe_error(self.client.get("/api/v1/model"), 503, "detector_unavailable")
            self.assert_safe_error(self.client.post("/api/v1/predict", json=self.payloads[0]), 503, "detector_unavailable")
        finally:
            self.app.state.detector = detector

    def test_unexpected_failure_sanitized(self):
        with patch.object(self.app.state.detector, "predict", side_effect=RuntimeError("C:\\private\\checkpoint.pt")):
            with self.assertLogs("app.api.errors", level="ERROR"):
                response = self.client.post("/api/v1/predict", json=self.payloads[0])
        self.assert_safe_error(response, 500, "internal_error")

    def test_cors(self):
        for origin, allowed in [("http://localhost:3000", True), ("https://untrusted.example", False)]:
            response = self.client.options("/api/v1/predict", headers={
                "Origin": origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type",
            })
            self.assertEqual(response.headers.get("access-control-allow-origin"), origin if allowed else None)

    def test_openapi_and_docs(self):
        self.assertEqual(self.client.get("/docs").status_code, 200)
        schema = self.client.get("/openapi.json").json()
        observation = schema["components"]["schemas"]["HostObservation"]
        self.assertEqual(set(observation["required"]), set(FEATURES))
        self.assertFalse(observation["additionalProperties"])
        observations = schema["components"]["schemas"]["PredictionRequest"]["properties"]["observations"]
        self.assertEqual(observations["minItems"], 10)
        self.assertEqual(observations["maxItems"], 10)


class StartupTests(unittest.TestCase):
    def test_startup_failure_aborts(self):
        app = create_app()
        with patch("app.main.Detector", side_effect=RuntimeError("artifact failure")):
            with self.assertLogs("app.main", level="ERROR"):
                with self.assertRaisesRegex(RuntimeError, "startup aborted"):
                    with TestClient(app):
                        self.fail("Startup must not succeed")
        self.assertIsNone(app.state.detector)
