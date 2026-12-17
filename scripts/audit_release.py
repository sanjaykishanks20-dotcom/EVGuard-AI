"""Local release audit. Reports match locations, never credential values."""
import json
import os
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKIP = {".venv", "venv", "node_modules", ".next", ".git", "__pycache__", ".npm-cache"}
PATTERNS = {
    "private_key": r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
    "aws_access_key": r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b",
    "github_token": r"\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})\b",
    "api_token": r"\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{32,}\b",
    "credential_assignment": r'''(?i)["']?(?:api_key|secret_key|access_token|password|client_secret)["']?\s*[:=]\s*["'][^"'\s]{12,}["']''',
}
TEXT = {".ipynb", ".json", ".py", ".ts", ".tsx", ".js", ".mjs", ".toml", ".yaml", ".yml", ".ini", ".cfg", ".env", ".ps1"}


def audit():
    findings, large, checkpoints, notebooks, license_files = [], [], [], [], []
    scanned = 0
    for directory, dirs, files in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP]
        for name in files:
            path = Path(directory) / name
            relative = path.relative_to(ROOT).as_posix()
            size = path.stat().st_size
            if size >= 10 * 1024 * 1024:
                large.append(dict(path=relative, bytes=size))
            if path.suffix.lower() in {".pt", ".pth", ".ckpt"}:
                checkpoints.append(dict(path=relative, bytes=size))
            if name.lower().startswith(("license", "licence", "copying")):
                license_files.append(relative)
            if path.suffix.lower() not in TEXT and not name.startswith(".env"):
                continue
            # Skip audit's own regex definitions; inspect real source/config and
            # complete notebook JSON (including outputs and metadata).
            if path.resolve() == Path(__file__).resolve():
                continue
            try:
                text = path.read_text(encoding="utf-8-sig")
            except (UnicodeError, OSError):
                continue
            scanned += 1
            for kind, regex in PATTERNS.items():
                for match in re.finditer(regex, text):
                    findings.append(dict(path=relative, kind=kind, line=text.count("\n", 0, match.start()) + 1))
            if path.suffix == ".ipynb":
                try:
                    nb = json.loads(text)
                    notebooks.append(dict(path=relative, cells=len(nb.get("cells", [])),
                        output_cells=sum(bool(cell.get("outputs")) for cell in nb.get("cells", []))))
                except ValueError:
                    notebooks.append(dict(path=relative, invalid_json=True))
    result = dict(scanned_text_files=scanned, credential_candidates=findings,
                  files_at_least_10_mib=sorted(large, key=lambda r: -r["bytes"]),
                  checkpoints=checkpoints, notebooks=notebooks, license_files=license_files,
                  limitation="Heuristic scan only; not proof of absence. No credentials or outputs are modified.")
    (ROOT / "verification/release-audit.json").write_text(json.dumps(result, indent=2), encoding="utf-8")
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    audit()
