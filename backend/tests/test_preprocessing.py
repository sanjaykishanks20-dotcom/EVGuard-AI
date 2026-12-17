import unittest
from unittest.mock import patch
import numpy as np
import pandas as pd
from app.core.config import FEATURES
from app.inference.preprocessing import build_run_safe_windows
from tests.support import detector, splits, windows, TRAIN_RUNS, TEST_RUNS

class PreprocessingTests(unittest.TestCase):
    def test_exact_splits_and_run_safe_windows(self):
        frames = splits()
        self.assertEqual([len(f) for f in frames], [1406, 357, 1404])
        self.assertEqual(set(frames[0].run_id), set(TRAIN_RUNS))
        self.assertEqual(set(frames[2].run_id), set(TEST_RUNS))
        for i in range(3):
            for j in range(i + 1, 3):
                self.assertFalse(set(frames[i].raw_row_id) & set(frames[j].raw_row_id))
        for frame, shape, counts in zip(frames, [(1307, 10, 33), (258, 10, 33), (1359, 10, 33)],
                                        [[911, 396], [222, 36], [1142, 217]]):
            batch = windows(frame)
            self.assertEqual(batch.windows.shape, shape)
            self.assertEqual(batch.windows.dtype, np.float32)
            self.assertEqual(np.bincount(batch.targets).tolist(), counts)
            source_runs = frame.run_id.to_numpy()[batch.source_positions]
            self.assertTrue(np.all(source_runs == batch.run_ids[:, None]))
            self.assertTrue(np.all(np.diff(batch.source_positions, axis=1) == 1))
            np.testing.assert_array_equal(batch.targets, frame.target.to_numpy()[batch.source_positions[:, -1]])
            print(f"Windows {shape}; Benign/DoS={counts}; run boundaries verified")

    def test_order_coercion_imputation_and_clamping_without_fit(self):
        prep = detector().preprocessor
        frame = splits()[0].iloc[:2].copy()
        frame[FEATURES[0]] = ["not numeric", None]
        frame[FEATURES[1]] = [-10, "-1"]
        equivalent = frame.copy()
        equivalent[FEATURES[0]] = prep.medians[FEATURES[0]]
        equivalent[FEATURES[1]] = 0
        before = prep.scaler.mean_.copy()
        with patch.object(prep.scaler, "fit", side_effect=AssertionError("Refit forbidden")), \
             patch.object(prep.scaler, "fit_transform", side_effect=AssertionError("Refit forbidden")):
            actual = prep.transform(frame.loc[:, list(reversed(frame.columns))])
            np.testing.assert_array_equal(actual, prep.transform(equivalent))
        np.testing.assert_array_equal(prep.scaler.mean_, before)

    def test_invalid_inputs(self):
        prep = detector().preprocessor
        frame = splits()[0].iloc[:10].copy()
        with self.assertRaisesRegex(ValueError, "Missing required telemetry"):
            prep.transform(frame.drop(columns=FEATURES[0]))
        with self.assertRaisesRegex(ValueError, "Duplicate"):
            prep.transform(pd.concat([frame, frame[[FEATURES[0]]]], axis=1))
        frame[FEATURES[0]] = np.inf
        with self.assertRaisesRegex(ValueError, "finite"):
            prep.transform(frame)
        for bad in [np.zeros((10, 33)), np.zeros((1, 9, 33)), np.zeros((1, 10, 34)), np.zeros((0, 10, 33))]:
            with self.assertRaisesRegex(ValueError, "shape"):
                detector().predict(bad)
        with self.assertRaisesRegex(ValueError, "finite"):
            detector().predict(np.full((1, 10, 33), np.nan))

    def test_short_and_disjoint_runs(self):
        frame = pd.DataFrame({"run_id": [1] * 9 + [2] * 9, "target": [0] * 18})
        batch = build_run_safe_windows(np.zeros((18, 33)), frame)
        self.assertEqual(batch.windows.shape, (0, 10, 33))
        frame.loc[17, "run_id"] = 1
        with self.assertRaisesRegex(ValueError, "disjoint"):
            build_run_safe_windows(np.zeros((18, 33)), frame)
