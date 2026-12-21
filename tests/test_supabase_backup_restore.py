"""supabase/backup_restore.py without Docker: every outside call is replaced and recorded.

The Storage container is a temporary folder (its file backend under /mnt/stub/stub) and the database a dict, so a
refusal can be proved to leave the destination IDENTICAL: no outside call and the same tree hash before and after.

What is proved here: a copy that does not match its inventory, or a journal that is missing, unreadable or has an entry
the database would skip, is refused before any call that changes the destination; a failure while the rows load swaps
the folders back; evidence that could not be removed answers «DO NOT REOPEN», exit 1 and the reopen lock; the journal
applied is kept with its hash; --only db makes no Storage call and --only files no database call, and neither answers
a plain success; and all of it holds under «python -O» (one test spawns it). The real stack is rehearsed by
supabase/recovery_check.py.
"""
import ast
import contextlib
import hashlib
import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
import urllib.error
from pathlib import Path
from unittest import mock

from supabase import backup_restore as tool

REPO = Path(__file__).resolve().parents[1]
A = "00000000-0000-4000-8000-0000000000aa"
UNO, DOS, TRES = f"{A}/uno.png", f"{A}/dos.png", f"{A}/tres.png"
DB, STORAGE = "supabase_db_test", "supabase_storage_test"


def digest(body: bytes) -> str:
    return hashlib.sha256(body).hexdigest()


def tree_hash(root: Path) -> str:
    """Every path, kind and content under a folder: equal hashes mean an identical tree."""
    h = hashlib.sha256()
    if root.exists():
        for p in sorted(root.rglob("*")):
            h.update(p.relative_to(root).as_posix().encode("utf-8") + b"\0" + (b"dir" if p.is_dir() else digest(p.read_bytes()).encode()) + b"\n")
    return h.hexdigest()


class FakeStack:
    """The Storage container's file system in a temporary folder and the database as a dict. Every call is recorded,
    labelled «db: …», «storage: …» or «storage api: …»."""

    def __init__(self, root: Path, live_files: dict, live_rows: dict, copy_objects: list):
        self.root, self.calls, self.rows, self.sessions, self.copy_objects = root, [], dict(live_rows), 1, copy_objects
        self.sql_fails = self.answer = self.mv_fails_at = None
        self.tables_fail, self.api, self.mvs = False, "ok", 0
        for path, body in live_files.items():
            f = self.host(tool.FILES) / path
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_bytes(body)

    def host(self, path: str) -> Path:
        return self.root / path.lstrip("/")

    def snapshot(self):
        return tree_hash(self.root), json.dumps(self.rows, sort_keys=True), self.sessions

    def run(self, args, data=None, check=True):
        if args[1] == "cp":
            self.calls.append("storage: cp")
            shutil.copytree(args[3], self.host(args[4].split(":", 1)[1]))
            return ""
        if args[2] != STORAGE:
            raise AssertionError(f"unexpected call {args[:4]}")
        cmd = args[3:]
        self.calls.append(f"storage: {cmd[0]}")
        if cmd[0] == "mkdir":
            self.host(cmd[-1]).mkdir(parents=True, exist_ok=True)
        elif cmd[0] == "mv":
            self.mvs += 1
            if self.mv_fails_at == self.mvs:
                raise RuntimeError("docker exec mv…: device or resource busy")
            os.rename(self.host(cmd[1]), self.host(cmd[2]))
        elif cmd[0] == "rm":
            shutil.rmtree(self.host(cmd[-1]), ignore_errors=True)
        else:
            raise AssertionError(f"unexpected command {cmd}")
        return ""

    def subprocess_run(self, args, **kwargs):
        if args[2] != STORAGE:
            raise AssertionError(f"unexpected call {args[:4]}")
        cmd = args[3:]
        self.calls.append(f"storage: {cmd[0]}")
        if cmd[0] == "test":
            return mock.Mock(returncode=0 if self.host(cmd[-1]).is_dir() else 1)
        if cmd[0] == "rm":
            shutil.rmtree(self.host(cmd[-1]), ignore_errors=True)
            return mock.Mock(returncode=0)
        raise AssertionError(f"unexpected command {cmd}")

    def psql(self, db, sql):
        if db != DB:
            raise AssertionError(db)
        if isinstance(sql, bytes):
            self.calls.append("db: transaction")
            if self.sql_fails:
                raise RuntimeError(f"psql: ERROR: {self.sql_fails}")
            self.rows, self.sessions = {o["name"]: o["version"] for o in self.copy_objects}, 0
            if self.answer is not None:
                return self.answer
            entries = json.loads(sql.split(tool.TAG.encode())[1])
            gone = {e["id"] for e in entries if e["kind"] == "evidence"}
            return "RESULT " + json.dumps({"replayed": 0, "skipped": 0, "sessions_ended": 1, "epoch": "e", "evidence_to_remove": sorted(gone & set(self.rows))})
        if "pg_tables" in sql:
            self.calls.append("db: read tables")
            if self.tables_fail:
                raise RuntimeError("docker exec -i supabase_db_test psql…: Cannot connect to the Docker daemon")
            return "public.sync_records\n"
        if "storage.objects" in sql:
            self.calls.append("db: read objects")
            return json.dumps([{"name": n, "version": v} for n, v in sorted(self.rows.items())])
        raise AssertionError(sql)

    def container_files(self, storage, folder):
        self.calls.append("storage: read files")
        base = self.host(folder)
        return {p.relative_to(base).as_posix(): digest(p.read_bytes()) for p in base.rglob("*") if p.is_file()} if base.is_dir() else {}

    def remove(self, url, key, names):
        self.calls.append("storage api: delete")
        if self.api == "fails":
            return [f"{n}: HTTP 500" for n in names]
        for n in names:
            self.rows.pop(n, None)
            if self.api != "keeps the file":
                shutil.rmtree(self.host(tool.FILES) / n, ignore_errors=True)
        return []

    def live_files(self) -> dict:
        return self.container_files(STORAGE, tool.FILES)

    def folders(self) -> list:
        return sorted(p.name for p in self.host(tool.PARENT).iterdir())


