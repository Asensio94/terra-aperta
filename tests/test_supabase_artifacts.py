"""Static checks of the second engine's artifacts (supabase/). They run without Postgres: they prove the files agree
with the first engine's contract and keep the security rules, not that Postgres accepts them. The live trial is
`supabase start && supabase db reset && supabase test db` plus `node tests/fin_de_semana.mjs supabase`."""
import json
import re
import shutil
import subprocess
import unittest
from pathlib import Path

from supabase import generate
from terra.platform.sync_contract import KINDS

ROOT = Path(__file__).resolve().parents[1]
SB = ROOT / "supabase"
SQL = "\n".join(f.read_text(encoding="utf-8") for f in sorted((SB / "migrations").glob("*.sql")))
ASSERTION = re.compile(r"^select (?:is|isnt|ok|throws_ok|throws_like|lives_ok|matches)\(", re.M)
# Operation: the only things the service role may do through PostgREST (review R2). Nothing here reads private content.
SERVICE_FUNCTIONS = {"public.sync_compact()", "public.gw_op_set_role(uuid, text, text, boolean)", "public.gw_op_counts()",
                     "public.sync_journal_since(timestamptz)", "public.sync_after_restore(jsonb)"}


def body_of(fn: str) -> str:
    """The text of one function, from its name to the end of its body."""
    return SQL.split(f"function public.{fn}(", 1)[1].split("$$;" if "language sql" in SQL.split(f"function public.{fn}(", 1)[1].split("$$", 1)[0]
                                                         else "end $$", 1)[0]


