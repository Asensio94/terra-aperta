"""Read every sibling project and write the home and method pages (es, fr) and docs/estado.json.

Then the citable edition of the day (edition.py, archive.py). The edition never blocks the home
page: if it cannot be built, the page is still written and the archive is left as it was.
"""
from __future__ import annotations

import json
import logging
import sys
from pathlib import Path

from . import archive, edition
from .collect import collect, http_get
from .web import T, render, render_method

DOCS = Path(__file__).resolve().parent.parent / "docs"
# If most projects cannot be read, the problem is the network, not the projects: keep the
# page that is already published instead of publishing a page full of failures.
MAX_FAILED_SHARE = 0.5


def write(state: dict, docs: Path = DOCS) -> None:
    (docs / "fr").mkdir(parents=True, exist_ok=True)
    (docs / "index.html").write_text(render(state, "es"), encoding="utf-8")
    (docs / "fr" / "index.html").write_text(render(state, "fr"), encoding="utf-8")
    (docs / T["es"]["method_page"]).write_text(render_method(state, "es"), encoding="utf-8")
    (docs / "fr" / T["fr"]["method_page"]).write_text(render_method(state, "fr"), encoding="utf-8")
    (docs / "estado.json").write_text(json.dumps(state, ensure_ascii=False, indent=1), encoding="utf-8")
    (docs / ".nojekyll").write_text("", encoding="utf-8")


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    state = collect()
    failed = [s["slug"] for s in state["projects"] if "readme" in s["errors"] and "repo" in s["errors"]]
    if len(failed) > MAX_FAILED_SHARE * len(state["projects"]):
        logging.error("Could not read %d projects (%s); page left as it was.", len(failed), ", ".join(failed))
        sys.exit(1)
    for s in state["projects"]:
        logging.info("%-26s status=%s fr=%s figures=%d errors=%s", s["slug"], s["status"], bool(s["fr_url"]),
                     len(s["figures"]), ",".join(s["errors"]) or "-")
    write(state)
    publish_edition()
    publish_places()
    # Last, and never caught: a set name that did not follow the installed files would let two versions share it.
    from . import worker
    logging.info("Worker set: terra-aperta-release-%s", worker.stamp(DOCS))
    from . import edition_manifest
    logging.info("Edition list: %s", edition_manifest.write(DOCS)["id"])


def publish_edition() -> None:
    from datetime import datetime, timezone
    try:
        ed = edition.build(http_get, datetime.now(timezone.utc))
        if all(r["state"] == "source_failed" for r in ed["evidence"]):
            logging.error("Edition: no source could be read; archive left as it was.")
            return
        out = archive.publish(ed)
        logging.info("Edition: %s", "published %s r%d" % out if out else "unchanged")
    except Exception:  # the edition is new; the home page must not depend on it yet
        logging.exception("Edition: not published")


def publish_places() -> None:
    """Pages by place, from the latest edition. Like the edition, they never block the home page."""
    from . import territory_web
    try:
        logging.info("Places: %d pages", len(territory_web.write(DOCS)))
    except Exception:
        logging.exception("Places: not written")
    from . import platform
    try:
        logging.info("Platform: %d files", len(platform.write(DOCS)))
    except Exception:
        logging.exception("Platform: not written")


if __name__ == "__main__":
    main()
