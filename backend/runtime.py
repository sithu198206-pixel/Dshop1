from __future__ import annotations

import os
from pathlib import Path


def load_env(root: Path) -> dict[str, str]:
    values = dict(os.environ)
    env_path = root / ".env"

    if env_path.exists():
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()

            if not line or line.startswith("#") or "=" not in line:
                continue

            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")

            if key and key not in values:
                values[key] = value

    return values
