"""Training-median occlusion using unmodified single-window production inference."""
import numpy as np
import pandas as pd
from app.core.config import FEATURES


def explain_window(detector, observations):
    if len(observations) != 10:
        raise ValueError("Explanation requires exactly 10 observations")
    frame = pd.DataFrame(observations)
    window = detector.preprocessor.transform(frame)[None, ...]
    medians = pd.DataFrame([detector.artifacts.medians.to_dict()] * 10)
    reference = detector.preprocessor.transform(medians)[None, ...]

    def probability(values):
        return float(detector.predict(values).probability_dos[0])

    original = probability(window)
    features = []
    for index, name in enumerate(FEATURES):
        perturbed = window.copy()
        perturbed[:, :, index] = reference[:, :, index]
        occluded = probability(perturbed)
        features.append(dict(feature=name, occluded_probability=occluded, delta=original - occluded))
    timesteps = []
    for index in range(10):
        perturbed = window.copy()
        perturbed[:, index, :] = reference[:, index, :]
        occluded = probability(perturbed)
        timesteps.append(dict(observation=index + 1, occluded_probability=occluded, delta=original - occluded))
    after = probability(window)
    if after != original or not np.isfinite(original):
        raise RuntimeError("Explanation verification failed")
    return dict(method="training_median_occlusion", dos_probability=original,
        prediction="DoS" if original >= 0.5 else "Benign", threshold=0.5,
        baseline_probability=probability(reference), baseline="Saved training medians, through unchanged preprocessing",
        features=features, timesteps=timesteps, prediction_unchanged=True,
        delta_definition="Original P(DoS) minus P(DoS) after replacement; positive supports the original DoS score relative to this baseline")
