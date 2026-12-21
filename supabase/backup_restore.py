"""Separate copy and restore of the database and of the evidence files of a LOCAL Supabase stack.

  python -m supabase.backup_restore backup  <dir>                         rows -> <dir>/bd.sql, files -> <dir>/archivos, inventory last
  python -m supabase.backup_restore journal <file>                        the withdrawals journal, to keep APART from the copies
  python -m supabase.backup_restore verify  [<dir> [<journal>]]           reads the copy (and the journal); reports the reopen lock
  python -m supabase.backup_restore restore <dir> <journal> [--only db|files]
                                                                          rows back, files back, journal replayed, sessions ended
  python -m supabase.backup_restore clear-lock --i-have-reconciled        removes the reopen lock after reconciling by hand
  Every command accepts --state <dir> (default: $BACKUP_RESTORE_STATE, else ~/.terra-aperta/restore/<project>).

Exit codes: 0 done («copied», «exported», «restorable», «unlocked», «restored», «lock cleared», «no lock»); 1 DO NOT
REOPEN (a withdrawal could not be reconciled, a partial restore, or «verify» found the reopen lock); 2 refused before
touching anything, or after putting back exactly what was touched («touched»: false, plus «undone»: true in the second
case); 3 failed (if the destination had been touched, the reopen lock is written). Every check is an explicit test that
raises Refused or Failed: nothing depends on «assert», and the tool behaves the same under «python -O».

(a) LOCAL containers: what this tool automates
----------------------------------------------
It talks to the containers of the stack started by the Supabase CLI: the database through «docker exec <db> psql» and
«docker exec <db> pg_dump» (user supabase_admin), the evidence files through «docker exec» and «docker cp» on the Storage
container, whose file backend keeps the bucket «evidencia» under /mnt/stub/stub/evidencia, and the Storage HTTP API at
SUPABASE_URL (refused unless its host is 127.0.0.1, localhost or ::1) with SUPABASE_SERVICE_ROLE_KEY. Both are read from
the environment and never printed. Run it with the service closed to the public: this tool neither closes nor reopens it.

A copy is a folder with bd.sql, archivos/ and inventario.json. The inventory is written last and lists the hash and size
of bd.sql, the rows counted in every table, every evidence object and every file with its size and hash. A copy without
inventory, with an inventory that is not well formed (bad JSON, unknown format, a path that leaves the copy, a count that
is not a non-negative integer, a table name that is not schema.table), or that does not match it (folder missing, file
missing, changed or of another size, file not listed), is NOT restored: an empty copy and a copy that lost its files are
told apart by the inventory, never by what happens to be in the folder. An inventory listing zero files is a legitimate
empty copy. Row counts are compared with the database inside the restore transaction (step 3), not before.

The journal is REQUIRED by restore. The copy brings every table back to the moment of the copy, the withdrawals table
included, so a restore without the journal would silently bring back what was withdrawn since. If nothing was withdrawn,
pass a file containing [] (what «journal» exports then). Omitting the argument is refused (exit 2) before anything. What
this tool cannot tell is a journal exported too early (before the last withdrawals): export it right before restoring.

restore, in this order, and it stops at the first thing that is wrong:
  1. reads the copy against its inventory and every entry of the journal, reads the table list of the database, builds
     the SQL and opens the restore record. Nothing has been touched yet: exit 2;
  2. puts the files of the copy NEXT TO the ones in use and checks their hashes there. Still nothing touched: exit 2;
  3. swaps the two folders (a rename, undone if the next step fails) and, in ONE transaction: rows back, counts
     compared with the inventory, journal replayed, and an error if any entry was skipped or is left unreconciled. If the
     transaction fails the folders are swapped back: the destination is as it was: exit 2 with «undone». If it committed
     but its answer cannot be read, nothing is swapped back (rows and files would disagree): exit 3 and the lock;
  4. removes through the Storage API the evidence deleted after the copy that the copy brought back, and checks rows,
     files and contents against the inventory. If something is left, exit 1 «DO NOT REOPEN»: the previous files are
     kept aside and running restore again finishes the work.
What it copies: every table of «public», the accounts and sessions of «auth», the rows of storage.objects, and the files
of the bucket «evidencia». The public atlas («atlas») is rebuilt from the migrations and the seed.

Restore record and kept journal. Every restore that passes step 1 writes <state>/restores/<time>-<mark>/ with
journal.json (the journal exactly as read, byte for byte) and record.json (sha256 of that journal, its entries by kind,
sha256 of the inventory, mode and outcome). It proves afterwards which withdrawals were reconciled. If the record cannot
be written the restore is refused before touching anything. The journal holds user ids and evidence names: keep the
state folder as private as the journal itself.

Reopen lock. On exit 1, or on exit 3 after the destination was touched, <state>/DO-NOT-REOPEN.json is written: reason,
time, exit code, mode, number of pending withdrawals and of problems, the name of the restore record and the folder of
previous files kept aside. Never names, ids or file contents. «verify» reports it and exits 1 while it exists; «verify»
with no copy only checks the lock, which is what a wrapper runs before reopening. A later full restore that answers
«restored» removes it (a copy goes into that restore's record); so does «clear-lock --i-have-reconciled» (a copy goes
into <state>/cleared-locks/).

Restoring one half only: «restore --only db» or «restore --only files», with the same pre-flight validation of the copy
and the journal. --only db never calls the Storage container nor the Storage API; --only files never calls the database.
It is a REHEARSAL tool, because rows and files restored apart can disagree. After --only db, rows may point to files that
are not there, and the rows of evidence withdrawn after the copy are back (Storage forbids deleting them by SQL; only the
Storage API, which also deletes the file, removes them). After --only files, rows may point to files that are gone and
files may have no row; the files of evidence withdrawn after the copy are left out of the staged folder. So a partial
restore never answers a plain success: it ends in «partial»: true, exit 1, the reopen lock is written, and with --only
files the previous files are kept aside (reported in «previous_files») instead of deleted. Only a full restore that
answers «restored», or clear-lock, removes that lock.

(b) MANAGED service: what differs (nothing here is automated or accredited for it)
---------------------------------------------------------------------------------
- There is no «docker exec». This tool refuses a SUPABASE_URL that is not this machine and must not be pointed at one.
- Database: the provider's own backups (which kinds, how often and how far back depend on the plan: to be confirmed in
  the destination) or a «pg_dump» / «supabase db dump» run by the operator with a connection string the operator holds
  and never commits. Whether the role given by the provider may «set session_replication_role = replica» (used here to
  load rows with triggers off) and truncate auth and storage tables is to be confirmed in the destination.
- Storage: through its HTTP API (list, download, upload, delete) with the service key. There is no file backend to
  rename, so the «next to the live folder, then swap» step has no direct equivalent and the files step is not atomic
  unless the destination offers something for it (to be confirmed in the destination).
- The journal export (public.sync_journal_since) and the replay (public.sync_after_restore) are SQL functions of the
  migrations and work the same through any SQL connection with the right role.
- Who closes and reopens: the operator, with whatever the provider offers to pause the project or block public access
  (to be confirmed in the destination). The rule is the same: reopen only after «restored» and with no reopen lock.
"""
from __future__ import annotations

