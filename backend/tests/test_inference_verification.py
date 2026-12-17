"""Deployment gate: exact equality, not a relaxed numerical tolerance."""
import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
from app.core.config import ArtifactPaths
from tests.support import detector, splits, windows

class InferenceVerificationTests(unittest.TestCase):
    def test_exact_saved_predictions(self):
        service = detector()
        batch = windows(splits()[2])
        saved = pd.read_csv(ArtifactPaths().predictions)
        # Same CPU float32, all-test-windows batch as the verified notebook.
        with patch("torch.load", side_effect=AssertionError("Checkpoint reload forbidden")):
            result = service.predict(batch.windows)
        expected = saved.probability_dos.to_numpy(dtype=np.float32)
        self.assertEqual(result.probability_dos.shape, expected.shape)
        difference = np.abs(result.probability_dos - expected)
        print(f"Maximum absolute probability difference: {float(difference.max())}")
        print(f"Mean absolute probability difference: {float(difference.mean())}")
        print(f"Correct: {int((result.prediction == batch.targets).sum())} / {len(batch.targets)}")
        print(f"Predicted Benign: {int((result.prediction == 0).sum())}")
        print(f"Predicted DoS: {int((result.prediction == 1).sum())}")
        print(f"Benign mean probability: {float(result.probability_dos[batch.targets == 0].mean())}")
        print(f"DoS mean probability: {float(result.probability_dos[batch.targets == 1].mean())}")
        np.testing.assert_array_equal(batch.targets, saved.y_true.to_numpy(dtype=np.int64))
        np.testing.assert_array_equal(result.prediction, saved.prediction.to_numpy(dtype=np.int64))
        np.testing.assert_array_equal(result.probability_dos, expected)
        self.assertEqual(float(difference.max()), 0.0)
        self.assertEqual(float(difference.mean()), 0.0)
        self.assertEqual(len(batch.targets), 1359)
        self.assertEqual(int((result.prediction == batch.targets).sum()), 1359)
        self.assertEqual(result.labels.count("Benign"), 1142)
        self.assertEqual(result.labels.count("DoS"), 217)
