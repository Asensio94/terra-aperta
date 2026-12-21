"""Independent review 5 (revision-fable-5/DICTAMEN.md), Python side. N1: the hosted project received its sync
allow-list (sync_contract_fields, sync_vocab) from the seed of 2026-12-20, and a seed is loaded once. Whatever the
contract gained after that must reach it through migrations. This test rebuilds the hosted allow-list as it stands
(the rows of that seed, kept literally in tests/fixtures; not under supabase/tests, which `supabase test db` runs) plus every migration's changes to those tables,
and requires it to equal the contract the client sends today. Any future change of the contract without its
migration fails here."""
import re
import unittest
from pathlib import Path

from supabase import generate
from terra.platform.sync_contract import KINDS, VOCAB

ROOT = Path(__file__).resolve().parent.parent
SB = ROOT / "supabase"
APPLIED_SEED = ROOT / "tests" / "fixtures" / "contrato-aplicado-2026-12-20.sql"
ROW = re.compile(r"\(\s*'([^']*)'\s*,\s*'([^']*)'(?:\s*,\s*'([^']*)')?\s*\)")


def statements(sql: str):
    for st in re.split(r";\s*(?:\n|$)", re.sub(r"--[^\n]*", "", sql)):
        st = " ".join(st.split())
        if st:
            yield st


def apply(sql: str, fields: dict, vocab: set) -> None:
    """The effect on the allow-list of inserts (plain, do nothing or do update) and deletes, as Postgres would do it."""
    for st in statements(sql):
        low = st.lower()
        if low.startswith("insert into public.sync_contract_fields"):
            update = "do update" in low
            for kind, field, t in ROW.findall(st.split(" values ", 1)[1]):
                if (kind, field) in fields and not update:
                    if "on conflict" not in low:
                        raise AssertionError(f"duplicate key: {kind}.{field}")
                    continue
                fields[(kind, field)] = t
        elif low.startswith("insert into public.sync_vocab"):
            for t, v, _ in ROW.findall(st.split(" values ", 1)[1]):
                if (t, v) in vocab and "on conflict" not in low:
                    raise AssertionError(f"duplicate key: {t}={v}")
                vocab.add((t, v))
        elif low.startswith("delete from public.sync_contract_fields"):
            for kind, field in re.findall(r"kind = '([^']*)' and field = '([^']*)'", st):
                fields.pop((kind, field), None)
        elif low.startswith("delete from public.sync_vocab"):
            for t, v in re.findall(r"type = '([^']*)' and value = '([^']*)'", st):
                vocab.discard((t, v))


def expected():
    return ({(k, f): t for k, spec in KINDS.items() for f, t in spec["fields"].items()},
            {(t, v) for t, values in VOCAB.items() for v in values})


class HostedContract(unittest.TestCase):
    def test_hosted_allow_list_reaches_todays_contract_through_migrations(self):
        fields, vocab = {}, set()
        apply(APPLIED_SEED.read_text(encoding="utf-8"), fields, vocab)
        for m in sorted((SB / "migrations").glob("*.sql")):
            if m.name > "20261220":                       # applied on 2026-12-20 before the seed: they add no rows
                apply(m.read_text(encoding="utf-8"), fields, vocab)
        want_fields, want_vocab = expected()
        self.assertEqual(sorted(set(want_fields.items()) - set(fields.items())), [], "missing or different in the hosted project")
        self.assertEqual(sorted(set(fields.items()) - set(want_fields.items())), [], "left over in the hosted project")
        self.assertEqual(sorted(want_vocab - vocab), [], "vocabulary missing in the hosted project")

    def test_fresh_stack_migrations_then_seed_do_not_collide(self):
        """A new stack applies every migration and then the seed: the seed must not fail on rows a migration added."""
        fields, vocab = {}, set()
        for m in sorted((SB / "migrations").glob("*.sql")):
            apply(m.read_text(encoding="utf-8"), fields, vocab)
        apply(generate.render(lab=False), fields, vocab)
        want_fields, want_vocab = expected()
        self.assertEqual(fields, want_fields)
        self.assertEqual(vocab, want_vocab)


if __name__ == "__main__":
    unittest.main()
