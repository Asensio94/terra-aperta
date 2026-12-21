"""Rebuild the place and platform pages from what docs/ already holds, without collecting: python -m terra.platform"""
from pathlib import Path

from .. import edition_manifest, territory_web, worker
from . import write

DOCS = Path(__file__).resolve().parents[2] / "docs"
n = len(territory_web.write(DOCS)) + len(write(DOCS))
name = worker.stamp(DOCS)
edition = edition_manifest.write(DOCS)        # last: it lists what the steps above left
print(f"{n} files; worker terra-aperta-release-{name}; edition {edition['id']}")
