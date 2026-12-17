"""Real recorded windows only for positive tests; malformed copies for rejection."""
import copy
import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
import torch
from sklearn.preprocessing import StandardScaler
from fastapi.testclient import TestClient
from app.research_main import create_research_app
from app.research.multiclass_verification import saved_windows, verify
from app.research.multiclass_preprocessing import ARTIFACT_DIR, PREFIX


class ExternalInferenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.app = create_research_app()
        cls.client = TestClient(cls.app)
        cls.client.__enter__()
        cls.binary = cls.app.state.detector
        cls.multi = cls.app.state.multiclass_detector
        cls.binary_rows = [r.features for r in cls.app.state.replay_service.dataset.rows if r.run_id == 6][:10]
        cls.saved, cls.frames = saved_windows(cls.multi)
        cls.multi_rows = cls.frames[0].to_dict("records")

    @classmethod
    def tearDownClass(cls):
        cls.client.__exit__(None, None, None)

    def test_binary_external_equals_independent_detector_without_ground_truth(self):
        expected = self.binary.predict(self.binary.preprocessor.transform(pd.DataFrame(self.binary_rows))[None])
        result = self.client.post("/api/v1/predict", json={"observations": self.binary_rows})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["dos_probability"], float(expected.probability_dos[0]))
        self.assertEqual(result.json()["prediction"], expected.labels[0])
        reversed_columns = [dict(reversed(list(row.items()))) for row in self.binary_rows]
        self.assertEqual(result.json(), self.client.post("/api/v1/predict", json={"observations": reversed_columns}).json())

    def test_binary_rows_missing_metadata_and_reference_rejected(self):
        for rows in [self.binary_rows[:9], self.binary_rows + self.binary_rows[:1]]:
            self.assertEqual(self.client.post("/api/v1/predict", json={"observations": rows}).status_code, 422)
        missing = copy.deepcopy(self.binary_rows); missing[0].pop(next(iter(missing[0])))
        self.assertEqual(self.client.post("/api/v1/predict", json={"observations": missing}).status_code, 422)
        for field in ["target", "run_id", "reference_label"]:
            rows = copy.deepcopy(self.binary_rows); rows[0][field] = 1
            self.assertEqual(self.client.post("/api/v1/predict", json={"observations": rows}).status_code, 422)
        self.assertEqual(self.client.post("/api/v1/predict", json={"observations": self.binary_rows, "reference_label": "DoS"}).status_code, 422)

    def test_binary_invalid_value_uses_saved_median(self):
        rows = copy.deepcopy(self.binary_rows); feature = next(iter(rows[0])); rows[0][feature] = "invalid"
        actual = self.client.post("/api/v1/predict", json={"observations": rows})
        rows[0][feature] = float(self.binary.artifacts.medians[feature])
        expected = self.client.post("/api/v1/predict", json={"observations": rows})
        self.assertEqual(actual.status_code, 200)
        self.assertEqual(actual.json(), expected.json())

    def test_all_authoritative_multiclass_probabilities_and_classes(self):
        report = verify(self.multi, all_single=True)
        print("Phase 6.5 multiclass reproduction:", report)
        self.assertEqual(report["windows"], 916)
        self.assertEqual(report["single_windows"], 916)
        self.assertTrue(report["classes_exact"])

    def test_multiclass_saved_preprocessing_no_fit_and_named_order(self):
        frame = self.frames[0]
        stats = pd.read_csv(ARTIFACT_DIR / (PREFIX + "preprocessing.csv"))
        # Independent explicit in-place float32 StandardScaler arithmetic.
        values = frame.to_numpy(dtype=np.float32)
        expected = np.log1p(values + stats['shift'].to_numpy(dtype=np.float32)).astype(np.float32)
        expected -= stats.scaler_mean.to_numpy(dtype=np.float32)
        expected /= stats.scaler_scale.to_numpy(dtype=np.float32)
        with patch.object(StandardScaler, "fit", side_effect=AssertionError("Fitting forbidden")):
            actual = self.multi.preprocessor.transform(frame.iloc[:, ::-1])
        np.testing.assert_array_equal(expected, actual)
        altered = frame.astype(float).copy(); name = frame.columns[0]; altered.iloc[0, 0] = np.nan
        median_frame = altered.copy(); median_frame.iloc[0, 0] = self.multi.preprocessor.medians[name]
        np.testing.assert_array_equal(self.multi.preprocessor.transform(altered), self.multi.preprocessor.transform(median_frame))

    def test_multiclass_endpoint_known_classes_probabilities_and_scope(self):
        self.assertEqual(sum(p.numel() for p in self.multi.model.parameters()), 73412)
        contract = self.client.get("/api/v1/research/multiclass/contract").json()
        self.assertEqual(contract["features"], list(self.multi.preprocessor.features))
        for code in range(4):
            index = int(np.flatnonzero(self.saved.true_class.to_numpy() == code)[0])
            response = self.client.post("/api/v1/research/multiclass/predict", json={"observations": self.frames[index].to_dict("records")})
            self.assertEqual(response.status_code, 200, response.text)
            result = response.json()
            self.assertEqual(result["prediction_code"], int(self.saved.predicted_class.iloc[index]))
            self.assertAlmostEqual(sum(result["probabilities"].values()), 1, places=6)
            self.assertTrue(result["experimental"])
            for flag in ["production_ready", "zero_day_detection", "unseen_class_detection"]:
                self.assertFalse(result[flag])

    def test_cross_contract_and_bad_research_input_rejected(self):
        path = "/api/v1/research/multiclass/predict"
        for rows in [self.multi_rows[:9], self.multi_rows + self.multi_rows[:1], self.binary_rows]:
            self.assertEqual(self.client.post(path, json={"observations": rows}).status_code, 422)
        self.assertEqual(self.client.post("/api/v1/predict", json={"observations": self.multi_rows}).status_code, 422)
        for bad in ["Infinity", [], True, -1e30]:
            rows = copy.deepcopy(self.multi_rows); rows[0][next(iter(rows[0]))] = bad
            response = self.client.post(path, json={"observations": rows})
            self.assertEqual(response.status_code, 422, response.text)
            self.assertNotIn("C:\\", response.text)
        rows = copy.deepcopy(self.multi_rows); rows[0]["target"] = rows[0].pop(next(iter(rows[0])))
        self.assertEqual(self.client.post(path, json={"observations": rows}).status_code, 422)

    def test_requests_preserve_both_models_and_production_scaler(self):
        models = [self.binary.model, self.multi.model]
        weights = [{k: v.clone() for k, v in model.state_dict().items()} for model in models]
        scaler = self.binary.artifacts.scaler
        stats = [scaler.mean_.copy(), scaler.scale_.copy()]
        before = self.client.post("/api/v1/predict", json={"observations": self.binary_rows}).json()
        self.client.post("/api/v1/research/multiclass/predict", json={"observations": self.multi_rows})
        self.assertEqual(before, self.client.post("/api/v1/predict", json={"observations": self.binary_rows}).json())
        np.testing.assert_array_equal(stats[0], scaler.mean_)
        np.testing.assert_array_equal(stats[1], scaler.scale_)
        for model, snapshot in zip(models, weights):
            self.assertFalse(model.training)
            self.assertTrue(all(torch.equal(v, snapshot[k]) for k, v in model.state_dict().items()))
            self.assertTrue(all(p.grad is None for p in model.parameters()))


if __name__ == "__main__":
    unittest.main()
