"""R2: does each regression fail when its correction is taken away?

For every correction of the second review this script works on a DISPOSABLE copy of the repository (a temporary
directory; the working tree is never touched): it checks that the named test passes on the copy as it is, removes the
correction (one exact text replacement), runs the test again and expects it to FAIL, then puts the text back.

    python tests/mutaciones_r2.py            Python and Node regressions (about a minute)
    python tests/mutaciones_r2.py --e2e      also the browser ones (Edge, two real tabs; several minutes)

Writes tests/resultado-mutaciones-r2.json. Exit code 1 if any regression survives its mutation (a test that does
not detect the defect it names) or does not pass before it.
"""
import json
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PY = [sys.executable, "-m", "unittest"]
R2 = PY + ["tests.test_r2"]
NODE_R2 = ["node", "tests/r2_cliente.test.js"]
SQL = PY + ["tests.test_supabase_artifacts"]
TABS = ["node", "tests/e2e/dos_pestanas.mjs"]
JS = "docs/plataforma.js"

# (finding, what is removed, file, exact text, replacement, command)
MUTATIONS = [
    ("R2-C1", "restore no longer ends the sessions", "lab/store.py",
     'con.execute("update tokens set revoked=1 where revoked=0")', "pass", R2),
    ("R2-C1", "restore no longer replays deleted records", "lab/store.py",
     'e["kind"] == "record"', 'e["kind"] == "record-off"', R2),
    ("R2-C1", "restore no longer replays withdrawn consents", "lab/store.py",
     'elif e["kind"] == "consent":', 'elif e["kind"] == "consent-off":', R2),
    ("R2-C1", "restore keeps the old database generation", "lab/store.py",
     """con.execute("insert into meta values('epoch', ?) on conflict(key) do update set value=excluded.value", (secrets.token_hex(8),))""",
     "pass", R2),
    ("R2-C1", "replay undoes a reactivation held by the copy", "lab/store.py",
     '"and (granted is null or granted <= ?)", (e["at"], e["user"], e["id"], e["at"])', '"and ? is not null", (e["at"], e["user"], e["id"], e["at"])', R2),
    ("R2-C4", "a submission re-grants a withdrawn consent", "lab/gateway.py",
     '        raise Forbidden("consent withdrawn for this campaign: reactivate it expressly before submitting")',
     '        con.execute("update consents set granted=?, withdrawn=null where user=? and campaign=?", (now(), u["user"], cid))', R2),
    ("R2-C4", "a resend is no longer recognised before the consent is read", "lab/gateway.py",
     '        return {"submission_id": sid, "receipt": prev["receipt"], "state": prev["state"], "duplicate": True}',
     '        con.execute("update consents set granted=?, withdrawn=null where user=? and campaign=?", (now(), u["user"], cid))\n'
     '        return {"submission_id": sid, "receipt": prev["receipt"], "state": prev["state"], "duplicate": True}', R2),
    ("R2-C4", "a plain grant reactivates a withdrawn consent", "lab/gateway.py",
     'if b.get("reactivate") is not True:', "if False:", R2),
    ("R2-C4", "a malformed consent request withdraws", "lab/gateway.py",
     'if not isinstance(b.get("grant"), bool):', "if False:", R2),
    ("R2-I12", "the aggregate ignores the publication authorisation", "lab/gateway.py",
     "and s.state='accepted' and s.publish=1 and", "and s.state='accepted' and", R2),
    ("R2-I14", "a null minimum is printed as a reading", "terra/platform/today.py",
     ' and _number(last.get("value")) and _number(last.get("minimum")):', ' and last.get("value") is not None:', R2),
    ("R2 margen", "the period question does not say the margin", "terra/platform/today.py",
     "por debajo del {pct} % del caudal mínimo entre", "por debajo del mínimo entre", R2),
    ("R2 contrato", "Python references accept a trailing line break", "terra/platform/sync_contract.py",
     "return isinstance(v, str) and bool(ID.fullmatch(v))", "return isinstance(v, str) and bool(ID.match(v))", R2),
    ("R2 contrato", "Python catalogue versions accept an impossible date", "terra/platform/sync_contract.py",
     "CATALOG_RE.fullmatch(v) if isinstance(v, str) else None", "CATALOG_RE.match(v) if isinstance(v, str) else None", R2),
    ("R2 contrato", "Python takes true for an integer", "terra/platform/sync_contract.py",
     "if isinstance(v, bool) or not isinstance(v, (int, float)):", "if not isinstance(v, (int, float)):", R2),
    ("R2 contrato", "JavaScript dates accept year zero", JS,
     "!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(v)", "!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)", NODE_R2),
    ("R2-C2", "a late answer is used without reading the shared stamp", JS,
     "this.session === session && !!session && this.stamp.get() === session.sid; }", "this.session === session && !!session; }", NODE_R2),
    ("R2-C2", "an old tab persists its session over the current one", JS,
     "keep() { if (this.session && this.stamp.get() === this.session.sid) saveJSON", "keep() { if (this.session) saveJSON", NODE_R2),
    ("R2-C3", "plans with the same id are overwritten when merging", JS,
     "    if (same(strip(out.plans[id]), strip(p))) { rep.same++; continue; }\n", "    if (id in out.plans) { rep.same++; continue; }\n", NODE_R2),
    ("R2-C5", "queued changes leave after their kind was unticked", JS,
     "st.queue.filter(o => this.allowed(o.kind, st))", "st.queue.filter(o => true)", NODE_R2),
    ("R2-I4", "the change in between is still sent", JS,
     "      if (waiting) { st.queue = st.queue.filter(o => o.id !== item.id); this.save(st); }\n", "", NODE_R2),
    ("R2-I5", "a late answer takes the cursor back", JS,
     "st.cursor = Math.max(st.cursor || 0, j.cursor || 0);", "st.cursor = j.cursor;", NODE_R2),
    ("R2-I5", "a late answer takes a revision back", JS,
     "      if ((st.revs[ch.id] || 0) > ch.rev) continue;        // already ahead of this answer\n", "", NODE_R2),
    ("R2-I6", "an emptied list of favourites is not sent", JS,
     "|| places.principal || has('place_fav')))", "|| places.principal))", NODE_R2),
    ("R2-I13", "what the restored database lost is not queued again", JS,
     "    if (rebased) this.requeued = this.recover(account);\n", "", NODE_R2),
    ("R2-I11", "service_role keeps the tables (revocation without it)", "supabase/migrations/20261219000002_private_sync.sql",
     "public.sync_meta, public.devices, public.withdrawals from public, anon, authenticated, service_role;",
     "public.sync_meta, public.devices, public.withdrawals from public, anon, authenticated;", SQL),
    ("R2-C4 SQL", "gw_consent reactivates without being asked", "supabase/migrations/20261219000003_gateway.sql",
     "      if p_reactivate is not true then perform public.http_error(409, 'consent was withdrawn: reactivate it expressly'); end if;\n", "", SQL),
    ("R2-I10 SQL", "one malformed operation aborts the batch", "supabase/migrations/20261219000002_private_sync.sql",
     "      when others then\n        res := jsonb_build_object('op_id', case when jsonb_typeof(op) = 'object' then op -> 'op_id' end,\n"
     "                                  'status', 'rejected', 'errors', jsonb_build_array('malformed op'));\n", "", SQL),
]

