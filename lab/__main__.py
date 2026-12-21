"""Terra Aperta trial lab.

  python -m lab build                 copy docs/ into lab/build with band, configuration and demo data
  python -m lab reset                 empty both services and create synthetic trial identities
  python -m lab serve [--public 8765] [--lab 8766]   public evidence and lab, on 127.0.0.1 only
  python -m lab accounts              show the synthetic trial identities
  python -m lab backup DIR | restore DIR             independent copy of both stores, and its restoration
  python -m lab backup-files DIR | restore-files DIR evidence files, copied and restored apart from the stores
  python -m lab revoke ACCOUNT        revoke every sync token of a trial account
  python -m lab clean                 remove evidence uploads interrupted more than 10 minutes ago
"""
from __future__ import annotations

import sys
import time
from pathlib import Path

from . import store


def main(argv: list[str]) -> int:
    cmd = argv[0] if argv else "help"
    if cmd == "build":
        from .build import build
        print(f"lab build: {build()}")
    elif cmd == "reset":
        creds = store.reset()
        print("lab reset; identities in lab/data/cuentas-ensayo.json:", ", ".join([*creds["sync"], *creds["gateway"]]))
    elif cmd == "accounts":
        print((store.DATA / "cuentas-ensayo.json").read_text(encoding="utf-8"))
    elif cmd == "backup":
        print("\n".join(map(str, store.backup(Path(argv[1])))))
    elif cmd == "restore":
        store.restore(Path(argv[1]))
        print("restored")
    elif cmd == "backup-files":
        print(store.backup_files(Path(argv[1])), "files")
    elif cmd == "restore-files":
        print(store.restore_files(Path(argv[1])), "files restored")
    elif cmd == "clean":
        from . import evidence
        print("removed", evidence.clean(store.connect("sync")))
    elif cmd == "revoke":
        from . import sync
        print("revoked", sync.revoke(store.connect("sync"), argv[1]))
    elif cmd == "serve":
        from .server import serve
        args = dict(zip(argv[1::2], argv[2::2]))
        pub, lab = int(args.get("--public", 8765)), int(args.get("--lab", 8766))
        serve(pub, lab, public="--no-public" not in argv, lab="--no-lab" not in argv)
        print(f"public evidence  http://127.0.0.1:{pub}/   (read-only)")
        print(f"trial lab        http://127.0.0.1:{lab}/   (band, synthetic data, sync and gateway)")
        print("Ctrl+C to stop. Nothing listens beyond 127.0.0.1.")
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            return 0
    else:
        print(__doc__)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
