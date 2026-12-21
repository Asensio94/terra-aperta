"""Two real transactions deliver the same submission at once: python -m supabase.concurrency_check <db-container>

Needs a running local stack (supabase start) with the seed loaded; pgTAP runs in one session and cannot show this.
Session A delivers and keeps its transaction open for a few seconds; session B delivers the same id meanwhile.
Expected: one row, A «duplicate: false», B «duplicate: true» with the same receipt; and, with other content, B gets
the 409 of the contract. Without serialising by submission_id, B fails with a unique violation instead.
Synthetic account only; the rows it adds are removed at the end. Exit code 0 only if every check passes.
"""
from __future__ import annotations

import json
import subprocess
import sys
import threading
import time

USER, SESSION = "00000000-0000-4000-8000-0000000000c1", "10000000-0000-4000-8000-0000000000c1"
EFFORT = {"plan": None, "place": "es-pas", "date": "2027-04-10", "protocol": "birds-timed", "protocol_version": "1.0", "minutes": 10,
          "stops_done": 2, "stops_omitted": 1, "outcomes": {"detected": 1}, "complete": True, "conditions": "good"}


def submission(sid: str, zone: str = "zona-a") -> str:
    return json.dumps({"submission_id": sid, "campaign": "lab-aves-2027", "consent": True, "publish": True, "protocol": "birds-timed",
                       "protocol_version": "1.0", "zone": zone, "outcome": "detected", "effort": EFFORT})


def psql(container: str, sql: str) -> tuple[int, str]:
    r = subprocess.run(["docker", "exec", "-i", container, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-At", "-f", "-"],
                       input=sql.encode("utf-8"), capture_output=True)
    return r.returncode, (r.stdout + r.stderr).decode("utf-8", "replace").strip()


def as_user(body: str) -> str:
    claims = json.dumps({"sub": USER, "session_id": SESSION, "role": "authenticated"})
    return (f"begin; select set_config('role', 'authenticated', true), set_config('request.jwt.claims', '{claims}', true) \\gset x_\n"
            f"{body}\ncommit;")


def race(container: str, sid: str, second_zone: str) -> tuple[tuple[int, str], tuple[int, str]]:
    out: dict[str, tuple[int, str]] = {}
    a = threading.Thread(target=lambda: out.__setitem__("a", psql(container, as_user(
        f"select public.gw_submit('{submission(sid)}'::jsonb); select pg_sleep(4);"))))
    b = threading.Thread(target=lambda: out.__setitem__("b", psql(container, as_user(
        f"select public.gw_submit('{submission(sid, second_zone)}'::jsonb);"))))
    a.start()
    time.sleep(1.5)                                    # A has delivered and still holds its transaction
    b.start()
    a.join()
    b.join()
    return out["a"], out["b"]


def main(container: str) -> int:
    results = []

    def check(name: str, ok: bool, detail: str = "") -> None:
        results.append(ok)
        print(f"{'ok  ' if ok else 'FAIL'} {name}{' · ' + detail if detail else ''}")

    clean = (f"delete from public.gw_submissions where user_id = '{USER}'; delete from public.gw_consents where user_id = '{USER}';"
             f"delete from public.gw_roles where user_id = '{USER}'; delete from auth.sessions where id = '{SESSION}';"
             f"delete from auth.users where id = '{USER}';")
    code, text = psql(container, clean + f"insert into auth.users(id, email, aud, role) values ('{USER}', 'carrera@ensayo.invalid', "
                      f"'authenticated', 'authenticated'); insert into auth.sessions(id, user_id) values ('{SESSION}', '{USER}');"
                      f"insert into public.gw_roles(user_id, campaign, role) values ('{USER}', 'lab-aves-2027', 'participant');")
    check("synthetic participant with a live session", code == 0, text[-200:] if code else "")
    try:
        (ca, ta), (cb, tb) = race(container, "carrera-1", "zona-a")
        ja = next((json.loads(x) for x in ta.splitlines() if x.startswith("{")), {})
        jb = next((json.loads(x) for x in tb.splitlines() if x.startswith("{")), {})
        check("same content at once: the first delivery is new", ca == 0 and ja.get("duplicate") is False, ta[-160:])
        check("same content at once: the second gets the same receipt as a duplicate",
              cb == 0 and jb.get("duplicate") is True and jb.get("receipt") == ja.get("receipt"), tb[-220:])
        _, rows = psql(container, "select count(*) from public.gw_submissions where submission_id = 'carrera-1';")
        check("one row", rows == "1", rows)
        (ca, ta), (cb, tb) = race(container, "carrera-2", "zona-b")
        check("other content at once: the first delivery is new", ca == 0 and '"duplicate": false' in ta, ta[-160:])
        check("other content at once: the second gets the 409 of the contract", cb != 0 and "409" in tb and "already used with other content" in tb, tb[-220:])
        _, rows = psql(container, "select count(*) from public.gw_submissions where submission_id = 'carrera-2';")
        check("one row, the first one", rows == "1", rows)
    finally:
        psql(container, clean)
    print(f"{sum(results)}/{len(results)}")
    return 0 if all(results) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1] if len(sys.argv) > 1 else "supabase_db_terra-aperta-candidata"))