E2E = [
    ("R2-C2 navegador", "an old tab writes after the account changed", JS,
     "const commit = () => { if (staleTab()) { location.reload(); return false; } ", "const commit = () => { ", TABS, "P3 escritura tardía"),
    ("R2-C2 navegador", "a late answer is used without reading the shared stamp", JS,
     "this.session === session && !!session && this.stamp.get() === session.sid; }", "this.session === session && !!session; }", TABS, "P3 respuesta tardía"),
    ("R2-C2 navegador", "an old tab can sign out the account that is now signed in", JS,
     "onclick = async () => { if (!fresh()) return; await sync.logout();", "onclick = async () => { await sync.logout();", TABS, "P3 la pestaña antigua pulsa"),
    ("R2-I3 navegador", "an unavailable ?plan= link starts an independent visit", JS,
     "  const orphan = !!plan && !visitPlan;", "  const orphan = false;", TABS, "P8 enlace ?plan= de otra cuenta"),
    ("R2-I3 navegador", "a deleted outing can be continued from its link", JS,
     "const visitPlan = found && !found.deleted && found.state === 'planned'", "const visitPlan = found && found.state === 'planned'", TABS, "P8 enlace ?plan= a una salida propia ya borrada"),
    ("R2-C3 navegador", "signing in adopts the anonymous store by itself", JS,
     "  identity = acc; field = {...emptyField(), ...loadJSON(store, fieldKey(acc), emptyField)};",
     "  identity = acc; field = acc ? mergeFields(loadJSON(store, fieldKey(acc), emptyField), loadJSON(store, fieldKey(null), emptyField), acc).field : {...emptyField(), ...loadJSON(store, fieldKey(acc), emptyField)};",
     TABS, "P6 la siguiente cuenta no adopta sola"),
    ("R2-I7 navegador", "the original is removed although the move failed", JS,
     "    } catch { warnWrite(); }   // on any failure the localStorage originals stay and are read again next time",
     "    } catch { for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (MOVED.test(k)) localStorage.removeItem(k); } warnWrite(); }",
     TABS, "P11 migración con fallo de escritura"),
    ("R2-I7 navegador", "a key held by both stores with other content is dropped", JS,
     "        else if (mem[k] !== v) { let n = 1; while (`${k}.legacy-${n}` in mem) n++; todo.push([k, v, `${k}.legacy-${n}`]); }\n", "", TABS, "P11 discrepancia entre almacenes"),
    ("R2-I2 navegador", "the undo copy of an import is shared by every identity", JS,
     "const undoKey = () => `terra-aperta.undo-import.v1${identity ? '@' + identity : ''}`;", "const undoKey = () => 'terra-aperta.undo-import.v1';", TABS, "P12 deshacer importación"),
    ("R2-I1 navegador", "favourites use one key for every identity", "docs/lugares.js",
     "const key = () => { try { return keyFor(localStorage.getItem(IDENT)); } catch { return KEY; } };", "const key = () => KEY;", TABS, "P5 favoritos aislados"),
    ("R2 aviso", "the write-error event has no receiver", JS,
     "document.addEventListener('terra:write-error', () => {", "document.addEventListener('terra:write-error-off', () => {", TABS, "P9 fallo de escritura"),
]


