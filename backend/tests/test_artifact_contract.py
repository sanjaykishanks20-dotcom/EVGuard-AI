import unittest
from unittest.mock import patch
import pandas as pd
from app.core.config import ArtifactPaths, FEATURES, PARAMETER_COUNT
from app.inference.artifacts import ArtifactContractError, load_artifacts
from tests.support import detector

class ArtifactContractTests(unittest.TestCase):
    def test_authoritative_contract(self):
        service = detector()
        a = service.artifacts
        self.assertEqual(a.config["feature_names"], list(FEATURES))
        self.assertEqual(len(FEATURES), 33)
        self.assertEqual(a.medians.index.tolist(), list(FEATURES))
        self.assertEqual(a.scaler.n_features_in_, 33)
        self.assertEqual(float(a.scaler.n_samples_seen_), 1406)
        self.assertEqual(a.checkpoint["num_features"], 33)
        for name, expected in [("window_size", 10), ("stride", 1), ("threshold", 0.5)]:
            self.assertEqual(a.config[name], expected)
        self.assertEqual(sum(p.numel() for p in service.model.parameters() if p.requires_grad), PARAMETER_COUNT)
        self.assertEqual(tuple(service.model.positional_encoding.pe.shape), (1, 100, 64))
        self.assertFalse(service.model.training)
        print("Contract: 33 features; window=10; stride=1; threshold=0.5; parameters=69185")

    def test_reordered_medians_rejected(self):
        table = pd.read_csv(ArtifactPaths().medians).iloc[::-1]
        with patch("app.inference.artifacts.pd.read_csv", return_value=table):
            with self.assertRaisesRegex(ArtifactContractError, "Median feature order"):
                load_artifacts()

    def test_missing_artifact_rejected(self):
        with patch("pathlib.Path.is_file", return_value=False):
            with self.assertRaisesRegex(FileNotFoundError, "Required production artifact missing"):
                load_artifacts()
