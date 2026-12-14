"""Build a public snapshot from a fresh synthetic world, never the local user DB."""
import argparse
from datetime import date
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from synth.generate import generate
from pa_agent import product, webapp


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as folder:
        root = Path(folder)
        db = root / "data/world.db"
        db.parent.mkdir()
        generate(db, seed=42, today=date(2026, 12, 13), stale_days=0)
        with patch.object(product, "DB", db), patch.object(webapp, "ROOT", root):
            for name, query in (("metrics", webapp.metrics), ("product", product.product),
                                ("experiments", product.experiments)):
                raw = json.dumps(query(), ensure_ascii=False, allow_nan=False, separators=(",", ":"))
                if any(field in raw for field in ('"user_id":', '"email":', 'sk-', str(root))):
                    raise ValueError(f"Unexpected private fields in {name}")
                (args.output / f"{name}.json").write_text(raw, encoding="utf-8")


if __name__ == "__main__":
    main()