import datetime
import hashlib
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
BUCKET = "evidencia"
PARENT = "/mnt/stub/stub"                                # file backend of the local Storage container (tenant «stub»)
FILES = f"{PARENT}/{BUCKET}"
AUTH = ["auth.users", "auth.identities", "auth.sessions", "auth.refresh_tokens", "auth.refresh_tokens_id_seq", "auth.mfa_amr_claims"]
KINDS = ("record", "consent", "publish", "submission", "evidence")
UUID = re.compile(r"^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$")
HEX64 = re.compile(r"^[0-9a-f]{64}$")
TABLE = re.compile(r"^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$")
INVENTORY = "inventario.json"
TAG = "$journal$"
LOCK = "DO-NOT-REOPEN.json"
STATE_ENV = "BACKUP_RESTORE_STATE"
DONE = ("copied", "exported", "restorable", "unlocked", "no lock", "lock cleared", "restored")
USAGE = ("usage: backup <dir> | journal <file> | verify [<dir> [<journal>]] | restore <dir> <journal> [--only db|files] "
         "| clear-lock --i-have-reconciled; any of them [--state <dir>]")


class Refused(Exception):
    """The request, the copy or the journal cannot be restored. Raised before anything is touched, or once what was
    touched has been put back exactly as it was (then `undone` is True)."""

    def __init__(self, message: str, undone: bool = False):
        super().__init__(message)
        self.undone = undone


class Failed(RuntimeError):
    """Something broke. `touched` says whether the destination may have been left changed; `record` is the restore
    record folder, if one was opened."""

    def __init__(self, message: str, touched: bool = False, record: Path | None = None):
        super().__init__(message)
        self.touched = touched
        self.record = record


def project() -> str:
    found = re.search(r'^project_id\s*=\s*"([^"]+)"', (ROOT / "config.toml").read_text(encoding="utf-8"), re.M)
    if not found:
        raise Failed("no project_id in supabase/config.toml: set SUPABASE_PROJECT_ID")
    return found.group(1)


def now() -> str:
    return datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")


def stamp() -> str:
    return datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid.uuid4().hex[:8]


def run(args: list[str], data: bytes | None = None, check: bool = True) -> str:
    r = subprocess.run(args, input=data, capture_output=True)
    if check and r.returncode:
        raise RuntimeError(f"{' '.join(args[:4])}…: {r.stderr.decode('utf-8', 'replace').strip()[-400:]}")
    return r.stdout.decode("utf-8", "replace")


def psql(db: str, sql: str | bytes) -> str:
    data = sql if isinstance(sql, bytes) else sql.encode("utf-8")
    return run(["docker", "exec", "-i", db, "psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-q", "-f", "-"], data)