class BackupRestore(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix="ta-test-copia-"))
        self.addCleanup(shutil.rmtree, self.dir, True)
        self.copy, self.state = self.dir / "copia", self.dir / "estado"
        self.objects = [{"name": UNO, "version": "v1"}, {"name": DOS, "version": "v2"}]
        self.bodies = {f"{UNO}/v1": b"uno", f"{DOS}/v2": b"dos"}
        files = self.copy / "archivos" / tool.BUCKET
        for path, body in self.bodies.items():
            (files / path).parent.mkdir(parents=True)
            (files / path).write_bytes(body)
        (self.copy / "bd.sql").write_bytes(b"-- synthetic rows\n")
        self.inventory = {"format": 1, "created": "2026-12-20T00:00:00+00:00", "objects": self.objects,
                          "files": [{"path": p, "bytes": len(b), "sha256": digest(b)} for p, b in self.bodies.items()],
                          "db": {"sha256": digest(b"-- synthetic rows\n"), "bytes": 18, "rows": {"public.sync_records": 0}}}
        self.write_inventory()
        self.journal = self.dir / "diario.json"           # dos.png was deleted after the copy
        self.journal.write_text(json.dumps([{"kind": "evidence", "id": DOS, "user_id": A, "at": "2026-12-20T10:00:00+00:00"}]), encoding="utf-8")
        # the destination now: uno as in the copy, dos deleted after the copy, tres added after it
        self.stack = FakeStack(self.dir / "destino", {f"{UNO}/v1": b"uno", f"{TRES}/v9": b"tres"}, {UNO: "v1", TRES: "v9"}, self.objects)

    def write_inventory(self, inv=None):
        (self.copy / tool.INVENTORY).write_text(json.dumps(self.inventory if inv is None else inv), encoding="utf-8")

    def main(self, *argv, key=True):
        env = {"SUPABASE_URL": "http://127.0.0.1:55321", "SUPABASE_PROJECT_ID": "test", tool.STATE_ENV: str(self.state)}
        if key:
            env["SUPABASE_SERVICE_ROLE_KEY"] = "not-a-key"
        out, err = io.StringIO(), io.StringIO()
        with mock.patch.dict(os.environ, env), mock.patch.object(tool, "psql", self.stack.psql), mock.patch.object(tool, "run", self.stack.run), \
                mock.patch.object(tool, "remove_evidence", self.stack.remove), mock.patch.object(tool, "container_files", self.stack.container_files), \
                mock.patch.object(tool.subprocess, "run", self.stack.subprocess_run), contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
            if not key:
                os.environ.pop("SUPABASE_SERVICE_ROLE_KEY", None)
            code = tool.main([str(a) for a in argv])
        return code, json.loads(out.getvalue().strip().splitlines()[-1])

    def restore(self, *extra, key=True):
        return self.main("restore", self.copy, self.journal, *extra, key=key)

    def lock(self):
        path = self.state / tool.LOCK
        return json.loads(path.read_text(encoding="utf-8")) if path.exists() else None

    def records(self) -> list:
        return sorted((self.state / "restores").iterdir()) if (self.state / "restores").is_dir() else []

    def assert_refused_untouched(self, *argv, reads=(), key=True):
        """Exit 2, «touched»: false, no call but the reads named, destination and state folder byte for byte the same."""
        before, state_before, n = self.stack.snapshot(), tree_hash(self.state), len(self.stack.calls)
        code, out = self.main(*argv, key=key) if argv else self.restore(key=key)
        self.assertEqual((code, out["state"], out["touched"]), (2, "refused", False), out)
        self.assertNotIn("undone", out)
        self.assertEqual(self.stack.calls[n:], list(reads), "no outside call before the copy and the journal are read")
        self.assertEqual(self.stack.snapshot(), before, "the destination must be identical")
        self.assertEqual(tree_hash(self.state), state_before, "no record and no lock for a refusal")
        return out["why"]

    # ---- the whole path ------------------------------------------------------------------------------------------

    def test_a_whole_copy_is_restored_the_journal_kept_and_the_previous_files_removed_last(self):
        code, out = self.restore()
        calls = list(self.stack.calls)
        self.assertEqual((code, out["state"], out["partial"], out["evidence_rows_left"], out["pending_withdrawals"]), (0, "restored", False, 0, 0), out)
        self.assertEqual(self.stack.live_files(), {f"{UNO}/v1": digest(b"uno")})        # dos withdrawn again, tres not in the copy
        self.assertEqual((self.stack.rows, self.stack.sessions), ({UNO: "v1"}, 0))
        self.assertEqual(self.stack.folders(), [tool.BUCKET])                            # nothing left aside
        self.assertLess(calls.index("storage: cp"), calls.index("storage: mv"))          # files next to the live ones first
        self.assertLess(calls.index("storage: mv"), calls.index("db: transaction"))
        self.assertEqual(calls[-1], "storage: rm")                                       # the previous files go only at the very end
        self.assertIsNone(self.lock())
        # the journal applied is kept next to the record of this restore, byte for byte, with its hash
        (record,) = self.records()
        self.assertEqual(Path(out["record"]), record)
        kept = (record / "journal.json").read_bytes()
        self.assertEqual(kept, self.journal.read_bytes())
        data = json.loads((record / "record.json").read_text(encoding="utf-8"))
        self.assertEqual((data["journal_sha256"], out["journal_sha256"]), (digest(kept), digest(kept)))
        self.assertEqual((data["outcome"], data["journal_entries"], data["journal_by_kind"]["evidence"], data["only"]), ("restored", 1, 1, None))
        self.assertEqual(data["inventory_sha256"], digest((self.copy / tool.INVENTORY).read_bytes()))

    def test_an_empty_copy_with_inventory_is_legitimate_and_restores(self):
        shutil.rmtree(self.copy / "archivos")
        self.stack.copy_objects = []
        self.inventory.update(objects=[], files=[])
        self.write_inventory()
        self.assertEqual(tool.check_copy(self.copy)["files"], [])
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["objects"]), (0, "restored", 0), out)
        self.assertEqual((self.stack.live_files(), self.stack.rows), ({}, {}))
        self.assertTrue(self.stack.host(tool.FILES).is_dir())
        self.assertEqual(self.stack.folders(), [tool.BUCKET])

    # ---- refusals before anything --------------------------------------------------------------------------------

    def test_an_invalid_inventory_is_refused_with_the_destination_identical(self):
        good = json.loads(json.dumps(self.inventory))
        path = self.copy / tool.INVENTORY
        for raw in (b"{", b"\xff\xfe not utf-8", b"[]", b"null"):                        # bad JSON, not an object
            path.write_bytes(raw)
            self.assertIn("not a finished copy", self.assert_refused_untouched())

        def bad(change, why):
            inv = json.loads(json.dumps(good))
            change(inv)
            self.write_inventory(inv)
            self.assertIn(why, self.assert_refused_untouched())

        bad(lambda i: i.update(format=2), "unknown inventory format 2")                  # what the removed «assert» guarded
        bad(lambda i: i.pop("files"), "«files» is not a list")
        bad(lambda i: i["db"].update(rows=[]), "db.rows is not an object")
        bad(lambda i: i["db"]["rows"].update({"public.sync_records": -1}), "is not a count")              # wrong count
        bad(lambda i: i["db"]["rows"].update({"public.sync_records": True}), "is not a count")
        bad(lambda i: i["db"]["rows"].update({"public.x'; drop table y; --": 0}), "not schema.table")
        bad(lambda i: i["db"].update(sha256="0" * 64), "bd.sql does not match")                            # wrong hash
        bad(lambda i: i["db"].update(bytes=19), "bd.sql does not match")                                   # wrong size
        bad(lambda i: i["db"].update(sha256="no"), "db.sha256 is not a sha256")
        bad(lambda i: i["files"][0].update(sha256="0" * 64), "file changed")
        bad(lambda i: i["files"][0].update(bytes=99), "file of another size")
        bad(lambda i: i["files"][0].update(path="../../fuera"), "leaves the copy")
        bad(lambda i: i["files"][0].update(path="C:/Windows"), "leaves the copy")
        bad(lambda i: i["files"].append(dict(i["files"][0])), "listed twice")
        bad(lambda i: i["objects"].append({"name": TRES, "version": "v9"}), "object without file")
        bad(lambda i: i["objects"][0].update(version="v1/../.."), "not one path segment")
        self.write_inventory(good)
        target = self.copy / "archivos" / tool.BUCKET / UNO / "v1"
        target.write_bytes(b"otr")                                                       # same size, other content
        self.assertIn("file changed", self.assert_refused_untouched())
        target.unlink()                                                                  # a listed file missing
        self.assertIn("file missing", self.assert_refused_untouched())
        target.write_bytes(b"uno")
        (target.parent / "intruso").write_bytes(b"x")                                    # an extra file, not listed
        self.assertIn("not in the inventory", self.assert_refused_untouched())
        (target.parent / "intruso").unlink()
        (self.copy / "bd.sql").write_bytes(b"-- other rows\n")
        self.assertIn("bd.sql does not match", self.assert_refused_untouched())
        (self.copy / tool.INVENTORY).unlink()
        self.assertIn("not a finished copy", self.assert_refused_untouched())

    def test_a_copy_without_its_evidence_folder_is_not_an_empty_copy(self):
        shutil.rmtree(self.copy / "archivos")
        self.assertIn("is missing and the inventory lists 2", self.assert_refused_untouched())

    def test_a_journal_omitted_unreadable_or_not_json_is_refused_before_anything(self):
        # omitted: restore takes the journal as a required argument; without it the withdrawals since the copy come back
        self.assertIn("the journal is required", self.assert_refused_untouched("restore", self.copy))
        self.assertIn("the journal is required", self.assert_refused_untouched("restore", self.copy, "--only", "db"))
        self.assertIn("cannot be read (FileNotFoundError)", self.assert_refused_untouched("restore", self.copy, self.dir / "no-existe.json"))
        self.assertIn("cannot be read", self.assert_refused_untouched("restore", self.copy, self.dir))        # a folder
        for raw in (b"[{", b"", b"\xff\xfe[]"):
            self.journal.write_bytes(raw)
            self.assertIn("cannot be read", self.assert_refused_untouched())
        self.journal.write_text("{}", encoding="utf-8")
        self.assertIn("not a list", self.assert_refused_untouched())

    def test_a_journal_entry_the_database_does_not_know_is_refused_before_anything(self):
        good = json.loads(self.journal.read_text(encoding="utf-8"))
        for bad in ({"kind": "evidence", "id": "x", "at": "invalid"}, {"kind": "inventado", "id": "x"}, {"kind": "submission"}, "suelto",
                    {"kind": "record", "id": "p", "user_id": "no-uuid"}, {"kind": "record", "id": "p"}, {"kind": "consent", "id": "c", "user_id": ""},
                    {"kind": "evidence", "id": "x$journal$; drop table y; --"}):
            self.journal.write_text(json.dumps([*good, bad]), encoding="utf-8")
            self.assertIn("entry 1", self.assert_refused_untouched(), bad)

    def test_an_entry_the_database_skips_rolls_back_and_puts_the_files_back_exactly(self):
        # well formed but unknown to this database: sync_after_restore counts it as skipped and the transaction raises
        before = self.stack.snapshot()
        self.stack.sql_fails = "the journal has 1 entries the database could not replay"
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["touched"], out.get("undone")), (2, "refused", False, True), out)
        self.assertIn("the destination is as it was", out["why"])
        self.assertEqual(self.stack.snapshot(), before)                                 # same tree hash: folders swapped back
        after = self.stack.calls[self.stack.calls.index("db: transaction") + 1:]
        self.assertEqual(after, ["storage: mv", "storage: mv", "storage: rm"])
        self.assertNotIn("storage api: delete", self.stack.calls)
        self.assertIsNone(self.lock())
        (record,) = self.records()
        self.assertEqual(json.loads((record / "record.json").read_text(encoding="utf-8"))["outcome"], "refused")

    def test_tables_the_database_does_not_have_are_refused_after_one_read(self):
        self.inventory["db"]["rows"]["public.inventada"] = 0
        self.write_inventory()
        self.assertIn("tables this database does not have", self.assert_refused_untouched(reads=["db: read tables"]))

    def test_other_refusals_of_the_request(self):
        self.assertIn("SUPABASE_SERVICE_ROLE_KEY", self.assert_refused_untouched(key=False))
        with mock.patch.dict(os.environ, {"SUPABASE_URL": "https://proyecto.supabase.co"}):
            with self.assertRaises(tool.Refused):
                tool.local_url()
        self.assertIn("db or files", self.assert_refused_untouched("restore", self.copy, self.journal, "--only", "todo"))
        self.assertIn("applies to restore", self.assert_refused_untouched("verify", self.copy, "--only", "db"))
        self.assertIn("unknown option", self.assert_refused_untouched("restore", self.copy, self.journal, "--force"))
        self.assertIn("unknown command", self.assert_refused_untouched("restaurar", self.copy))

    # ---- withdrawals that fail, and the reopen lock -------------------------------------------------------------

    def test_evidence_that_could_not_be_removed_means_do_not_reopen_and_locks(self):
        self.stack.api = "fails"
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["evidence_rows_left"], out["pending_withdrawals"]), (1, "DO NOT REOPEN", 1, 1), out)
        self.assertNotEqual(self.stack.calls[-1], "storage: rm")                         # the previous files are kept aside
        self.assertTrue(out["previous_files"].startswith(tool.FILES + ".previo-"))
        self.assertTrue(self.stack.host(out["previous_files"]).is_dir())
        lock = self.lock()
        self.assertEqual((lock["exit"], lock["pending_withdrawals"], lock["problems"], lock["previous_files"]), (1, 1, out["problem_count"], out["previous_files"]))
        self.assertEqual(lock["record"], Path(out["record"]).name)
        text = (self.state / tool.LOCK).read_text(encoding="utf-8")
        self.assertNotIn(A, text, "the lock carries counts, never ids or names")
        self.assertNotIn("uno", text)

    def test_a_removal_that_answers_ok_but_leaves_the_file_is_still_do_not_reopen(self):
        self.stack.api = "keeps the file"
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["evidence_files_left"]), (1, "DO NOT REOPEN", 1), out)
        self.assertIsNotNone(self.lock())

    def test_remove_evidence_never_raises_every_failure_is_returned(self):
        errors = [urllib.error.HTTPError("u", 500, "x", {}, None), urllib.error.URLError("refused"), TimeoutError(), ValueError("odd")]
        with mock.patch.object(tool.urllib.request, "urlopen", side_effect=errors):
            failed = tool.remove_evidence("http://127.0.0.1:1", "k", ["a", "b", "c", "d"])
        self.assertEqual(failed, ["a: HTTP 500", "b: URLError", "c: TimeoutError", "d: ValueError"])

    def test_the_lock_blocks_verify_until_a_full_restore_or_clear_lock(self):
        self.stack.api = "fails"
        self.assertEqual(self.restore()[0], 1)
        code, out = self.main("verify")
        self.assertEqual((code, out["state"], out["lock"]["pending_withdrawals"]), (1, "locked", 1), out)
        code, out = self.main("verify", self.copy, self.journal)
        self.assertEqual((code, out["state"], out["copy"]), (1, "locked", "restorable"), out)
        code, out = self.main("clear-lock")
        self.assertEqual(code, 2)
        self.assertIsNotNone(self.lock(), "clear-lock without --i-have-reconciled changes nothing")
        self.stack.api = "ok"                                                            # the cause is fixed: run restore again
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["lock_cleared"]), (0, "restored", True), out)
        self.assertIsNone(self.lock())
        self.assertEqual(len(list(Path(out["record"]).glob("DO-NOT-REOPEN.cleared-*.json"))), 1)   # kept, not deleted
        self.assertEqual(self.main("verify"), (0, {"state": "unlocked", "lock": None}))

    def test_clear_lock_with_the_explicit_flag(self):
        self.stack.api = "fails"
        self.restore()
        code, out = self.main("clear-lock", "--i-have-reconciled")
        self.assertEqual((code, out["state"]), (0, "lock cleared"))
        self.assertIsNone(self.lock())
        self.assertEqual(len(list((self.state / "cleared-locks").iterdir())), 1)
        self.assertEqual(self.main("clear-lock", "--i-have-reconciled"), (0, {"state": "no lock"}))
        self.assertEqual(self.main("verify")[0], 0)

    def test_a_failure_after_the_destination_was_touched_locks_and_one_before_does_not(self):
        self.stack.mv_fails_at = 2                                                       # live folder moved aside, copy not in place
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["touched"], out["lock_written"]), (3, "failed", True, True), out)
        self.assertEqual((self.lock()["exit"], self.lock()["reason"]), (3, "failed after the destination was touched"))
        self.assertEqual(json.loads((self.records()[0] / "record.json").read_text(encoding="utf-8"))["outcome"], "failed")
        self.setUp()
        self.stack.tables_fail = True                                                    # docker not running: nothing touched
        code, out = self.restore()
        self.assertEqual((code, out["state"], out["touched"]), (3, "failed", False), out)
        self.assertIsNone(self.lock())
        self.assertEqual(self.records(), [])

    def test_a_committed_transaction_whose_answer_is_lost_is_not_swapped_back(self):
        self.stack.answer = ""                                                           # psql exit 0, no RESULT line
        code, out = self.restore()
        self.assertEqual((code, out["touched"]), (3, True), out)
        self.assertEqual(self.stack.live_files(), {p: digest(b) for p, b in self.bodies.items()})   # the copy stays with its rows
        self.assertIsNotNone(self.lock())

    # ---- one half only ---------------------------------------------------------------------------------------------

    def test_only_db_makes_no_storage_call_and_is_partial(self):
        files_before = tree_hash(self.stack.root)
        code, out = self.restore("--only", "db", key=False)                             # no service key needed: no Storage API
        self.assertEqual((code, out["state"], out["partial"], out["only"], out["pending_withdrawals"]), (1, "partial", True, "db", 1), out)
        self.assertEqual([c for c in self.stack.calls if not c.startswith("db: ")], [], "--only db never calls Storage")
        self.assertEqual(tree_hash(self.stack.root), files_before)
        self.assertEqual(self.stack.rows, {UNO: "v1", DOS: "v2"})                        # dos is back until the files step removes it
        self.assertIn("Rows may point to files", out["caveat"])
        lock = self.lock()
        self.assertEqual((lock["exit"], lock["only"], lock["pending_withdrawals"]), (1, "db", 1))
        self.assertEqual(json.loads((Path(out["record"]) / "record.json").read_text(encoding="utf-8"))["only"], "db")

    def test_only_files_makes_no_database_call_and_is_partial(self):
        rows_before = dict(self.stack.rows)
        code, out = self.restore("--only", "files", key=False)
        self.assertEqual((code, out["state"], out["partial"], out["only"], out["files_left_out"], out["pending_withdrawals"]),
                         (1, "partial", True, "files", 1, 0), out)
        self.assertEqual([c for c in self.stack.calls if not c.startswith("storage: ")], [], "--only files never calls the database nor the API")
        self.assertEqual(self.stack.rows, rows_before)
        self.assertEqual(self.stack.live_files(), {f"{UNO}/v1": digest(b"uno")})        # the withdrawn file left out of the staged folder
        self.assertTrue(self.stack.host(out["previous_files"]).is_dir())                 # tres's only file is kept aside, not destroyed
        self.assertIn("files may have no row", out["caveat"])
        self.assertEqual(self.lock()["only"], "files")

    def test_only_db_or_files_validate_the_same_before_anything(self):
        (self.copy / "bd.sql").write_bytes(b"-- other rows\n")
        for half in ("db", "files"):
            self.assertIn("bd.sql does not match", self.assert_refused_untouched("restore", self.copy, self.journal, "--only", half))
        (self.copy / "bd.sql").write_bytes(b"-- synthetic rows\n")
        self.journal.write_text("[{", encoding="utf-8")
        for half in ("db", "files"):
            self.assertIn("cannot be read", self.assert_refused_untouched("restore", self.copy, self.journal, "--only", half))

    # ---- static and -O ---------------------------------------------------------------------------------------------

    def test_verify_reads_only_and_refuses_the_same_things(self):
        code, out = self.main("verify", self.copy, self.journal)
        self.assertEqual((code, out["state"], out["journal_entries"]), (0, "restorable", 1), out)
        self.journal.write_text("[{", encoding="utf-8")
        self.assertEqual(self.main("verify", self.copy, self.journal)[0], 2)
        self.assertEqual(self.stack.calls, [])

    def test_the_transaction_itself_refuses_a_skipped_or_unreconciled_withdrawal(self):
        sql = tool.restore_sql(["public.sync_records"], b"-- rows\n", [], {"public.sync_records": 0}).decode("utf-8")
        self.assertTrue(sql.startswith("begin;") and sql.rstrip().endswith("commit;"))
        for wanted in ("->> 'skipped')::int > 0 then", "raise exception 'the journal has % entries the database could not replay'",
                       "are not in force after the replay", "raise exception 'rows of % after loading", "sessions left after the restore"):
            self.assertIn(wanted, sql)
        self.assertLess(sql.index("sync_after_restore"), sql.index("commit;"))           # replayed before the rows are committed
        with self.assertRaises(tool.Refused):
            tool.restore_sql(["public.sync_records"], b"", [{"kind": "evidence", "id": tool.TAG}], {})
        with self.assertRaises(tool.Refused):
            tool.restore_sql(["public.sync_records"], b"", [], {"public.x'y": 0})

    def test_only_folders_this_tool_made_are_ever_deleted(self):
        for folder in ("/", tool.FILES, tool.PARENT, tool.FILES + ".previo-xyz", "/mnt"):
            with self.assertRaises(RuntimeError):
                tool.aside("storage", folder)

    def test_no_assert_statement_guards_anything(self):
        for name in ("backup_restore.py", "recovery_check.py"):
            tree = ast.parse((REPO / "supabase" / name).read_text(encoding="utf-8"))
            self.assertEqual([n.lineno for n in ast.walk(tree) if isinstance(n, ast.Assert)], [], name)

    def test_refusals_hold_under_python_minus_O(self):
        script = (
            "import sys\n"
            "from supabase import backup_restore as tool\n"
            "def outside(*a, **k):\n"
            "    sys.stderr.write('OUTSIDE CALL\\n'); raise SystemExit(99)\n"
            "tool.run = tool.psql = tool.remove_evidence = tool.container_files = tool.tables = outside\n"
            "tool.subprocess.run = outside\n"
            "sys.stderr.write('debug=%s\\n' % __debug__)\n"
            "sys.exit(tool.main(sys.argv[1:]))\n")
        env = {**os.environ, "SUPABASE_URL": "http://127.0.0.1:55321", "SUPABASE_SERVICE_ROLE_KEY": "not-a-key",
               "SUPABASE_PROJECT_ID": "test", tool.STATE_ENV: str(self.state), "PYTHONPATH": str(REPO)}

        def spawn():
            r = subprocess.run([sys.executable, "-X", "utf8", "-O", "-c", script, "restore", str(self.copy), str(self.journal)],
                               cwd=REPO, env=env, capture_output=True, text=True, encoding="utf-8", timeout=120)
            self.assertIn("debug=False", r.stderr, "the child must really run with -O")
            self.assertNotIn("OUTSIDE CALL", r.stderr)
            return r.returncode, json.loads(r.stdout.strip().splitlines()[-1])

        inv = json.loads(json.dumps(self.inventory))
        inv["format"] = 2                                                                # was checked only by an «assert»
        self.write_inventory(inv)
        code, out = spawn()
        self.assertEqual((code, out["state"], out["touched"]), (2, "refused", False), out)
        self.assertIn("unknown inventory format", out["why"])
        self.write_inventory()
        self.journal.write_text(json.dumps([{"kind": "evidence", "id": "x" + tool.TAG}]), encoding="utf-8")   # was an «assert» too
        code, out = spawn()
        self.assertEqual((code, out["state"]), (2, "refused"), out)
        self.assertFalse(self.state.exists())


if __name__ == "__main__":
    unittest.main()
