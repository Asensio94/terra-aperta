"""Recovery rehearsal on a running LOCAL stack: python -m supabase.recovery_check [<project>]

Builds a destination with evidence in use, takes a copy, and then tries to restore damaged copies and defective
journals. Each of those must be refused BEFORE the destination changes: the destination is fingerprinted (rows of every
table, sessions, epoch, evidence rows and the hash of every file) before and after. Then a failure in the middle, a good
restore, the journal kept with its hash, the two halves apart (--only files, --only db) with the reopen lock they leave,
clear-lock, a full restore that lifts the lock, and an empty copy. Synthetic account and files only. Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY of the
local stack in the environment (never printed). Exit code 0 only if every check passes.
"""
from __future__ import annotations

import hashlib
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
import uuid
from pathlib import Path

from supabase import backup_restore as tool

PNG = bytes.fromhex("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cf0000000201018de2a5f00000000049454e44ae426082")
USER = "00000000-0000-4000-8000-0000000000f1"
URL, KEY = os.environ.get("SUPABASE_URL", "").rstrip("/"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")


def api(method: str, path: str, data: bytes | None = None, ctype: str | None = None) -> tuple[int, bytes]:
    req = urllib.request.Request(URL + path, data=data, method=method,
                                 headers={"apikey": KEY, "authorization": "Bearer " + KEY, **({"content-type": ctype} if ctype else {})})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""


def call(*args: str) -> tuple[int, dict]:
    r = subprocess.run([sys.executable, "-X", "utf8", "-m", "supabase.backup_restore", *args], capture_output=True, text=True, encoding="utf-8")
    line = (r.stdout.strip().splitlines() or [""])[-1]
    try:
        return r.returncode, json.loads(line)
    except ValueError:
        return r.returncode, {"raw": (line or r.stderr)[-200:]}


def main(project: str) -> int:
    db, storage = f"supabase_db_{project}", f"supabase_storage_{project}"
    os.environ["SUPABASE_PROJECT_ID"] = project
    results: list[bool] = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append(bool(ok))
        print(f"{'ok  ' if ok else 'FAIL'} {name}{' · ' + detail if detail else ''}")

    def fingerprint() -> str:
        rows = tool.psql(db, "select string_agg(format('%s.%s=%s', schemaname, relname, n_live), ',' order by 1) from ("
                             "select schemaname, relname, (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from %I.%I', schemaname, relname), false, true, '')))[1]::text as n_live "
                             "from pg_stat_user_tables where schemaname = 'public' or (schemaname, relname) in (('auth', 'users'), ('auth', 'sessions'), ('storage', 'objects'))) t;").strip()
        meta = tool.psql(db, "select (select value from public.sync_meta where key = 'epoch') || '|' || (select coalesce(string_agg(name || '@' || version, ',' order by name), '') "
                             "from storage.objects where bucket_id = 'evidencia');").strip()
        files = sorted(tool.container_files(storage, tool.FILES).items()) if hasattr(tool, "container_files") else sorted(
            (line.split("  ", 1)[1], line.split("  ", 1)[0]) for line in tool.run(["docker", "exec", storage, "find", tool.FILES, "-type", "f", "-exec", "sha256sum", "{}", "+"], check=False).splitlines() if "  " in line)
        stray = tool.run(["docker", "exec", storage, "ls", tool.FILES.rsplit("/", 1)[0]], check=False).split()
        return json.dumps({"rows": rows, "meta": meta, "files": files, "folders": stray})

    def put(name: str, body: bytes = PNG) -> str:
        code, _ = api("POST", f"/storage/v1/object/evidencia/{USER}/{name}", body, "image/png")
        if code != 200:                                                          # explicit: holds under python -O too
            raise SystemExit(f"the rehearsal could not upload a synthetic evidence file: HTTP {code}")
        return f"{USER}/{name}"

    work = Path(tempfile.mkdtemp(prefix="ta-recuperacion-"))
    state = work / "estado"                                                    # restore records and the reopen lock of this rehearsal
    os.environ[tool.STATE_ENV] = str(state)
    lock = state / tool.LOCK
    try:
        tool.psql(db, f"insert into auth.users(id, email, aud, role) values ('{USER}', 'recuperacion@ensayo.invalid', 'authenticated', 'authenticated') on conflict do nothing;"
                      f"insert into auth.sessions(id, user_id) values ('{uuid.uuid4()}', '{USER}');")
        code, empty_report = call("backup", str(work / "vacia"))
        check("an empty copy is taken and says so in its inventory", code == 0 and (work / "vacia" / "inventario.json").is_file(), json.dumps(empty_report)[:160])
        e1, e2, e3 = put("uno.png"), put("dos.png", PNG + b"\x00"), put("tres.png")
        code, report = call("backup", str(work / "buena"))
        check("a copy with three evidence files is taken", code == 0 and report.get("files") == 3, json.dumps(report)[:200])
        api("DELETE", f"/storage/v1/object/evidencia/{e3}")                     # deleted after the copy: it must not come back
        e4 = put("cuatro.png", PNG + b"\x01")                                    # in use, not in the copy
        code, jr = call("journal", str(work / "diario.json"))
        good_journal = json.loads((work / "diario.json").read_text(encoding="utf-8"))
        check("the journal is exported apart and has the deletion", code == 0 and any(e["kind"] == "evidence" and e["id"] == e3 for e in good_journal), json.dumps(jr)[:160])
        before = fingerprint()

        def damaged(name: str, change) -> Path:
            d = work / name
            shutil.copytree(work / "buena", d)
            change(d)
            return d

        def one_file(d: Path) -> Path:
            return sorted(p for p in (d / "archivos" / "evidencia").rglob("*") if p.is_file())[0]

        def refused(name: str, copy: Path, journal_file: Path | None, *extra: str) -> None:
            code, out = call("restore", str(copy), *([str(journal_file)] if journal_file else []), *extra)
            after = fingerprint()
            check(f"{name}: refused, and the destination is exactly as it was", code != 0 and after == before,
                  f"exit {code}; {json.dumps(out, ensure_ascii=False)[:230]}; destination {'unchanged' if after == before else 'CHANGED'}")
            if after != before:
                raise SystemExit("the destination changed: the rehearsal stops here")

        refused("copy without its evidence folder", damaged("sin-carpeta", lambda d: shutil.rmtree(d / "archivos")), work / "diario.json")
        refused("copy with one file missing", damaged("sin-fichero", lambda d: one_file(d).unlink()), work / "diario.json")
        refused("copy with one file changed", damaged("fichero-cambiado", lambda d: one_file(d).write_bytes(one_file(d).read_bytes()[:-1] + b"\xff")), work / "diario.json")
        refused("copy with a file that is not in the inventory", damaged("fichero-de-mas", lambda d: (one_file(d).parent / "intruso").write_bytes(b"x")), work / "diario.json")
        refused("copy whose rows do not match the inventory", damaged("filas-cambiadas", lambda d: (d / "bd.sql").write_bytes((d / "bd.sql").read_bytes() + b"\n-- changed\n")), work / "diario.json")
        refused("copy without inventory", damaged("sin-inventario", lambda d: (d / "inventario.json").unlink(missing_ok=True)), work / "diario.json")
        for label, bad in [("an entry with a time that is not a time", {"kind": "evidence", "id": e3, "at": "invalid"}),
                           ("an entry of an unknown kind", {"kind": "inventado", "id": "x"}),
                           ("an entry without id", {"kind": "submission"}),
                           ("an entry whose user is not a uuid", {"kind": "record", "id": "plan-1", "user_id": "no-uuid"}),
                           ("a record withdrawal without user", {"kind": "record", "id": "plan-1"}),
                           ("an entry that is not an object", "suelto")]:
            f = work / "diario-malo.json"
            f.write_text(json.dumps([*good_journal, bad]), encoding="utf-8")
            refused(f"defective journal ({label})", work / "buena", f)
        (work / "diario-roto.json").write_text("[{", encoding="utf-8")
        refused("journal that is not JSON", work / "buena", work / "diario-roto.json")
        refused("journal omitted", work / "buena", None)
        refused("--only db with a defective journal", work / "buena", work / "diario-roto.json", "--only", "db")
        refused("--only files with a copy missing a file", damaged("sin-fichero-solo-archivos", lambda d: one_file(d).unlink()), work / "diario.json", "--only", "files")

        def breaks_midway(d: Path) -> None:                                    # passes every reading, fails while loading the rows
            sql = (d / "bd.sql").read_bytes() + b"\ninsert into public.sync_meta (key, value) values ('epoch', 'duplicate key on purpose');\n"
            (d / "bd.sql").write_bytes(sql)
            inv = d / "inventario.json"
            if inv.is_file():
                data = json.loads(inv.read_text(encoding="utf-8"))
                data["db"]["sha256"] = tool.hashlib.sha256(sql).hexdigest()
                inv.write_text(json.dumps(data), encoding="utf-8")
        refused("failure in the middle (the rows fail to load after the files were swapped)", damaged("fallo-intermedio", breaks_midway), work / "diario.json")

        code, out = call("restore", str(work / "buena"), str(work / "diario.json"))
        g = {n: api("GET", f"/storage/v1/object/evidencia/{n}") for n in (e1, e2, e3, e4)}
        sessions = tool.psql(db, "select count(*) from auth.sessions;").strip()
        folders = tool.run(["docker", "exec", storage, "ls", tool.FILES.rsplit("/", 1)[0]], check=False).split()
        check("good copy and good journal: restored; the evidence kept is byte for byte the same, the one deleted after the copy does not come back, "
              "the file added after the copy is gone, no session is left, nothing is left aside",
              code == 0 and out.get("state") == "restored" and g[e1] == (200, PNG) and g[e2] == (200, PNG + b"\x00") and g[e3][0] != 200 and g[e4][0] != 200
              and sessions == "0" and folders == ["evidencia"],
              f"exit {code}; {json.dumps(out, ensure_ascii=False)[:300]}; GET {[g[n][0] for n in (e1, e2, e3, e4)]}; sessions {sessions}; folders {folders}")
        code, out = call("restore", str(work / "buena"), str(work / "diario.json"))
        check("the same restore again changes nothing and still answers restored", code == 0 and out.get("state") == "restored" and api("GET", f"/storage/v1/object/evidencia/{e3}")[0] != 200,
              f"exit {code}; removed {out.get('evidence_removed')}")

        last = sorted((state / "restores").iterdir())[-1]
        kept, record = (last / "journal.json").read_bytes(), json.loads((last / "record.json").read_text(encoding="utf-8"))
        check("the journal applied is kept next to the restore record, byte for byte, with its hash",
              kept == (work / "diario.json").read_bytes() and record.get("journal_sha256") == hashlib.sha256(kept).hexdigest() == out.get("journal_sha256")
              and record.get("outcome") == "restored", last.name)

        inv = json.loads((work / "buena" / "inventario.json").read_text(encoding="utf-8"))
        keep = {f["path"]: f["sha256"] for f in inv["files"] if f["path"].rsplit("/", 1)[0] != e3}

        def rows_only() -> tuple:
            fp = json.loads(fingerprint())
            return fp["rows"], fp["meta"]

        e5 = put("cinco.png", PNG + b"\x05")                                    # row and file, not in the copy
        db_before = rows_only()
        code, out = call("restore", str(work / "buena"), str(work / "diario.json"), "--only", "files")
        files_now = tool.container_files(storage, tool.FILES)
        check("--only files: partial and exit 1; the files are those of the copy minus the one withdrawn after it; the database is untouched "
              "(so the row of the file added since points to nothing: the caveat is real)",
              code == 1 and out.get("partial") is True and files_now == keep and rows_only() == db_before
              and e5 in {o["name"] for o in tool.objects(db)}, f"exit {code}; {json.dumps(out, ensure_ascii=False)[:240]}")
        vcode, vout = call("verify")
        check("the reopen lock is written, holds counts only, and verify answers non-zero while it exists",
              lock.is_file() and USER not in lock.read_text(encoding="utf-8") and vcode == 1 and vout.get("state") == "locked",
              f"verify exit {vcode}; {json.dumps(vout, ensure_ascii=False)[:200]}")
        if out.get("previous_files"):
            tool.aside(storage, out["previous_files"])                          # synthetic files of this rehearsal

        code, out = call("restore", str(work / "buena"), str(work / "diario.json"), "--only", "db")
        names = {o["name"] for o in tool.objects(db)}
        check("--only db: partial and exit 1; the rows are those of the copy (the evidence withdrawn after it is listed again and reported "
              "pending); the files are untouched; the lock stays",
              code == 1 and out.get("partial") is True and out.get("pending_withdrawals") == 1 and e3 in names and e5 not in names
              and tool.container_files(storage, tool.FILES) == keep and lock.is_file(), f"exit {code}; {json.dumps(out, ensure_ascii=False)[:240]}")
        code, out = call("clear-lock")
        check("clear-lock without --i-have-reconciled refuses and keeps the lock", code == 2 and lock.is_file(), f"exit {code}")

        code, out = call("restore", str(work / "buena"), str(work / "diario.json"))
        vcode, _ = call("verify")
        folders = tool.run(["docker", "exec", storage, "ls", tool.FILES.rsplit("/", 1)[0]], check=False).split()
        check("a full restore after the two halves answers restored, the withdrawn evidence is gone again, the lock is lifted (kept in "
              "the record) and verify answers 0",
              code == 0 and out.get("state") == "restored" and out.get("lock_cleared") is True and not lock.exists() and vcode == 0
              and api("GET", f"/storage/v1/object/evidencia/{e3}")[0] != 200 and api("GET", f"/storage/v1/object/evidencia/{e5}")[0] != 200
              and folders == ["evidencia"], f"exit {code}; verify {vcode}; folders {folders}")
        code, out = call("restore", str(work / "vacia"), str(work / "diario.json"))
        left = tool.psql(db, "select count(*) from storage.objects where bucket_id = 'evidencia';").strip()
        check("an empty copy WITH inventory is a legitimate copy: restored, no evidence", code == 0 and out.get("state") == "restored" and left == "0"
              and api("GET", f"/storage/v1/object/evidencia/{e1}")[0] != 200, f"exit {code}; {json.dumps(out, ensure_ascii=False)[:200]}; objects {left}")
    finally:
        shutil.rmtree(work, ignore_errors=True)
        tool.psql(db, f"delete from auth.users where id = '{USER}';")
    print(f"{sum(results)}/{len(results)}")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else tool.project()))