def run(cmd, cwd, timeout=900):
    p = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    return p.returncode, (p.stdout + p.stderr)


def main() -> int:
    e2e = "--e2e" in sys.argv
    tmp = Path(tempfile.mkdtemp(prefix="terra-mutaciones-"))
    work = tmp / "repo"
    shutil.copytree(ROOT, work, ignore=shutil.ignore_patterns(".git", "__pycache__", "node_modules", "build", "data", "resultado-*.json"))
    results, baseline = [], {}
    try:
        for row in MUTATIONS + (E2E if e2e else []):
            finding, what, rel, old, new, cmd = row[:6]
            expect = row[6] if len(row) > 6 else None
            key = " ".join(cmd)
            if key not in baseline:
                code, out = run(cmd, work)
                baseline[key] = code == 0
            f = work / rel
            src = f.read_text(encoding="utf-8")
            entry = {"hallazgo": finding, "se_retira": what, "archivo": rel, "prueba": key, "pasa_antes": baseline[key]}
            if src.count(old) != 1:
                entry.update(ok=False, detalle=f"el texto a retirar aparece {src.count(old)} veces")
            else:
                f.write_text(src.replace(old, new), encoding="utf-8")
                try:
                    code, out = run(cmd, work)
                finally:
                    f.write_text(src, encoding="utf-8")
                failed = code != 0
                named = expect is None or any(line.startswith("FAIL") and expect in line for line in out.splitlines())
                entry.update(falla_sin_la_correccion=failed, ok=baseline[key] and failed and named)
                if expect:
                    entry["comprobacion_esperada"] = expect
                    entry["fallos"] = [line[:160] for line in out.splitlines() if line.startswith("FAIL")]
            results.append(entry)
            print(("ok  " if entry["ok"] else "FAIL") + f" {finding} · {what}", flush=True)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    out = {"fecha": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "e2e": e2e,
           "metodo": "copia desechable; se comprueba que la prueba pasa, se retira la corrección, la prueba debe fallar",
           "detectadas": sum(1 for r in results if r["ok"]), "total": len(results), "resultados": results}
    name = "resultado-mutaciones-r2-navegador.json" if e2e and "--solo-e2e" in sys.argv else "resultado-mutaciones-r2.json"
    (ROOT / "tests" / name).write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n{out['detectadas']}/{out['total']} mutaciones detectadas")
    return 0 if out["detectadas"] == out["total"] else 1


if __name__ == "__main__":
    if "--solo-e2e" in sys.argv:
        MUTATIONS = []
    sys.exit(main())
