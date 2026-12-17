"""Saved evidence contract checks, without model execution or artifact mutation."""
import csv
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from fastapi import FastAPI
from fastapi.testclient import TestClient
from app.research import final_phase


class FinalPhaseTests(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(final_phase.router)
        self.client = TestClient(app)
        self.base = "/api/v1/research/final-phase"

    def test_robustness_matches_every_csv_value(self):
        response = self.client.get(self.base + "/robustness")
        self.assertEqual(response.status_code, 200)
        data = response.json()
        for kind in ("gaussian", "fgsm"):
            with (final_phase.RESULTS / f"{kind}_robustness_results.csv").open() as source:
                expected = list(csv.DictReader(source))
            self.assertEqual(len(data[kind]), len(expected))
            for actual, saved in zip(data[kind], expected):
                self.assertEqual(actual, {key: float(value) for key, value in saved.items()})
        self.assertEqual(data["metadata"]["test_windows"], 1359)
        self.assertTrue(data["metadata"]["frozen_model"])
        self.assertTrue(all(row["changed_predictions"] == 0 for row in data["gaussian"]))
        self.assertEqual(next(row["epsilon"] for row in data["fgsm"] if row["fp"] + row["fn"] > 0), .5)
        self.assertEqual([row["changed_predictions"] for row in data["fgsm"][-2:]], [162, 1251])

    def test_xai_sources_scope_and_heatmaps(self):
        for scope, filename, column, count in [
            ("local", "integrated_gradients_feature_importance.csv", "importance", 1),
            ("global", "global_ig_dos_feature_importance.csv", "global_importance", 217),
        ]:
            response = self.client.get(self.base + f"/xai/{scope}")
            self.assertEqual(response.status_code, 200)
            data = response.json()
            with (final_phase.RESULTS / filename).open() as source:
                expected = sorted([{"feature": row["feature"], "importance": float(row[column])}
                                   for row in csv.DictReader(source)], key=lambda row: row["importance"], reverse=True)
            self.assertEqual(data["ranking"], expected)
            self.assertEqual(data["ranking"][0]["feature"], "dsb_spec")
            self.assertEqual(data["metadata"]["dos_windows"], count)
            self.assertEqual(data["metadata"]["scope"], "global" if scope == "global" else "single research DoS window")
            image = self.client.get(data["heatmap_path"])
            self.assertEqual(image.headers["content-type"], "image/png")
            self.assertEqual(image.content, (final_phase.RESULTS / final_phase.HEATMAPS[scope]).read_bytes())

    def test_missing_and_invalid_artifacts_fail_cleanly(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(final_phase, "RESULTS", Path(directory)):
            for endpoint in ("robustness", "xai/global", "xai/local", "images/global", "images/local"):
                self.assertEqual(self.client.get(self.base + "/" + endpoint).status_code, 503)
            (Path(directory) / "global_ig_dos_feature_importance.csv").write_text("feature,global_importance\ndsb_spec,nan\n")
            self.assertEqual(self.client.get(self.base + "/xai/global").status_code, 503)
        self.assertEqual(self.client.get(self.base + "/images/unknown").status_code, 422)
        self.assertEqual(self.client.post(self.base + "/robustness").status_code, 405)
