"""Read-only numerical investigation; production code and test gates unchanged."""
import copy
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
import numpy as np
import pandas as pd
import torch
from app.core.config import ArtifactPaths
from tests.support import detector, splits, windows


service = detector()
fixture = windows(splits()[2])
values = torch.tensor(fixture.windows)
saved = pd.read_csv(ArtifactPaths().predictions)
reference = saved.probability_dos.to_numpy(dtype=np.float32)
weights_before = {k: v.clone() for k, v in service.model.state_dict().items()}
with torch.no_grad():
    batch_logits = service.model(values).numpy()
    single_logits = np.concatenate([service.model(row[None]).numpy() for row in values])
    # Separate in-memory diagnostic copy only. Never replaces the detector.
    diagnostic64 = copy.deepcopy(service.model).double().eval()
    double_logits = diagnostic64(values.double()).numpy()
batch = service.predict(fixture.windows)
single = torch.sigmoid(torch.tensor(single_logits)).numpy()
ulps = np.abs(batch.probability_dos.view(np.int32).astype(np.int64) - reference.view(np.int32).astype(np.int64))
result = dict(torch=torch.__version__, numpy=np.__version__, threads=torch.get_num_threads(),
    windows=len(reference), batch_saved_max_abs=float(np.max(np.abs(batch.probability_dos-reference))),
    batch_saved_max_ulps=int(ulps.max()), batch_saved_mismatches=int(np.count_nonzero(ulps)),
    batch_single_logit_max_abs=float(np.max(np.abs(batch_logits-single_logits))),
    batch_float64_logit_max_abs=float(np.max(np.abs(batch_logits-double_logits))),
    single_float64_logit_max_abs=float(np.max(np.abs(single_logits-double_logits))),
    minimum_distance_from_threshold=float(np.min(np.abs(batch.probability_dos-.5))),
    saved_labels_exact=bool(np.array_equal(batch.prediction, saved.prediction.to_numpy())),
    single_labels_exact=bool(np.array_equal(single >= .5, batch.prediction)),
    all_targets_correct=bool(np.array_equal(batch.prediction, fixture.targets)),
    weights_unchanged=all(torch.equal(v, service.model.state_dict()[k]) for k, v in weights_before.items()),
    note="Float64 is an in-memory diagnostic reference, not a replacement production model or proof of historical runtime identity. No tolerance changes.")
(ROOT / "verification/internal-numerical-diagnostic.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
print(json.dumps(result, indent=2))