def sha(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def tables(db: str) -> list[str]:
    public = [t for t in psql(db, "select format('%I.%I', schemaname, tablename) from pg_tables where schemaname = 'public' order by 1;").split() if t]
    return [*public, *[t for t in AUTH if not t.endswith("_seq")], "storage.objects"]


def counts(db: str, names: list[str]) -> dict[str, int]:
    out = psql(db, "".join(f"select '{t}|' || count(*) from {t};\n" for t in names))
    return {a: int(b) for a, b in (line.split("|") for line in out.split() if "|" in line)}


def objects(db: str) -> list[dict]:
    rows = psql(db, f"select coalesce(jsonb_agg(jsonb_build_object('name', name, 'version', version) order by name), '[]'::jsonb) "
                    f"from storage.objects where bucket_id = '{BUCKET}';").strip()
    return json.loads(rows or "[]")


def container_files(storage: str, folder: str) -> dict[str, str]:
    """relative path -> sha256 of every file under a folder of the Storage container (empty if the folder is not there)."""
    if subprocess.run(["docker", "exec", storage, "test", "-d", folder]).returncode:
        return {}
    out = run(["docker", "exec", storage, "find", folder, "-type", "f", "-exec", "sha256sum", "{}", "+"])
    found = {}
    for line in out.splitlines():
        digest, _, path = line.partition("  ")
        if path:
            found[path[len(folder) + 1:]] = digest
    return found


def backup(db: str, storage: str, target: Path) -> dict:
    if target.exists() and any(target.iterdir()):
        raise Refused(f"{target} is not empty: a copy never overwrites another one")
    target.mkdir(parents=True, exist_ok=True)
    names = tables(db)
    listed = [a for t in ["public.*", *AUTH, "storage.objects"] for a in ("-t", t)]
    dump = subprocess.run(["docker", "exec", db, "pg_dump", "-U", "supabase_admin", "-d", "postgres", "--data-only", "--no-owner", *listed],
                          capture_output=True)
    if dump.returncode:
        raise RuntimeError("pg_dump: " + dump.stderr.decode("utf-8", "replace")[-400:])
    (target / "bd.sql").write_bytes(dump.stdout)
    rows, objs = counts(db, names), objects(db)
    files = target / "archivos"
    files.mkdir()
    if subprocess.run(["docker", "exec", storage, "test", "-d", FILES]).returncode == 0:
        run(["docker", "cp", "-a", f"{storage}:{FILES}", str(files)])
    held = sorted(p for p in (files / BUCKET).rglob("*") if p.is_file()) if (files / BUCKET).is_dir() else []
    listing = [{"path": p.relative_to(files / BUCKET).as_posix(), "bytes": p.stat().st_size, "sha256": sha(p)} for p in held]
    have = {f["path"] for f in listing}
    missing = [o["name"] for o in objs if f"{o['name']}/{o['version']}" not in have]
    if missing:                                         # no inventory is written: this folder is not a copy
        raise RuntimeError(f"the copy is incomplete: {len(missing)} evidence object(s) have a row and no file; nothing to trust in {target}")
    inventory = {"format": 1, "created": now(),
                 "db": {"sha256": sha(target / "bd.sql"), "bytes": len(dump.stdout), "rows": rows}, "objects": objs, "files": listing}
    shape = inventory_shape(inventory)                  # what restore will demand, checked while the source is still at hand
    if shape:
        raise RuntimeError("the inventory this copy would carry is not valid, none is written: " + joined(shape))
    (target / INVENTORY).write_text(json.dumps(inventory, indent=1), encoding="utf-8")
    return {"state": "copied", "rows_bytes": len(dump.stdout), "objects": len(objs), "files": len(listing)}


def journal(db: str, target: Path) -> dict:
    rows = json.loads(psql(db, "select public.sync_journal_since();").strip() or "[]")
    target.write_text(json.dumps(rows), encoding="utf-8")
    kinds: dict[str, int] = {}
    for r in rows:
        kinds[r["kind"]] = kinds.get(r["kind"], 0) + 1
    return {"state": "exported", "entries": len(rows), "by_kind": kinds}


def count_ok(v) -> bool:
    return isinstance(v, int) and not isinstance(v, bool) and v >= 0


def safe_relative(p) -> bool:
    """A relative POSIX path that stays inside the folder it is joined to, on Linux and on Windows."""
    return (isinstance(p, str) and p != "" and not p.startswith("/")
            and all(s not in ("", ".", "..") and not set(s) & set("\\:\x00") for s in p.split("/")))


def joined(problems: list[str]) -> str:
    return "; ".join(problems[:8]) + (f"; and {len(problems) - 8} more" if len(problems) > 8 else "")


def inventory_shape(inv) -> list[str]:
    """Every problem of form in an inventory: the types, counts, hashes and paths restore relies on. Reads nothing."""
    if not isinstance(inv, dict):
        return ["the inventory is not a JSON object"]
    problems = []
    if inv.get("format") != 1:
        problems.append(f"unknown inventory format {inv.get('format')!r}")
    db = inv.get("db")
    if not isinstance(db, dict):
        problems.append("«db» is not an object")
    else:
        if not (isinstance(db.get("sha256"), str) and HEX64.match(db["sha256"])):
            problems.append("db.sha256 is not a sha256")
        if not count_ok(db.get("bytes")):
            problems.append("db.bytes is not a count")
        rows = db.get("rows")
        if not isinstance(rows, dict):
            problems.append("db.rows is not an object")
        else:
            for t, n in rows.items():
                if not TABLE.match(t):
                    problems.append(f"db.rows has a name that is not schema.table: {t[:60]!r}")
                elif not count_ok(n):
                    problems.append(f"db.rows[{t}] is not a count")
    for key, fields in (("files", ("path", "bytes", "sha256")), ("objects", ("name", "version"))):
        items = inv.get(key)
        if not isinstance(items, list):
            problems.append(f"«{key}» is not a list")
            continue
        seen: set = set()
        for i, f in enumerate(items):
            if not isinstance(f, dict) or any(k not in f for k in fields):
                problems.append(f"{key}[{i}] is not an object with {', '.join(fields)}")
                continue
            ident = f[fields[0]]
            if not safe_relative(ident):
                problems.append(f"{key}[{i}] has a path that is empty or leaves the copy")
            elif ident in seen:
                problems.append(f"{key}[{i}] is listed twice")
            else:
                seen.add(ident)
            if key == "files":
                if not count_ok(f["bytes"]):
                    problems.append(f"files[{i}].bytes is not a count")
                if not (isinstance(f["sha256"], str) and HEX64.match(f["sha256"])):
                    problems.append(f"files[{i}].sha256 is not a sha256")
            elif not (safe_relative(f["version"]) and "/" not in f["version"]):
                problems.append(f"objects[{i}].version is not one path segment")
    return problems


def check_copy(source: Path) -> dict:
    """The inventory of a copy that is whole. Reads only; raises Refused with every problem found."""
    try:
        inv = json.loads((source / INVENTORY).read_text(encoding="utf-8"))
    except (OSError, ValueError):                       # missing, unreadable, not UTF-8 or not JSON
        raise Refused(f"no readable {INVENTORY} in {source}: this is not a finished copy (an empty copy has an inventory too)")
    shape = inventory_shape(inv)
    if shape:
        raise Refused(f"the {INVENTORY} of {source} is not valid, this is not a finished copy: " + joined(shape))
    problems: list[str] = []
    dump = source / "bd.sql"
    if not dump.is_file():
        problems.append("bd.sql is missing")
    elif dump.stat().st_size != inv["db"]["bytes"] or sha(dump) != inv["db"]["sha256"]:
        problems.append("bd.sql does not match the inventory")
    base = source / "archivos" / BUCKET
    if inv["files"] and not base.is_dir():
        problems.append(f"the folder archivos/{BUCKET} is missing and the inventory lists {len(inv['files'])} file(s)")
    else:
        for f in inv["files"]:
            p = base / f["path"]
            if not p.is_file():
                problems.append(f"file missing: {f['path']}")
            elif p.stat().st_size != f["bytes"]:
                problems.append(f"file of another size than the inventory says: {f['path']}")
            elif sha(p) != f["sha256"]:
                problems.append(f"file changed: {f['path']}")
        if base.is_dir():
            listed = {f["path"] for f in inv["files"]}
            for p in base.rglob("*"):
                if p.is_file() and p.relative_to(base).as_posix() not in listed:
                    problems.append(f"file not in the inventory: {p.relative_to(base).as_posix()}")
    have = {f["path"] for f in inv["files"]}
    for o in inv["objects"]:
        if f"{o['name']}/{o['version']}" not in have:
            problems.append(f"the inventory has an object without file: {o['name']}")
    if problems:
        raise Refused("the copy does not match its inventory: " + joined(problems))
    return inv


def check_journal(entries) -> list[dict]:
    """Every entry must be one the database can replay: none is left to be «skipped» there. Reads only."""
    if not isinstance(entries, list):
        raise Refused("the journal is not a list")
    problems = []
    for i, e in enumerate(entries):
        why = None
        if not isinstance(e, dict):
            why = "not an object"
        elif e.get("kind") not in KINDS:
            why = f"unknown kind {e.get('kind')!r}"
        elif not isinstance(e.get("id"), str) or not e["id"]:
            why = "no id"
        elif e.get("user_id") not in (None, "") and not (isinstance(e["user_id"], str) and UUID.match(e["user_id"])):
            why = "user_id is not a uuid"
        elif e["kind"] in ("record", "consent") and not e.get("user_id"):
            why = f"a {e['kind']} withdrawal without user_id replays nothing"
        elif TAG in json.dumps(e):
            why = f"it contains {TAG}, the quote the replay SQL uses"
        elif e.get("at") is not None:
            try:
                if not isinstance(e["at"], str):
                    raise ValueError
                datetime.datetime.fromisoformat(e["at"].replace("Z", "+00:00"))
            except ValueError:
                why = "«at» is not a time"
        if why:
            problems.append(f"entry {i}: {why}")
    if problems:
        raise Refused("the journal has entries that cannot be replayed (nothing was touched): " + joined(problems))
    return entries


def read_journal(journal_file: Path) -> tuple[bytes, list[dict]]:
    """The journal exactly as read, and its entries once checked."""
    try:
        raw = journal_file.read_bytes()
        entries = json.loads(raw.decode("utf-8"))
    except (OSError, ValueError) as e:                   # UnicodeDecodeError and JSONDecodeError are ValueError
        raise Refused(f"the journal cannot be read ({type(e).__name__}): nothing was touched")
    return raw, check_journal(entries)


def local_url() -> str:
    url = os.environ.get("SUPABASE_URL", "")
    if urllib.parse.urlparse(url).hostname not in ("127.0.0.1", "localhost", "::1"):
        raise Refused("SUPABASE_URL must be the local stack (127.0.0.1): this tool never touches a remote project")
    return url.rstrip("/")


def aside(storage: str, folder: str) -> None:
    """Deletes a folder this tool put next to the live one. Nothing else."""
    if not re.fullmatch(re.escape(FILES) + r"\.(nuevo|previo)-[0-9a-f]{12}", folder):
        raise RuntimeError("refusing to delete " + folder)
    run(["docker", "exec", storage, "rm", "-rf", folder])


def restore_sql(names: list[str], dump: bytes, entries: list[dict], rows: dict[str, int]) -> bytes:
    body = json.dumps(entries)
    if TAG in body:                                      # would close the dollar quote of the journal early
        raise Refused(f"the journal contains {TAG}: nothing was touched")
    if not all(isinstance(t, str) and TABLE.match(t) and count_ok(n) for t, n in rows.items()):
        raise Refused("the row counts of the inventory are not schema.table -> count: nothing was touched")
    expected = json.dumps(rows)
    return (b"begin;\nset local session_replication_role = replica;\ntruncate " + ", ".join(names).encode() + b" cascade;\n" + dump + b"\n"
            # back to the ordinary role: from here on triggers run, as for any writer
            + f"""set local session_replication_role = origin;
set local search_path = public;
do $check$
declare t text; n bigint; want jsonb := '{expected}'::jsonb;
begin
  for t in select jsonb_object_keys(want) loop
    execute 'select count(*) from ' || t into n;
    if n <> (want ->> t)::bigint then raise exception 'rows of % after loading: %, the inventory says %', t, n, want ->> t; end if;
  end loop;
end $check$;
create temp table _restore on commit drop as select public.sync_after_restore({TAG}{body}{TAG}::jsonb) as r;
select 'RESULT ' || r::text from _restore;
do $check$
declare j jsonb := {TAG}{body}{TAG}::jsonb; n integer;
begin
  if ((select r from _restore) ->> 'skipped')::int > 0 then
    raise exception 'the journal has % entries the database could not replay', (select r from _restore) ->> 'skipped';
  end if;
  select count(*) into n from jsonb_array_elements(j) e where
       (e ->> 'kind' = 'record' and exists (select 1 from public.sync_records r where r.owner = (e ->> 'user_id')::uuid and r.id = e ->> 'id' and not r.deleted))
    or (e ->> 'kind' = 'submission' and exists (select 1 from public.gw_submissions x where x.submission_id = e ->> 'id' and x.state <> 'withdrawn'))
    or (e ->> 'kind' = 'publish' and exists (select 1 from public.gw_submissions x where x.submission_id = e ->> 'id' and x.publish))
    or (e ->> 'kind' = 'consent' and exists (select 1 from public.gw_consents k where k.user_id = (e ->> 'user_id')::uuid and k.campaign = e ->> 'id'
          and k.withdrawn is null and (k.granted is null or k.granted <= coalesce((e ->> 'at')::timestamptz, now()))));
  if n > 0 then raise exception '% withdrawal(s) of the journal are not in force after the replay', n; end if;
  if (select count(*) from auth.sessions) > 0 then raise exception 'sessions left after the restore'; end if;
end $check$;
commit;
""".encode("utf-8"))


def remove_evidence(url: str, key: str, names: list[str]) -> list[str]:
    """Deletes each object through the Storage API. Never raises: every failure, of any kind, is returned."""
    failed = []
    for name in names:
        try:
            req = urllib.request.Request(f"{url}/storage/v1/object/{BUCKET}/{urllib.parse.quote(name)}", method="DELETE",
                                         headers={"apikey": key, "authorization": "Bearer " + key})
            with urllib.request.urlopen(req, timeout=30):
                pass
        except urllib.error.HTTPError as e:
            failed.append(f"{name}: HTTP {e.code}")
        except Exception as e:                          # a withdrawal that did not happen is never a success
            failed.append(f"{name}: {type(e).__name__}")
    return failed


# ---- state: restore records and the reopen lock ---------------------------------------------------------------------

def state_dir(option: str | None, name: str) -> Path:
    if option:
        return Path(option)
    if os.environ.get(STATE_ENV):
        return Path(os.environ[STATE_ENV])
    return Path.home() / ".terra-aperta" / "restore" / name


def write_json(path: Path, data: dict) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(data, indent=1, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, path)                                # never a half-written file under the final name


def open_record(state: Path, source: Path, journal_file: Path, raw: bytes, entries: list[dict], only: str | None) -> Path:
    """<state>/restores/<time>-<mark>/ with the journal exactly as read and its hash. Refused if it cannot be written:
    a restore that could not prove afterwards what it reconciled does not start."""
    folder = state / "restores" / stamp()
    try:
        folder.mkdir(parents=True)
        (folder / "journal.json").write_bytes(raw)
        write_json(folder / "record.json", {
            "format": 1, "started": now(), "copy": str(source), "inventory_sha256": sha(source / INVENTORY),
            "journal_file": str(journal_file), "journal_sha256": hashlib.sha256(raw).hexdigest(), "journal_entries": len(entries),
            "journal_by_kind": {k: sum(1 for e in entries if e["kind"] == k) for k in KINDS}, "only": only, "outcome": "started"})
    except OSError as e:
        raise Refused(f"the restore record cannot be written under {state} ({type(e).__name__}): nothing was touched")
    return folder


def close_record(folder: Path, outcome: dict) -> None:
    try:
        data = json.loads((folder / "record.json").read_text(encoding="utf-8"))
        data.update(finished=now(), outcome=outcome.get("state"), result=outcome)
        write_json(folder / "record.json", data)
    except (OSError, ValueError):
        pass                                             # the journal copy and its hash are already there


def read_lock(state: Path) -> dict | None:
    path = state / LOCK
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {"reason": "the lock file is not an object: treat as DO NOT REOPEN"}
    except (OSError, ValueError):
        return {"reason": "the lock file exists and cannot be read: treat as DO NOT REOPEN"}


def write_lock(state: Path, *, reason: str, code: int, only: str | None, pending, problems: int,
               record: Path | None, previous_files: str | None) -> bool:
    """Counts and paths only: never a name, an id or a file content."""
    try:
        state.mkdir(parents=True, exist_ok=True)
        write_json(state / LOCK, {"lock": "DO NOT REOPEN", "format": 1, "at": now(), "reason": reason, "exit": code, "only": only,
                                  "pending_withdrawals": pending, "problems": problems,
                                  "record": record.name if record else None, "previous_files": previous_files,
                                  "clear": "a full restore that answers «restored», or clear-lock --i-have-reconciled"})
        return True
    except OSError:
        return False


def clear_lock(state: Path, keep_in: Path) -> bool:
    """Moves the lock into `keep_in`: it is never simply deleted. True if there was one."""
    path = state / LOCK
    if not path.exists():
        return False
    keep_in.mkdir(parents=True, exist_ok=True)
    os.replace(path, keep_in / f"DO-NOT-REOPEN.cleared-{stamp()}.json")
    return True


# ---- restore --------------------------------------------------------------------------------------------------------

def restore(db: str, storage: str, source: Path, journal_file: Path, only: str | None = None, state: Path | None = None) -> dict:
    if only not in (None, "db", "files"):
        raise Refused(f"--only takes db or files, not {only!r}")
    if state is None:
        raise Refused("no state folder for the restore record and the reopen lock")
    # ---- 1 · read everything first. Nothing is touched if any of this raises.
    url, key = local_url(), os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
    if only is None and not key:
        raise Refused("SUPABASE_SERVICE_ROLE_KEY missing (read it from «supabase status -o env»; it is never printed)")
    inv = check_copy(source)
    raw, entries = read_journal(journal_file)
    dump = (source / "bd.sql").read_bytes()
    sql = None
    if only != "files":                                  # the only outside call of this step, and it only reads
        names = tables(db)
        unknown = sorted(set(inv["db"]["rows"]) - set(names))
        if unknown:
            raise Refused("the copy has tables this database does not have: " + ", ".join(unknown))
        sql = restore_sql(names, dump, entries, inv["db"]["rows"])
    record = open_record(state, source, journal_file, raw, entries, only)
    progress = {"touched": False}
    try:
        out = _apply(db, storage, source, url, key, inv, entries, sql, only, progress)
    except Refused as e:
        close_record(record, {"state": "refused", "undone": e.undone, "why": str(e)})
        raise
    except Exception as e:
        close_record(record, {"state": "failed", "touched": progress["touched"], "why": str(e)[-500:]})
        raise Failed(str(e)[-500:], touched=progress["touched"], record=record) from e
    out.update(record=str(record), journal_sha256=hashlib.sha256(raw).hexdigest())
    close_record(record, out)
    return out


def _apply(db: str, storage: str, source: Path, url: str, key: str, inv: dict, entries: list[dict], sql: bytes | None,
           only: str | None, progress: dict) -> dict:
    do_db, do_files = only != "files", only != "db"
    gone = {e["id"] for e in entries if e["kind"] == "evidence"}
    want = {f["path"]: f["sha256"] for f in inv["files"]}
    keep = {p: h for p, h in want.items() if p.rsplit("/", 1)[0] not in gone}     # a file is <object name>/<version>
    mark = uuid.uuid4().hex[:12]
    new, old = f"{FILES}.nuevo-{mark}", f"{FILES}.previo-{mark}"

    # ---- 2 · the files of the copy next to the ones in use, checked there. The live folder is not touched.
    if do_files:
        try:
            if inv["files"]:
                run(["docker", "cp", "-a", str(source / "archivos" / BUCKET), f"{storage}:{new}"])
            else:
                run(["docker", "exec", storage, "mkdir", "-p", new])
            if only == "files":                          # no Storage API (it deletes rows): withdrawn files are left out here
                for name in sorted(gone & {o["name"] for o in inv["objects"]}):   # names from the inventory, safe_relative
                    run(["docker", "exec", storage, "rm", "-rf", f"{new}/{name}"])
            if container_files(storage, new) != (keep if only == "files" else want):
                raise Refused("the files did not arrive whole next to the live ones: nothing was touched")
        except Exception:
            subprocess.run(["docker", "exec", storage, "rm", "-rf", new], capture_output=True)
            raise

    # ---- 3 · swap the folders and bring the rows back in one transaction; undo the swap if it fails.
    had = do_files and subprocess.run(["docker", "exec", storage, "test", "-d", FILES]).returncode == 0
    progress["touched"] = True
    if do_files:
        if had:
            run(["docker", "exec", storage, "mv", FILES, old])
        run(["docker", "exec", storage, "mv", new, FILES])
    result: dict = {}
    if do_db:
        try:
            answer = psql(db, sql)
        except Exception as e:                           # psql failed: ON_ERROR_STOP, the transaction did not commit
            if do_files:
                run(["docker", "exec", storage, "mv", FILES, new])
                if had:
                    run(["docker", "exec", storage, "mv", old, FILES])
                aside(storage, new)
            raise Refused("the rows could not be restored and the journal replayed; the transaction was rolled back"
                          + (" and the files in use are the ones from before" if do_files else "")
                          + f": the destination is as it was. Cause: {str(e)[-300:]}", undone=True)
        # psql answered, so the transaction committed: from here nothing is swapped back (rows and files would disagree).
        lines = [line[7:] for line in answer.splitlines() if line.startswith("RESULT ")]
        if not lines:
            raise RuntimeError("the transaction committed but its result was not returned")
        result = json.loads(lines[0])
        if not isinstance(result, dict) or any(k not in result for k in ("replayed", "skipped", "sessions_ended", "epoch")):
            raise RuntimeError("the transaction committed but its result is not the expected object")
    base = {"journal_entries": len(entries), **{k: result.get(k) for k in ("replayed", "skipped", "sessions_ended", "epoch")}}

    # ---- 4 · from here the copy is in place. Rows, files and contents are compared with the inventory.
    if only == "db":
        rows_now = {o["name"]: o["version"] for o in objects(db)}
        expected = {o["name"]: o["version"] for o in inv["objects"]}
        listed = sorted(set(rows_now) & (gone | set(result.get("evidence_to_remove", []))))
        problems = [f"evidence row missing: {n}" for n in sorted(set(expected) - set(rows_now))]
        problems += [f"evidence row not in the copy: {n}" for n in sorted(set(rows_now) - set(expected))]
        problems += [f"evidence withdrawn after the copy is listed again: {n}" for n in listed]
        caveat = ("database only: the rows are those of the copy and the files were not touched. Rows may point to files that are "
                  "not there, and the rows of evidence withdrawn after the copy are back until the Storage API removes them")
        report = {**base, "pending_withdrawals": len(listed), "objects": len(rows_now)}
        previous = None
    elif only == "files":
        files_now = container_files(storage, FILES)
        problems = [f"file differs from the copy: {p}" for p in sorted(set(files_now) | set(keep)) if files_now.get(p) != keep.get(p)]
        caveat = ("files only: the files are those of the copy minus the evidence withdrawn after it, and the database was not "
                  "touched. Rows may point to files that are gone and files may have no row")
        report = {**base, "pending_withdrawals": sum(1 for p in files_now if p.rsplit("/", 1)[0] in gone),
                  "files_checked": len(keep), "files_left_out": len(want) - len(keep)}
        previous = old if had else None                  # kept: a rehearsal must not destroy the only copy of a file
    else:
        pending = sorted(set(result.get("evidence_to_remove", [])) | {o["name"] for o in objects(db) if o["name"] in gone})
        failed = remove_evidence(url, key, pending)
        rows_now = {o["name"]: o["version"] for o in objects(db)}
        files_now = container_files(storage, FILES)
        expected = {o["name"]: o["version"] for o in inv["objects"] if o["name"] not in gone}
        problems = list(failed)
        problems += [f"evidence still listed: {n}" for n in sorted(set(rows_now) & gone)]
        problems += [f"evidence row missing: {n}" for n in sorted(set(expected) - set(rows_now))]
        problems += [f"evidence row not in the copy: {n}" for n in sorted(set(rows_now) - set(expected))]
        for name, version in expected.items():
            path = f"{name}/{version}"
            if files_now.get(path) != want.get(path):
                problems.append(f"content differs or is missing: {name}")
        problems += [f"file left behind: {p}" for p in sorted(files_now) if p.rsplit("/", 1)[0] in gone]
        problems += [f"file not in the copy: {p}" for p in sorted(files_now) if p not in want]
        left = {n for n in rows_now if n in gone} | {p.rsplit("/", 1)[0] for p in files_now if p.rsplit("/", 1)[0] in gone}
        report = {**base, "evidence_removed": len(pending) - len(failed), "evidence_failed": failed,
                  "evidence_rows_left": len(set(rows_now) & gone), "evidence_files_left": sum(1 for p in files_now if p.rsplit("/", 1)[0] in gone),
                  "pending_withdrawals": len(left), "objects": len(rows_now), "files_checked": len(expected)}
        if problems:
            return {"state": "DO NOT REOPEN", **report, "problems": problems[:12], "problem_count": len(problems),
                    "previous_files": old if had else None, "next": "fix the cause and run restore again with the same copy and journal"}
        if had:
            aside(storage, old)
        return {"state": "restored", "partial": False, **report}
    return {"state": "partial", "partial": True, "only": only, **report, "caveat": caveat,
            "problems": problems[:12], "problem_count": len(problems), "previous_files": previous,
            "next": "DO NOT REOPEN: run a full restore (without --only) with the same copy and journal"}


# ---- command line ---------------------------------------------------------------------------------------------------

def parse(argv: list[str]) -> tuple[list[str], dict]:
    opts: dict = {"only": None, "state": None, "reconciled": False}
    args: list[str] = []
    it = iter(argv)
    for a in it:
        if a in ("--only", "--state"):
            value = next(it, None)
            if value is None:
                raise Refused(f"{a} needs a value")
            opts[a[2:]] = value
        elif a.startswith(("--only=", "--state=")):
            k, _, value = a[2:].partition("=")
            opts[k] = value
        elif a == "--i-have-reconciled":
            opts["reconciled"] = True
        elif a.startswith("--"):
            raise Refused(f"unknown option {a}")
        else:
            args.append(a)
    need = {"backup": 2, "journal": 2, "verify": 1, "restore": 3, "clear-lock": 1}
    if not args or args[0] not in need:
        raise Refused("unknown command. " + USAGE)
    if args[0] == "restore" and len(args) == 2:
        raise Refused("the journal is required: without it the restore would bring back what was withdrawn after the copy. "
                      "If nothing was withdrawn, pass a file containing [] (what «journal» exports then)")
    if len(args) < need[args[0]]:
        raise Refused("missing argument. " + USAGE)
    if opts["only"] is not None and args[0] != "restore":
        raise Refused("--only applies to restore only")
    if opts["only"] not in (None, "db", "files"):
        raise Refused(f"--only takes db or files, not {opts['only']!r}")
    if args[0] == "clear-lock" and not opts["reconciled"]:
        raise Refused("clear-lock removes the reopen lock only with --i-have-reconciled, after checking by hand what the lock reports")
    return args, opts


def refusal(e: Refused) -> dict:
    return {"state": "refused", "touched": False, **({"undone": True} if e.undone else {}), "why": str(e)}


def main(argv: list[str]) -> int:
    try:
        args, opts = parse(argv)
    except Refused as e:
        print(__doc__ or USAGE, file=sys.stderr)         # __doc__ is None under python -OO
        print(json.dumps(refusal(e), ensure_ascii=False))
        return 2
    cmd, state, lock = args[0], None, None
    try:
        name = os.environ.get("SUPABASE_PROJECT_ID") or project()
        db, storage = f"supabase_db_{name}", f"supabase_storage_{name}"
        state = state_dir(opts["state"], name)
        if cmd == "backup":
            out = backup(db, storage, Path(args[1]))
        elif cmd == "journal":
            out = journal(db, Path(args[1]))
        elif cmd == "clear-lock":
            out = {"state": "lock cleared" if clear_lock(state, state / "cleared-locks") else "no lock"}
        elif cmd == "verify":
            found = read_lock(state)
            out = {"state": "locked" if found else "unlocked", "lock": found}
            if len(args) > 1:
                inv = check_copy(Path(args[1]))
                n = len(read_journal(Path(args[2]))[1]) if len(args) > 2 else None
                out.update(copy="restorable", objects=len(inv["objects"]), files=len(inv["files"]), journal_entries=n)
                if not found:
                    out["state"] = "restorable"
        else:
            out = restore(db, storage, Path(args[1]), Path(args[2]), opts["only"], state)
            if out["state"] == "restored":
                out["lock_cleared"] = clear_lock(state, Path(out["record"]))
            else:
                lock = {"reason": (f"partial restore (--only {out.get('only')}): rows and files may disagree" if out["state"] == "partial"
                                   else "withdrawals or contents could not be reconciled after the copy was put in place"),
                        "pending": out.get("pending_withdrawals"), "problems": out.get("problem_count", 0),
                        "record": Path(out["record"]), "previous_files": out.get("previous_files")}
    except Refused as e:
        out = refusal(e)
        if cmd == "verify" and state is not None:
            out["lock"] = read_lock(state)
        print(json.dumps(out, ensure_ascii=False))
        return 2
    except Exception as e:                             # never a traceback: exit 1 means DO NOT REOPEN and is said on purpose
        touched = bool(getattr(e, "touched", False))
        out = {"state": "failed", "touched": touched, "why": str(e)[-500:]}
        if touched and state is not None:
            out["lock_written"] = write_lock(state, reason="failed after the destination was touched", code=3, only=opts["only"],
                                             pending=None, problems=1, record=getattr(e, "record", None), previous_files=None)
        print(json.dumps(out, ensure_ascii=False))
        return 3
    code = 0 if out["state"] in DONE else 1
    if lock:
        out["lock_written"] = write_lock(state, reason=lock["reason"], code=code, only=opts["only"], pending=lock["pending"],
                                         problems=lock["problems"], record=lock["record"], previous_files=lock["previous_files"])
    print(json.dumps(out, ensure_ascii=False))
    return code


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
