"""Real-model XAI and deterministic source-fidelity checks; no retraining."""
import importlib.util
from pathlib import Path
import time
import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
import torch
from fastapi.testclient import TestClient
from app.core.config import FEATURES
from app.research_main import create_research_app
from app.research.occlusion import explain_window


class ResearchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.application = create_research_app()
        cls.client = TestClient(cls.application)
        cls.client.__enter__()
        cls.detector = cls.application.state.detector
        cls.rows = [row for row in cls.application.state.replay_service.dataset.rows if row.run_id == 6][:10]

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def test_real_occlusion_matches_independent_perturbations_and_preserves_model(self):
        observations = [dict(row.features) for row in self.rows]
        window = self.detector.preprocessor.transform(pd.DataFrame(observations))[None]
        before = self.detector.predict(window).probability_dos.copy()
        weights = {key: tensor.clone() for key, tensor in self.detector.model.state_dict().items()}
        with patch.object(self.detector, "predict", wraps=self.detector.predict) as calls:
            result = explain_window(self.detector, observations)
            self.assertEqual(calls.call_count, 46)
            self.assertTrue(all(call.args[0].shape == (1, 10, 33) for call in calls.call_args_list))
        self.assertEqual(result["dos_probability"], float(before[0]))
        self.assertEqual([row["feature"] for row in result["features"]], list(FEATURES))
        for attribution in result["features"]:
            altered = pd.DataFrame(observations)
            altered[attribution["feature"]] = self.detector.artifacts.medians[attribution["feature"]]
            probability = float(self.detector.predict(self.detector.preprocessor.transform(altered)[None]).probability_dos[0])
            self.assertEqual(attribution["occluded_probability"], probability)
            self.assertEqual(attribution["delta"], float(before[0]) - probability)
        for attribution in result["timesteps"]:
            altered = pd.DataFrame(observations).astype(float)
            altered.loc[attribution["observation"] - 1, list(FEATURES)] = self.detector.artifacts.medians.loc[list(FEATURES)].values
            probability = float(self.detector.predict(self.detector.preprocessor.transform(altered)[None]).probability_dos[0])
            self.assertEqual(attribution["delta"], float(before[0]) - probability)
        np.testing.assert_array_equal(self.detector.predict(window).probability_dos, before)
        self.assertFalse(self.detector.model.training)
        self.assertTrue(all(torch.equal(weights[key], tensor) for key, tensor in self.detector.model.state_dict().items()))
        self.assertTrue(all(parameter.grad is None for parameter in self.detector.model.parameters()))

    def test_incomplete_window_rejected(self):
        with self.assertRaises(ValueError):
            explain_window(self.detector, [dict(row.features) for row in self.rows[:9]])

    def test_research_api_window_identity_and_reset(self):
        created = self.client.post("/api/v1/replay/sessions", json={"run_ids": [6], "observations_per_second": 100}).json()
        sid = created["session_id"]
        path = f"/api/v1/replay/sessions/{sid}"
        payload = dict(session_id=sid, generation=0, source_indices=[row.source_index for row in self.rows])
        try:
            self.assertEqual(self.client.post("/api/v1/research/explain", json=payload).status_code, 409)
            self.client.post(path + "/start")
            deadline = time.monotonic() + 30
            while self.client.get(path).json()["status"] != "completed":
                if time.monotonic() > deadline:
                    self.fail("Replay did not complete")
                time.sleep(.03)
            session = self.application.state.replay_service.sessions[sid]
            payload["source_indices"] = [row.source_index for row in session.buffer]
            before = self.client.post("/api/v1/predict", json={"observations": [row.features for row in session.buffer]}).json()
            response = self.client.post("/api/v1/research/explain", json=payload)
            self.assertEqual(response.status_code, 200, response.text)
            self.assertEqual(response.json()["dos_probability"], before["dos_probability"])
            self.assertEqual(response.json()["source_indices"], payload["source_indices"])
            after = self.client.post("/api/v1/predict", json={"observations": [row.features for row in session.buffer]}).json()
            self.assertEqual(before, after)
            self.client.post(path + "/restart")
            self.assertEqual(self.client.post("/api/v1/research/explain", json=payload).status_code, 409)
            self.assertEqual(self.client.post("/api/v1/research/explain", json={**payload, "source_indices": payload["source_indices"][:9]}).status_code, 422)
        finally:
            self.client.delete(path)
        self.assertEqual(self.client.post("/api/v1/research/explain", json=payload).status_code, 404)

    def test_generated_asset_matches_all_authoritative_sources(self):
        root = Path(__file__).resolve().parents[2]
        spec = importlib.util.spec_from_file_location("generate_research", root / "frontend/scripts/generate_research.py")
        generator = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(generator)
        self.assertEqual(generator.serialized(), (root / "frontend/src/data/research.json").read_text(encoding="utf-8"))
