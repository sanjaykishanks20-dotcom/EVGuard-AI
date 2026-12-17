"""Read-only SHA-256 inventory for research integration verification."""
import hashlib
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "verification"


def snapshot():
    paths = set()
    for name in ["data", "notebooks", "models", "deployment_artifacts", "results", "backend/app/inference"]:
        paths.update(p for p in (ROOT / name).rglob("*") if p.is_file() and "__pycache__" not in p.parts)
    return {p.relative_to(ROOT).as_posix(): hashlib.file_digest(p.open("rb"), "sha256").hexdigest()
            for p in sorted(paths)}


if __name__ == "__main__":
    OUTPUT.mkdir(exist_ok=True)
    current = snapshot()
    baseline = OUTPUT / "final-research-before.json"
    if sys.argv[1:] == ["before"]:
        if baseline.exists():
            raise SystemExit("Baseline already exists; refusing to overwrite")
        baseline.write_text(json.dumps(current, indent=2), encoding="utf-8")
        print(f"Recorded {len(current)} protected files")
    else:
        before = json.loads(baseline.read_text(encoding="utf-8"))
        changed = [p for p in before if current.get(p) != before[p]]
        added = sorted(current.keys() - before.keys())
        result = dict(checked=len(before), changed_or_missing=changed, added=added)
        (OUTPUT / "final-research-after.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
        print(json.dumps(result))
        raise SystemExit(bool(changed or added))
