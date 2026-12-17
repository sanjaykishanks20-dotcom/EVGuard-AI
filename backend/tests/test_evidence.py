import csv
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.research import evidence as module


class EvidenceTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(module.router)
        self.client = TestClient(app)
        self.base = "/api/v1/research/evidence"

    def test_every_artifact_preserves_source_rows_and_metrics(self):
        catalog = self.client.get(self.base).json()
        self.assertEqual(len(catalog["artifacts"]), 32)
        self.assertFalse(catalog["published_metrics_available"])
        for spec in module.REGISTRY.values():
            with self.subTest(artifact=spec["id"]):
                data = self.client.get(self.base + "/" + spec["id"]).json()
                self.assertEqual(data["status"], "available")
                path = module.resolve(spec)
                with path.open(encoding="utf-8-sig", newline="") as source:
                    raw = list(csv.DictReader(source)) if path.suffix == ".csv" else [json.load(source)]
                self.assertEqual([row["raw"] for row in data["rows"]], raw)
                for actual, expected in zip(data["rows"], raw):
                    for key, names in module.METRICS.items():
                        value = module.numeric(module.pick(expected, *names))
                        if value is not None:
                            self.assertEqual(actual["metrics"][key], value)

    def test_all_benchmarks_subtypes_and_representations(self):
        benchmark = module.artifact("benchmarks")["rows"]
        for protocol in ["Original", "Fold_1", "Fold_2"]:
            self.assertEqual(len([row for row in benchmark if row["protocol"] == protocol]), 8)
        subtypes = module.artifact("subtypes")["rows"]
        self.assertEqual(len(subtypes), 14)
        self.assertEqual(len({row["subtype"] for row in subtypes}), 7)
        self.assertEqual({row["benign_run"] for row in subtypes}, {"2", "4"})
        rows = module.artifact("temporal-final")["rows"]
        summary = module.artifact("temporal-summary")["rows"]
        self.assertEqual(len(rows), 12)
        self.assertEqual(len(summary), 6)
        for row in summary:
            metrics = {r["protocol"]: r["metrics"]["balanced_accuracy"] for r in rows if r["representation"] == row["label"]}
            self.assertAlmostEqual(float(row["raw"]["Mean"]), sum(metrics.values()) / 2)
            self.assertAlmostEqual(float(row["raw"]["Worst Direction"]), min(metrics.values()))
        relative = [row for row in rows if row["representation"] == "Relative 6"]
        self.assertEqual(relative[0]["metrics"]["fpr"], 1)
        self.assertGreater(relative[1]["metrics"]["balanced_accuracy"], .99)

    def test_internal_evaluation_winners_and_protocol(self):
        data = module.artifact("cicev2025-internal")
        rows = data["rows"]
        self.assertEqual(len(rows), 6)
        self.assertEqual(len({r["label"] for r in rows}), 6)
        self.assertEqual(data["metadata"]["train_observations"], 3536)
        self.assertEqual(data["metadata"]["test_observations"], 884)
        self.assertEqual(data["metadata"]["majority_baseline_accuracy"], .8914)
        self.assertIn("not encoded", data["metadata"]["provenance"])
        winner = max(rows, key=lambda r: r["metrics"]["balanced_accuracy"])
        self.assertEqual((winner["model"], winner["representation"]), ("Feature Transformer", "Relative features"))
        self.assertAlmostEqual(winner["metrics"]["accuracy"], .9016, places=4)
        self.assertAlmostEqual(winner["metrics"]["balanced_accuracy"], .8396, places=4)
        self.assertEqual(max(rows, key=lambda r: r["metrics"]["accuracy"])["model"], "Random Forest")
        raw = next(r for r in rows if r["model"] == "Feature Transformer" and r["representation"] == "Raw counters")
        self.assertLess(winner["metrics"]["fnr"], raw["metrics"]["fnr"])
        self.assertGreater(winner["metrics"]["fpr"], raw["metrics"]["fpr"])

    def test_direction_precedence_derived_metrics_and_no_invented_counts(self):
        row = module.normalized({"Experiment": "Reversed — Fresh Features", "protocol": "Original", "fpr": "1", "fnr": "0", "fp": "1142", "fn": "0"}, 0, "reversal")
        self.assertEqual(row["protocol"], "Benign_Reversed")
        self.assertEqual(row["metrics"]["balanced_accuracy"], .5)
        self.assertIsNone(row["confusion_matrix"])
        self.assertIsNone(row["metrics"]["accuracy"])
        complete = module.normalized({"tn": 2, "fp": 3, "fn": 4, "tp": 5}, 0, "test")
        self.assertEqual(complete["confusion_matrix"], [[2, 3], [4, 5]])

    def test_missing_invalid_ambiguous_and_read_only(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(module, "RESULTS", Path(directory)):
            self.assertEqual(self.client.get(self.base + "/benchmarks").json()["status"], "unavailable")
            p = Path(directory) / "final_paper_model_comparison.csv"
            p.write_text("Model,Accuracy\nBad,inf\n")
            self.assertEqual(module.artifact("benchmarks")["status"], "unavailable")
            p.write_text("Model,Accuracy\nBad,1.5\n")
            self.assertEqual(module.artifact("benchmarks")["status"], "unavailable")
            (Path(directory) / "other").mkdir()
            (Path(directory) / "other" / p.name).write_text(p.read_text())
            self.assertEqual(module.artifact("benchmarks")["status"], "unavailable")
        self.assertEqual(self.client.get(self.base + "/unknown").status_code, 404)
        self.assertEqual(self.client.post(self.base + "/benchmarks").status_code, 405)

    def test_dataset_metadata_and_production_isolation(self):
        datasets = self.client.get(self.base + "/datasets").json()["datasets"]
        self.assertTrue(all(row["status"] == "available" for row in datasets))
        self.assertGreater(datasets[0]["acquisition_runs"], 0)
        self.assertIsNone(datasets[1]["acquisition_runs"])
        from app.main import create_app
        production = TestClient(create_app())
        self.assertEqual(production.get(self.base).status_code, 404)
