import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PYTHON = sys.executable
NPM = shutil.which("npm.cmd" if os.name == "nt" else "npm")
ENV = {**os.environ, "OTS_PYTHON": PYTHON}


def run(command, directory):
    subprocess.run(command, cwd=ROOT / directory, env=ENV, check=True)


run([PYTHON, "-m", "ruff", "check", "."], "backend")
run([PYTHON, "manage.py", "makemigrations", "--check", "--dry-run"], "backend")
run([PYTHON, "-m", "pytest", "--cov", "--cov-report=term-missing", "--cov-report=json"], "backend")
run([PYTHON, str(ROOT / "scripts" / "coverage_per_file.py"), "coverage.json"], "backend")
run([NPM, "run", "test"], "frontend")
run([NPM, "run", "build"], "frontend")
run([NPM, "run", "test:e2e"], "frontend")