class SupabaseArtifacts(unittest.TestCase):
    def test_seed_is_current_and_carries_the_same_contract(self):
        self.assertEqual((SB / "seed.sql").read_text(encoding="utf-8"), generate.render(), "run python -m supabase.generate")
        seed = generate.render()
        for kind, spec in KINDS.items():
            for field, t in spec["fields"].items():
                self.assertIn(f"('{kind}', '{field}', '{t}')", seed)
        self.assertNotIn("auth.users", seed, "no accounts in the seed")

    def test_every_table_has_row_level_security(self):
        tables = re.findall(r"create table (?:if not exists )?([a-z_]+\.[a-z_]+)", SQL)
        self.assertGreater(len(tables), 10)
        for t in tables:
            self.assertIn(f"alter table {t} enable row level security", SQL, t)

    def test_no_write_policies_on_private_records_and_no_public_bucket(self):
        self.assertNotRegex(SQL, r"on public\.sync_records for (insert|update|delete|all)")
        self.assertRegex(SQL, r"values \('evidencia', 'evidencia', false")
        self.assertNotRegex(SQL, r"storage\.objects for \w+ to anon")
        # direct upload is closed (Storage never reads the bytes) and every deletion of evidence is journaled
        self.assertNotRegex(SQL, r"on storage\.objects for insert")
        self.assertIn("create trigger evidencia_journal_delete after delete on storage.objects", SQL)
        self.assertIn("'evidence_to_remove', v_evidence", SQL)
        self.assertNotIn("for update to", SQL.split("20261219000004")[-1] if "20261219000004" in SQL else SQL)

    def test_functions_pin_search_path_and_only_listed_roles_execute(self):
        for name in re.findall(r"create or replace function ([a-z_.]+)\(", SQL):
            body = SQL.split(f"create or replace function {name}(", 1)[1].split("$$", 1)[0]
            if "security definer" in body:
                self.assertIn("set search_path", body, name)
        # Supabase grants execute to anon, authenticated and service_role by default: revoke from all three (review C5).
        for fn in ("sync_push", "sync_changes", "sync_compact", "session_uid", "session_owner", "gw_submit", "gw_review",
                   "gw_export", "gw_aggregate", "gw_participation", "sync_apply", "sync_check", "sync_type_ok", "gw_consent",
                   "gw_set_publish", "gw_withdraw", "sync_after_restore", "sync_journal_since", "gw_op_set_role", "gw_op_counts"):
            self.assertRegex(SQL, rf"revoke all on function [^;]*public\.{fn}\([^;]*from public, anon, authenticated, service_role;", fn)
        grants = " ".join(re.findall(r"grant execute on function [^;]*to authenticated;", SQL))
        self.assertNotIn("sync_compact", grants, "compaction is an operation, never the client's")
        self.assertRegex(SQL, r"grant execute on function public\.sync_compact\(\) to service_role;")
        self.assertIn("session_owner()", grants, "policies run as the caller and need the session check")

    def test_identity_from_the_verified_session_only(self):
        self.assertIn("auth.sessions", SQL)
        for fn in ("sync_push", "sync_changes", "gw_submit", "gw_withdraw", "gw_review", "gw_aggregate", "gw_consent", "gw_set_publish"):
            body = SQL.split(f"function public.{fn}(", 1)[1].split("end $$", 1)[0]
            self.assertIn("session_uid()", body, fn)
        # Every policy of a private table asks for a live session, not for a token that may outlive it (review C5).
        policies = re.findall(r"create policy \w+ on (\S+) for \w+ to authenticated\s+(?:using|with check) \((.*?)\);\n", SQL, re.S)
        self.assertGreaterEqual(len(policies), 8)           # one less since direct upload of evidence is closed (no insert policy)
        for table, cond in policies:
            self.assertNotIn("auth.uid()", cond, table)
            self.assertIn("session_owner()", cond, table)

    def test_gateway_parameters_cannot_shadow_columns(self):
        """Review I10: a parameter named like a column (campaign) is ambiguous in plpgsql."""
        for sig in re.findall(r"create or replace function public\.gw_\w+\(([^)]*)\)", SQL):
            for param in filter(None, (x.strip() for x in sig.split(","))):
                self.assertTrue(param.startswith("p_"), param)

    def test_science_counts_only_what_may_be_published(self):
        """Review C6: accepted, consent current, publication authorised; no totals beside suppressed cells."""
        body = SQL.split("function public.gw_aggregate(", 1)[1].split("end $$", 1)[0]
        self.assertIn("gw_countable", body)
        view = SQL.split("create or replace view public.gw_countable", 1)[1].split(";", 1)[0]
        for clause in ("state = 'accepted'", "s.publish", "withdrawn is null"):
            self.assertIn(clause, view)
        self.assertNotIn("total", body)

    def test_contract_types_are_closed_in_sql_too(self):
        """Review I7: every type the contract uses is understood by sync_type_ok, and the vocabularies are seeded."""
        from terra.platform.sync_contract import VOCAB
        fn = SQL.split("function public.sync_type_ok(", 1)[1].split("end $$", 1)[0]
        used = {t.rstrip("?").split(":")[-1] if t.startswith(("list:", "map:")) else t.rstrip("?")
                for spec in KINDS.values() for t in spec["fields"].values()}
        for t in used:
            self.assertTrue(t in VOCAB or f"t = '{t}'" in fn or t.startswith("enum:"), t)
        seed = generate.render()
        for t, values in VOCAB.items():
            for v in values:
                self.assertIn(f"insert into public.sync_vocab(type, value) values ('{t}', '{v}') on conflict (type, value) do nothing;", seed)   # review 5, N1: insert or keep

    # ---- second independent review (R2) ----

    def test_generated_files_are_current_and_every_shared_case_is_asked_in_sql(self):
        """The pgTAP file of the shared cases is generated: one assertion per case of contrato-casos.json, with the
        expected answer of that case, and the data byte for byte as JSON."""
        text = (SB / "tests" / "contract_cases.test.sql").read_text(encoding="utf-8")
        self.assertEqual(text, generate.render_cases(), "run python -m supabase.generate")
        self.assertEqual((SB / "seed.sql").read_text(encoding="utf-8"), generate.render(), "run python -m supabase.generate")
        cases = json.loads(generate.CASES.read_text(encoding="utf-8"))["cases"]
        self.assertGreaterEqual(len(cases), 85)
        rows = re.findall(r"^select is\(cardinality\(public\.sync_check\('([^']*)', \$caso\$(.*)\$caso\$::jsonb\)\) = 0, (true|false), '(.*)'\);$", text, re.M)
        self.assertEqual(len(rows), len(cases))
        self.assertEqual(len(ASSERTION.findall(text)), len(cases))
        self.assertIn(f"select plan({len(cases)});", text)
        for (kind, data, ok, _), c in zip(rows, cases):
            self.assertEqual(kind, c["kind"], c["name"])
            self.assertEqual(json.loads(data), c["data"], c["name"])           # a trailing "\n", emoji, a non-object: intact
            self.assertEqual(ok == "true", c["ok"], c["name"])
            self.assertTrue(data.isascii(), c["name"])
        self.assertTrue(any(isinstance(c["data"], dict) and any(isinstance(v, str) and v.endswith("\n") for v in c["data"].values()) for c in cases))
        self.assertTrue(any(not isinstance(c["data"], dict) for c in cases))
        self.assertNotIn("'title'", generate.render(), "a plan has no free-text title")

    def test_pgtap_plans_match_their_assertions(self):
        for f in sorted((SB / "tests").glob("*.test.sql")):
            text = f.read_text(encoding="utf-8")
            self.assertEqual(int(re.search(r"select plan\((\d+)\);", text).group(1)), len(ASSERTION.findall(text)), f.name)

    def test_contract_types_mirror_the_hardened_contract(self):
        """No free-text type; whole-string ASCII patterns; a real date inside a catalogue version; an integer test that
        cannot raise on any JSON number."""
        fn, rd = body_of("sync_type_ok"), body_of("real_date")
        self.assertNotIn("'str'", fn)
        for text in (fn, rd, body_of("sync_check"), body_of("sync_apply")):
            self.assertNotIn(r"\d", text, "\\d may match the digits of other scripts: [0-9] only")
        self.assertIn("'^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$'", rd)
        self.assertIn("make_date(", rd)
        self.assertIn(r"'^[0-9]{1,3}\.[0-9]{1,3}(\.[0-9]{1,3})?$'", fn)
        self.assertIn("'^[A-Za-z0-9_-]{1,64}$'", fn)
        catalog = fn.split("if t = 'catalog' then", 1)[1].split("end if;", 1)[0]
        self.assertIn(r"'^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}\.[0-9]{1,3}$'", catalog)
        self.assertIn("public.real_date(left(s, 10))", catalog)
        for pattern in re.findall(r"!?~ '([^']*)'", fn + rd + body_of("sync_apply")):
            self.assertTrue(pattern.startswith("^") and pattern.endswith("$"), pattern)
        integer = fn.split("if t = 'int' then", 1)[1].split("if t = 'bool'", 1)[0]
        self.assertIn("jsonb_typeof(v) <> 'number'", integer)
        self.assertIn("num = trunc(num)", integer)
        self.assertIn("exception when others then return false", integer)
        self.assertNotRegex(integer, r"~ '\^")                                  # no text pattern deciding what a number is
        # Every string type asks for a JSON string first (s is null for anything else).
        self.assertIn("if jsonb_typeof(v) = 'string' then s := v #>> '{}'; end if;", fn)
        for t in ("place", "date", "ref", "version"):
            self.assertRegex(fn, rf"if t = '{t}' then return s is not null and")
        self.assertIn("'record too large'::text", body_of("sync_check"))        # text[] || 'literal' would be read as an array

    def test_one_malformed_operation_never_aborts_the_batch(self):
        push, apply = body_of("sync_push"), body_of("sync_apply")
        # the session is checked before the loop; each operation has its own block; PGRST errors are not swallowed
        self.assertLess(push.index("public.session_uid()"), push.index(" loop"))
        loop = push.split(" loop", 1)[1].split("end loop;", 1)[0]
        self.assertRegex(loop, r"begin\s+res := public\.sync_apply\(uid, op\);\s+exception")
        self.assertIn("when sqlstate 'PGRST' then raise;", loop)
        self.assertIn("when others then", loop)
        self.assertIn("'malformed op'", loop)
        self.assertNotIn("::int", push)                                         # no cast left in the loop
        # types are checked before any cast, and no comparison can be NULL
        check = apply.split("v_oid := p_op ->> 'op_id'", 1)[0]
        for field in ("op_id", "id", "kind", "base_rev"):
            self.assertIn(f"coalesce(jsonb_typeof(p_op -> '{field}'), '') <> ", check, field)
        self.assertIn("(p_op ->> 'base_rev') !~ '^-?[0-9]{1,9}$'", check)
        self.assertNotIn("::", check.replace("'::jsonb", ""), "no cast before the checks")
        self.assertEqual(apply.count("::integer"), 1)
        self.assertNotIn("security definer", SQL.split("function public.sync_apply(", 1)[1].split("$$", 1)[0])
        self.assertNotIn("sync_apply", " ".join(re.findall(r"grant execute on function [^;]*;", SQL)), "the account is a parameter: never callable")

    def test_epoch_journal_and_restore(self):
        self.assertIn("create table public.sync_meta (key text primary key, value text not null);", SQL)
        self.assertRegex(SQL, r"insert into public\.sync_meta \(key, value\) values \('epoch',")
        changes = body_of("sync_changes")
        self.assertIn("where m.key = 'epoch'", changes)
        self.assertIn("'epoch', ep", changes)
        self.assertIn("m.value::bigint", changes)                               # the floor is read from the text column
        self.assertIn("top::text", body_of("sync_compact"))
        # the journal: append-only, written by the four withdrawals and by the deletion of an evidence
        self.assertIn("check (kind in ('record', 'consent', 'publish', 'submission', 'evidence'))", SQL)
        self.assertRegex(SQL, r"create trigger \w+ before update or delete on public\.withdrawals")
        for fn, kind in (("sync_apply", "record"), ("gw_consent", "consent"), ("gw_set_publish", "publish"), ("gw_withdraw", "submission")):
            self.assertRegex(body_of(fn), rf"insert into withdrawals \([^)]*\) values \('{kind}',", fn)
        self.assertLess(body_of("sync_apply").index("elsif v_del then"), body_of("sync_apply").index("values ('record',"))
        self.assertRegex(body_of("gw_set_publish"), r"if not p_publish then insert into withdrawals")
        # restore: replay (only ever narrowing), end every session, new epoch; export for the operator
        restore = body_of("sync_after_restore")
        self.assertRegex(restore, r"delete from auth\.sessions s where s\.id is not null;")
        self.assertRegex(restore, r"insert into sync_meta \(key, value\) values \('epoch', v_epoch\)")
        self.assertLess(restore.index("end loop;"), restore.index("delete from auth.sessions"))
        for narrowing in ("set deleted = true, data = null", "set withdrawn = v_at", "set publish = false", "set state = 'withdrawn'"):
            self.assertIn(narrowing, restore)
        for widening in ("deleted = false", "withdrawn = null", "publish = true", "granted ="):
            self.assertNotIn(widening, restore)
        self.assertEqual(len(re.findall(r"^\s*update \w+", restore, re.M)), 4)
        self.assertIn("from withdrawals w where w.at >", body_of("sync_journal_since"))
        self.assertIn("A platform restore brings back this", SQL)               # said honestly where the table is created

    def test_service_role_has_no_table_and_only_operation_functions(self):
        """service_role bypasses row-level security: its grants are the only barrier through PostgREST."""
        revokes = re.findall(r"^revoke [^;]*;", SQL, re.M)
        self.assertGreaterEqual(len(revokes), 9)
        for r in revokes:
            self.assertRegex(r, r"from [^;]*\bservice_role\b", r)
        private = ["sync_records", "sync_ops", "sync_changes", "sync_meta", "devices", "withdrawals", "gw_campaigns", "gw_roles",
                   "gw_consents", "gw_submissions", "gw_reviews", "gw_countable"]
        tables = " ".join(r for r in revokes if not r.startswith("revoke all on function"))
        for t in private:
            self.assertIn(f"public.{t}", tables, t)
        self.assertIn("revoke all on all sequences in schema public from public, anon, authenticated, service_role;", SQL)
        functions = " ".join(r for r in revokes if r.startswith("revoke all on function"))
        for name, args in re.findall(r"create or replace function ((?:public|atlas)\.\w+)\(([^)]*)\)", SQL):
            self.assertIn(name + "(", functions, name)
        # what it gets back: single operation functions, never a table, a view or a sequence
        to_service = [g for g in re.findall(r"^grant [^;]*;", SQL, re.M) if "service_role" in g]
        granted = set()
        for g in to_service:
            m = re.fullmatch(r"grant execute on function (.*) to service_role;", g, re.S)
            self.assertIsNotNone(m, g)
            granted |= {re.sub(r"\s+", " ", x).strip() for x in re.findall(r"public\.\w+\([^)]*\)", m.group(1))}
        self.assertEqual(granted, SERVICE_FUNCTIONS)
        for fn in ("sync_journal_since", "sync_after_restore", "gw_op_set_role", "gw_op_counts", "sync_compact"):
            self.assertNotIn("session_uid()", body_of(fn), fn)                  # operation, not a user session
            for g in re.findall(r"grant execute on function [^;]*to (?:anon|authenticated)[^;]*;", SQL):
                self.assertNotIn(f"public.{fn}(", g, fn)
        self.assertIn("service_role bypasses row-level security", SQL)
        self.assertIn("it does not limit a superuser or owner connection", SQL)

    def test_gateway_consent_mirrors_the_lab(self):
        submit, consent = body_of("gw_submit"), body_of("gw_consent")
        # the resend is recognised first: before the campaign is read and before any consent is read or changed
        dup = submit.index("from gw_submissions x where x.submission_id = v_sid")
        self.assertLess(dup, submit.index("from gw_consents"))
        self.assertLess(dup, submit.index("from gw_campaigns"))
        self.assertLess(submit.index("'duplicate', true"), submit.index("from gw_consents"))
        self.assertLess(submit.index("'duplicate', true"), submit.index("into gw_consents"))
        self.assertIn("prev.user_id <> uid or prev.campaign <> v_cid or prev.payload <> v_payload", submit)
        # consent:true only gives a first consent; a withdrawn one is 403, never re-granted here
        self.assertNotIn("gw_consent(", submit)
        self.assertNotIn("withdrawn = null", submit)
        self.assertRegex(submit, r"if v_has_consent and v_consent\.withdrawn is not null then\s+perform public\.http_error\(403,")
        self.assertRegex(submit, r"if not v_has_consent then\s+[^;]*insert into gw_consents")
        self.assertNotIn("::boolean", submit)
        self.assertIn("coalesce((p_s -> 'publish') = 'true'::jsonb, false)", submit)
        # reactivation is express: 409 without p_reactivate
        self.assertIn("public.gw_consent(p_campaign text, p_grant boolean, p_reactivate boolean default false)", SQL)
        self.assertRegex(consent, r"if p_reactivate is not true then perform public\.http_error\(409,")
        self.assertEqual(consent.count("withdrawn = null"), 1)
        self.assertLess(consent.index("http_error(409"), consent.index("withdrawn = null"))
        self.assertNotIn("on conflict on constraint gw_consents_pkey do update", SQL)
        # the author alone changes the publication authorisation
        publish = body_of("gw_set_publish")
        self.assertIn("where x.submission_id = p_sid and x.user_id = uid", publish)
        grants = " ".join(re.findall(r"grant execute on function [^;]*to authenticated;", SQL))
        for fn in ("public.gw_set_publish(text, boolean)", "public.gw_consent(text, boolean, boolean)"):
            self.assertIn(fn, grants)
        self.assertNotIn("public.gw_consent(text, boolean)", SQL)

    def test_rls_test_file_covers_the_review(self):
        """Static: the pgTAP file asks what the review asked for (it is run only against a live stack)."""
        t = (SB / "tests" / "atlas_and_rls.test.sql").read_text(encoding="utf-8")
        self.assertNotRegex(t, r'"title":"[^"]*"[,}](?!\'\)\)\) #>> \'\{results,0,status\}\'\), \'rejected\')', "title only as a refused field")
        for wanted in ("malformed operations are rejected one by one; the rest is applied", "'base_rev', 1.5", "'base_rev', 1e30",
                       "resend after the withdrawal: still the same delivery", "after the withdrawal and the resend nothing is counted",
                       "accepted + consent current + publish false is not counted", "express reactivation",
                       "live session: own evidence is readable", "revoked session: no evidence listed",
                       "service_role cannot read private records", "service_role cannot read submissions",
                       "changes carry the epoch of the database", "restore: a new epoch", "restore: every session ends"):
            self.assertIn(wanted, t, wanted)
        self.assertLess(t.index("live session: own evidence is readable"), t.index("delete from auth.sessions where id ="))

    def test_browser_adapter_of_the_second_engine(self):
        js = (ROOT / "lab" / "static" / "laboratorio.js").read_text(encoding="utf-8")
        for rpc in ("gw_consent", "gw_submit", "gw_withdraw", "gw_set_publish", "gw_queue", "gw_review", "gw_aggregate", "gw_participation", "gw_export"):
            self.assertIn(f"rpc('{rpc}', {{p_", js, rpc)
            self.assertIn(f"function public.{rpc}(", SQL, rpc)
        # the parameter names the browser sends are the ones the functions declare
        for name, args in re.findall(r"rpc\('(gw_\w+)', \{([^}]*)\}\)", js):
            declared = re.search(rf"function public\.{name}\(([^)]*)\)", SQL).group(1)
            for sent in re.findall(r"(p_\w+):", args):
                self.assertRegex(declared, rf"\b{sent}\b", f"{name}.{sent}")
        self.assertIn("engine === 'supabase'", js)
        self.assertNotIn("SERVICE_ROLE", js)
        node = shutil.which("node")
        if not node:
            self.skipTest("node not installed")
        out = subprocess.run([node, str(ROOT / "tests" / "laboratorio_supabase.test.js")], capture_output=True, text=True, encoding="utf-8")
        self.assertEqual(out.returncode, 0, out.stdout + out.stderr)

    # ---- review by reading against the documentation (informe/SUPABASE-REVISION-POR-LECTURA.md) ----

    def test_seed_is_sql_and_fits_the_cli(self):
        """Two things that would have stopped the very first `supabase db reset`: a Python None where SQL wants null
        (a geometry whose source declares no uncertainty), and a statement longer than the buffer the CLI reads SQL
        with (256 KiB a statement). The CLI also sends the seed as one prepared batch: data statements only."""
        seed = generate.render()
        places = [line for line in seed.splitlines() if line.startswith("insert into atlas.places")]
        self.assertEqual(len(places), len(generate.PLACES))
        for line in places:
            self.assertRegex(line[-40:], r", (null|[0-9]+)\);$", line[:60])
        self.assertNotRegex(seed, r"\b(None|True|False|NaN|Infinity)\)")
        self.assertEqual(generate.uncertainty({"properties": {"uncertainty_m": None}}), "null")
        self.assertEqual(generate.uncertainty({"properties": {}}), "null")
        self.assertEqual(generate.uncertainty({"properties": {"uncertainty_m": 30}}), "30")
        for bad in ("30", True, -1, 1.5):
            with self.assertRaises(ValueError, msg=repr(bad)):
                generate.uncertainty({"properties": {"uncertainty_m": bad}})
        self.assertEqual(generate.STATEMENT_LIMIT, 256 * 1024)
        statements = [line for line in seed.splitlines() if line and not line.startswith("--")]
        self.assertGreater(len(statements), 50)
        for line in statements:
            self.assertLess(len(line.encode("utf-8")), generate.STATEMENT_LIMIT, line[:60])
            self.assertTrue(line.startswith("insert into ") and line.endswith(";"), line[:60])   # one statement a line, data only
        self.assertGreater(max(len(line.encode("utf-8")) for line in statements), 200 * 1024, "the big geometry is still there")
        geojson = re.search(r"ST_GeomFromGeoJSON\('(\{[^']*\})'\)", places[-1]).group(1)
        self.assertNotIn(", ", geojson)                                         # compact: the margin under the limit
        self.assertEqual(json.loads(geojson)["type"], "MultiPolygon")

    def test_an_account_can_be_deleted(self):
        """Auth deletes an account with a delete on auth.users. Every table that hangs from it goes with it, and so
        does what hangs from those: a review left pointing at a deleted submission would refuse the deletion."""
        to_users = re.findall(r"references auth\.users\(id\)([^,\n]*)", SQL)
        self.assertGreaterEqual(len(to_users), 6)
        for rest in to_users:
            self.assertIn("on delete cascade", rest)
        self.assertIn("references public.gw_submissions(submission_id) on delete cascade", SQL)
        for table, rest in re.findall(r"references public\.(gw_submissions|sync_records|sync_ops|devices|gw_consents|gw_roles)\([^)]*\)([^,\n]*)", SQL):
            self.assertIn("on delete cascade", rest, table)

    def test_gateway_review_and_aggregate_answer_as_the_lab(self):
        """The same refusals as lab/gateway.py, said by the function and in the lab's order once the reviewer is known;
        not left to a check constraint (400 by accident) or to a primary key (409 by accident)."""
        lab = (ROOT / "lab" / "gateway.py").read_text(encoding="utf-8")
        review = body_of("gw_review")
        order = ["http_error(400, 'not reviewable')", "http_error(403, 'not a reviewer here')",
                 "http_error(400, 'verdict must be accept or reject')", "http_error(403, 'no review of own submission')",
                 "http_error(409, 'already reviewed by you')", "http_error(403, 'a discrepancy is resolved by the coordinator')",
                 "insert into gw_reviews"]
        at = [review.index(x) for x in order]
        self.assertEqual(at, sorted(at))
        for said in ("not reviewable", "verdict must be accept or reject", "no review of own submission", "already reviewed by you",
                     "a discrepancy is resolved by the coordinator", "unknown campaign"):
            self.assertIn(f'("{said}")', lab, said)
        self.assertIn("p_verdict is null or p_verdict not in ('accept', 'reject')", review)
        self.assertIn("from gw_reviews r where r.submission_id = p_sid and r.reviewer = uid", review)
        aggregate = body_of("gw_aggregate")
        self.assertIn("if not exists (select 1 from gw_campaigns c where c.id = p_campaign) then perform public.http_error(400, 'unknown campaign'); end if;", aggregate)
        self.assertLess(aggregate.index("public.session_uid()"), aggregate.index("'unknown campaign'"))
        self.assertLess(aggregate.index("'unknown campaign'"), aggregate.index("return jsonb_build_object"))

    def test_rls_test_file_asks_what_reading_could_not_settle(self):
        """Static: the experiments the review by reading left for the first real run are written in the pgTAP file."""
        t = (SB / "tests" / "atlas_and_rls.test.sql").read_text(encoding="utf-8")
        for wanted in ("premise: the owner of session_owner() may read auth.sessions",
                       "premise: the owner of sync_after_restore() may delete from auth.sessions",
                       "premise: row-level security on auth.sessions does not hide its rows from that owner",
                       "premise: a helper of the temporary schema can be called after the role change",
                       "premise: jsonb keeps a trailing fractional zero", "premise: jsonb does not keep an exponent",
                       "premise: jsonb text has the separators of json.dumps", "premise: a letter outside ASCII counts its UTF-8 bytes",
                       "a record of exactly 4096 bytes is not too large", "a record of 4097 bytes is too large",
                       "'base_rev', '1.0'::jsonb", "'base_rev', 1234567890", "'base_rev', true", "'base_rev', '0e0'::jsonb",
                       "'rejected,rejected,rejected,applied'",
                       "service_role holds no privilege on any table or view of public and atlas",
                       "service_role holds no privilege on any sequence of public and atlas",
                       "service_role may call the five operation functions and nothing else of public",
                       "anon may call no function of public", "the client may call its fourteen functions and nothing else of public",
                       "a second review by the same reviewer is a conflict", "a verdict that is neither accept nor reject is refused",
                       "the aggregate of an unknown campaign is refused, not answered empty",
                       "an account whose submission was reviewed can be deleted", "the reviews of its submissions go with them"):
            self.assertIn(wanted, t, wanted)
        # The premises are asked before anything depends on them, and the helper one right after the first role change.
        self.assertLess(t.index("premise: the owner of session_owner()"), t.index("insert into auth.users"))
        self.assertRegex(t, r"set local role anon;\nselect lives_ok\(\$\$select pg_temp\.plan\(\)\$\$")
        # The functions the catalogue must show for each role are the ones the migrations grant.
        listed = re.search(r"array\[([^\]]*)\],\s*'service_role may call", t).group(1)
        self.assertEqual({x.strip().strip("'") for x in listed.split(",")}, {f.split("(")[0].removeprefix("public.") for f in SERVICE_FUNCTIONS})
        listed = re.search(r"array\[([^\]]*)\],\s*'the client may call", t).group(1)
        granted = set()
        for g in re.findall(r"grant execute on function ([^;]*) to authenticated;", SQL):
            granted |= set(re.findall(r"public\.(\w+)\(", g))
        self.assertEqual({x.strip().strip("'") for x in listed.split(",")}, granted)
        self.assertEqual(len(granted), 14)
        self.assertNotRegex(SQL, r"grant execute on function [^;]* to (?:anon|public)\b")
        # A refusal is recognised by its reason, not only by its status: «%"403"%» alone would also match another 403.
        patterns = re.findall(r"^select throws_like\(.*\$\$, '([^']*)', '", t, re.M)
        self.assertGreaterEqual(len(patterns), 10)
        for pattern in patterns:
            self.assertRegex(pattern, r'^%"[0-9]{3}"%[a-z][^%]+%$', pattern)
            said = pattern.split("%")[2]
            self.assertIn(said, SQL, pattern)                                   # the reason is one the migrations give
        self.assertEqual(len(patterns), len(re.findall(r"^select throws_like\(", t, re.M)))

    def test_local_run_script(self):
        """supabase/run_local.ps1 is what will run the engine for the first time. Static: it cannot be run here."""
        raw = (SB / "run_local.ps1").read_bytes()
        self.assertTrue(raw.startswith(b"\xef\xbb\xbf") or raw.isascii(), "Windows PowerShell 5.1 reads a script without byte-order mark as ANSI")
        ps = raw.decode("utf-8-sig")
        code = "\n".join(line.split(" #", 1)[0] for line in ps.split("#>", 1)[1].splitlines() if not line.lstrip().startswith("#"))
        self.assertNotIn("&&", code, "not Windows PowerShell 5.1")
        self.assertNotIn("||", code, "not Windows PowerShell 5.1")
        self.assertNotRegex(code, r"\?\?|\?\.")
        steps = ["'start')", "'db', 'reset')", "'test', 'db')", "'status', '-o', 'env'", "'tests/fin_de_semana.mjs', 'supabase')", "'stop')"]
        at = [code.index(x) for x in steps]
        self.assertEqual(at, sorted(at), "start, db reset, test db, status, runner, stop")
        self.assertIn("$Npx = 'npx.cmd'", code)
        self.assertNotRegex(code, r"(?i)npm(\.cmd)? +(i|install)\b|winget|choco |scoop |Start-Process|docker(\.exe)? +(run|pull|start)|wsl ")
        self.assertIn("$env:SUPABASE_SCANNER_BUFFER_SIZE = '5mb'", code)
        self.assertLess(code.index("$env:SUPABASE_SCANNER_BUFFER_SIZE"), code.index("'start')"))
        # the stack is stopped in a finally block, whatever happened
        body = code.split("\ntry {", 1)[1]
        self.assertIn("} finally {", body)
        self.assertLess(body.index("} finally {"), body.index("'stop')"))
        self.assertLess(body.index("'start')"), body.index("} finally {"))
        # output by step under informe/supabase-ejecucion
        self.assertIn("'informe') 'supabase-ejecucion'", code)
        for name in ("'01-start'", "'02-db-reset'", "'03-test-db'", "'04-status'", "'05-fin-de-semana'", "'06-stop'"):
            self.assertIn(name, code)
        # the keys: read into memory, given to the runner through the process environment, filtered from every log
        for name in ("api.url=SUPABASE_URL", "auth.anon_key=SUPABASE_ANON_KEY", "auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY"):
            self.assertIn(name, code)
        reader = code.split("function Read-StackEnvironment", 1)[1].split("\n}\n", 1)[0]
        self.assertNotRegex(reader, r"Write-Log|Write-Host|Add-Content|Out-File|Set-Content|Tee-Object")
        self.assertIn("Protect-Line ([string]$_)", code.split("function Invoke-Step", 1)[1].split("\n}\n", 1)[0])
        self.assertNotRegex(code, r"Tee-Object|Out-File|Set-Content|Start-Transcript| > ")
        self.assertRegex(code, r"finally \{\s*(?:#[^\n]*\s*)*foreach \(\$name in \$KeyNames\) \{ \[Environment\]::SetEnvironmentVariable\(\$name, \$savedEnv\[\$name\], 'Process'\) \}")
        # «pendiente» is not a pass: the runner's own result file decides
        self.assertIn("resultado-fin-de-semana-supabase.json", code)
        self.assertIn("if ($result.estado -ne 'ejecutada') { $weekend = 1 }", code)
        self.assertIn("exit $exitCode", code)

    def test_local_config_lets_the_runner_through(self):
        """The runner signs six accounts up, each with its confirmation mail, and signs in some twenty times. The
        limits of Auth are raised for the local stack only; confirmation by mail stays on."""
        import tomllib
        config = tomllib.loads((SB / "config.toml").read_text(encoding="utf-8"))
        limits = config["auth"]["rate_limit"]
        self.assertGreaterEqual(limits["email_sent"], 60)
        self.assertGreaterEqual(limits["sign_in_sign_ups"], 300)
        self.assertGreaterEqual(limits["token_verifications"], 60)
        self.assertIs(config["auth"]["email"]["enable_confirmations"], True)
        self.assertEqual(config["db"]["major_version"], 15)
        self.assertEqual(config["db"]["seed"]["sql_paths"], ["./seed.sql"])
        runner = (ROOT / "tests" / "fin_de_semana.mjs").read_text(encoding="utf-8")
        self.assertEqual(len(re.search(r"for \(const who of \[([^\]]*)\]\)", runner).group(1).split(",")), 6)

    def test_the_journal_export_says_how_not_to_lose_a_row(self):
        """«at» is the start of the transaction: an incremental export from the last «at» kept can miss a withdrawal
        committed late. The function says so where the operator will read it, and asks for everything by default."""
        head = SQL.split("create or replace function public.sync_journal_since(", 1)[0][-900:]
        self.assertIn("the moment the writing transaction STARTED", head)
        self.assertIn("must therefore overlap the previous one", head)
        self.assertIn("public.sync_journal_since(p_since timestamptz default '-infinity')", SQL)
        restore = body_of("sync_after_restore")
        self.assertIn("where not exists (select 1 from withdrawals w where w.kind = v_kind and w.id = v_id", restore)

    def test_no_secret_in_the_repository(self):
        """What this scan can and cannot see: it reads every text file the candidate tracks or would add (not lab/data,
        which is regenerated and ignored, nor binaries) and looks for JWT-shaped strings, Supabase key prefixes,
        private keys and assignments to service keys. It cannot prove that a secret encoded otherwise is absent."""
        skip = {"lab/data", "node_modules", ".git", "informe/capturas", "__pycache__"}
        patterns = [(r"eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}", "JWT"),
                    (r"\bsb_secret_[A-Za-z0-9_-]{16,}", "Supabase secret key"),
                    (r"\bsb_publishable_[A-Za-z0-9_-]{16,}", "Supabase publishable key"),
                    (r"-----BEGIN [A-Z ]*PRIVATE KEY-----", "private key"),
                    (r"(?i)service_role[_ ]?key\s*[:=]\s*['\"][A-Za-z0-9._-]{20,}['\"]", "service key assignment"),
                    (r"(?im)^\s*SUPABASE_SERVICE_ROLE_KEY\s*=\s*[A-Za-z0-9._-]{20,}", "service key in env syntax")]
        seen = 0
        for f in ROOT.rglob("*"):
            rel = f.relative_to(ROOT).as_posix()
            if not f.is_file() or any(rel.startswith(x) or f"/{x}/" in f"/{rel}" for x in skip):
                continue
            if f.suffix not in (".sql", ".toml", ".js", ".mjs", ".py", ".json", ".md", ".html", ".env", ".txt", ".yml", ".yaml"):
                continue
            text = f.read_text(encoding="utf-8", errors="replace")
            seen += 1
            for rx, what in patterns:
                # The publishable key is public by design and lives in ONE place: the service configuration and its
                # generated copies. Anywhere else it is still reported, so it cannot spread through the tree.
                if what == "Supabase publishable key" and rel in ("terra/platform/servicio.json", "docs/plataforma/servicio.json",
                                                                 "lab/build/plataforma/servicio.json"):
                    continue
                m = re.search(rx, text)
                self.assertIsNone(m, f"{what} in {rel} at offset {m.start() if m else 0}")
        self.assertGreater(seen, 50)

if __name__ == "__main__":
    unittest.main()
