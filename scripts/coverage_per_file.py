import json
import sys
from pathlib import Path

data = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
files = data["files"]
failed = [
    path for path, result in files.items()
    if result["summary"]["missing_lines"] or result["summary"]["missing_branches"]
]
if failed:
    raise SystemExit("Coverage below 100% in " + ", ".join(failed))
