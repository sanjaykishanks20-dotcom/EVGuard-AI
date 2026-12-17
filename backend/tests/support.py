"""Recorded split reconstruction; no fitting or training."""
from functools import lru_cache
import pandas as pd
from app.core.config import ArtifactPaths
from app.inference.detector import Detector
from app.inference.preprocessing import build_run_safe_windows

TRAIN_RUNS = [2, 14, 15, 17, 19, 20, 23, 25, 26, 29, 37]
TEST_RUNS = [4, 6, 7, 10, 12]

@lru_cache(maxsize=1)
def detector():
    return Detector()

@lru_cache(maxsize=1)
def splits():
    source = pd.read_csv(ArtifactPaths().dataset)
    train, val = [], []
    for run_id in TRAIN_RUNS:
        run = source[source.run_id == run_id].copy()
        cut = int(len(run) * 0.80)
        train.append(run.iloc[:cut])
        val.append(run.iloc[cut:])
    return pd.concat(train), pd.concat(val), source[source.run_id.isin(TEST_RUNS)].copy()

def windows(frame):
    return build_run_safe_windows(detector().preprocessor.transform(frame), frame)
