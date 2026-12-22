#!/usr/bin/env python3
"""
Autonomous Lovable Cloud -> standalone Supabase PostgreSQL 17 backup restorer.

Safely restores a Lovable Cloud `.backup` (or `.backup.zip`) PostgreSQL 17 custom dump
into a fresh standalone Supabase Postgres database:
  1. Preserves existing `auth.users` (with password hashes) and `auth.identities` by
     intersecting backup columns against the target DB's non-generated `auth.*` columns
     BEFORE attaching `on_auth_user_created` (preventing duplicate profile rows).
  2. Restores only application schemas (`public`, `zg_private`, `drizzle`), required
     extensions (`vector`, `pg_cron`), and the `on_auth_user_created` trigger with
     `--no-owner`, avoiding collisions with Supabase-managed system schemas.
  3. Idempotently ensures the `zerograph-daily` pg_cron schedule exists.
  4. Verifies row-count parity between the backup dump and the restored database
     (prints counts only, never PII or password hashes).

Usage:
  DATABASE_URL='postgresql://postgres:...@db.<ref>.supabase.co:5432/postgres' \
    python3 scripts/restore-lovable-backup.py /path/to/earthshine-hub_261222.backup.zip
"""

from __future__ import annotations

import argparse
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile


def pg_major_version(binary: str) -> int:
    path = shutil.which(binary)
    if not path:
        return 0
    try:
        out = subprocess.check_output([path, "--version"], text=True).strip()
        m = re.search(r"(\d+)(?:\.\d+)?", out)
        return int(m.group(1)) if m else 0
    except Exception:
        return 0


def run_pg_tool(
    tool: str,
    args: list[str],
    *,
    mount_dir: pathlib.Path | None = None,
    input_bytes: bytes | None = None,
    env: dict[str, str] | None = None,
    capture: bool = True,
    docker_network: str | None = None,
) -> subprocess.CompletedProcess[bytes]:
    use_local = pg_major_version(tool) >= 17 and not docker_network
    if use_local:
        cmd = [tool, *args]
        return subprocess.run(
            cmd,
            input=input_bytes,
            env={**os.environ, **(env or {})},
            capture_output=capture,
            check=False,
        )

    docker_cmd = ["docker", "run", "--rm"]
    if input_bytes is not None:
        docker_cmd.append("-i")
    if docker_network:
        docker_cmd.extend(["--network", docker_network])
    else:
        docker_cmd.extend(["--network", "host"])
    if mount_dir is not None:
        docker_cmd.extend(["-v", f"{mount_dir.resolve()}:/work"])
    for k, v in (env or {}).items():
        docker_cmd.extend(["-e", f"{k}={v}"])
    docker_cmd.append("postgres:17-alpine")
    docker_cmd.append(tool)
    docker_cmd.extend(args)
    return subprocess.run(
        docker_cmd,
        input=input_bytes,
        capture_output=capture,
        check=False,
    )


def extract_backup(src: pathlib.Path, workdir: pathlib.Path) -> pathlib.Path:
    if src.suffix.lower() == ".zip":
        with zipfile.ZipFile(src, "r") as zf:
            members = [m for m in zf.namelist() if not m.endswith("/")]
            backups = [m for m in members if m.endswith(".backup") or m.endswith(".dump")]
            target = backups[0] if backups else members[0]
            out_path = workdir / pathlib.Path(target).name
            with zf.open(target) as fin, open(out_path, "wb") as fout:
                shutil.copyfileobj(fin, fout)
            return out_path
    dst = workdir / src.name
    shutil.copy2(src, dst)
    return dst


def pg_unescape_copy_value(raw: str) -> str | None:
    if raw == r"\N":
        return None
    out: list[str] = []
    i = 0
    n = len(raw)
    escapes = {
        "b": "\b",
        "f": "\f",
        "n": "\n",
        "r": "\r",
        "t": "\t",
        "v": "\v",
        "\\": "\\",
    }
    while i < n:
        ch = raw[i]
        if ch == "\\" and i + 1 < n:
            nxt = raw[i + 1]
            if nxt in escapes:
                out.append(escapes[nxt])
                i += 2
            elif nxt == "x" and i + 3 < n:
                out.append(chr(int(raw[i + 2 : i + 4], 16)))
                i += 4
            elif "0" <= nxt <= "7":
                j = i + 1
                while j < min(i + 4, n) and "0" <= raw[j] <= "7":
                    j += 1
                out.append(chr(int(raw[i + 1 : j], 8)))
                i = j
            else:
                out.append(nxt)
                i += 2
        else:
            out.append(ch)
            i += 1
    return "".join(out)


def sql_literal(val: str | None) -> str:
    if val is None:
        return "NULL"
    return "'" + val.replace("'", "''") + "'"


def parse_dump_sql(full_sql: str) -> tuple[dict[str, tuple[list[str], list[list[str | None]]]], dict[str, int]]:
    tables_wanted = {"auth.users", "auth.identities"}
    extracted: dict[str, tuple[list[str], list[list[str | None]]]] = {}
    counts: dict[str, int] = {}

    cur_table: str | None = None
    cur_cols: list[str] = []
    cur_rows: list[list[str | None]] = []

    for line in full_sql.splitlines():
        if cur_table is not None:
            if line == r"\.":
                if cur_table in tables_wanted:
                    extracted[cur_table] = (cur_cols, cur_rows)
                cur_table = None
                cur_cols = []
                cur_rows = []
            else:
                counts[cur_table] = counts.get(cur_table, 0) + 1
                if cur_table in tables_wanted:
                    fields = line.split("\t")
                    cur_rows.append([pg_unescape_copy_value(f) for f in fields])
        else:
            m = re.match(r"^COPY ([^\s]+) \(([^)]+)\) FROM stdin;$", line)
            if m:
                cur_table = m.group(1)
                cur_cols = [c.strip().strip('"') for c in m.group(2).split(",")]
                cur_rows = []
                counts.setdefault(cur_table, 0)
    return extracted, counts


def build_app_toc(toc_text: str) -> list[str]:
    keep: list[str] = []
    for line in toc_text.splitlines():
        if line.startswith(";") or not line.strip():
            continue
        m = re.match(r"^\d+;\s+\d+\s+\d+\s+([A-Z]+(?: [A-Z]+)*)\s+(\S+)\s+(.+)$", line)
        if not m:
            continue
        obj_type, schema, rest = m.group(1).strip(), m.group(2), m.group(3)
        if schema in ("public", "zg_private", "drizzle"):
            # Skip extension-owned vector operator/function ACLs that depend on extension creation
            if obj_type == "ACL" and "vector" in rest.lower():
                continue
            keep.append(line)
        elif obj_type == "SCHEMA" and rest.split()[0] in ("zg_private", "drizzle"):
            keep.append(line)
        elif (
            obj_type == "ACL"
            and rest.startswith("SCHEMA ")
            and rest.split()[1] in ("public", "zg_private", "drizzle")
        ):
            keep.append(line)
        elif obj_type == "TRIGGER" and schema == "auth" and "on_auth_user_created" in rest:
            keep.append(line)
        elif obj_type == "EXTENSION" and rest.split()[0] in ("vector", "pg_cron"):
            keep.append(line)
    return keep


def sanitize_app_sql(sql: str, existing_roles: set[str] | None = None) -> str:
    # Wrap extension creation safely so missing pg_cron in local test containers or
    # already-installed extensions in Supabase do not abort the transaction.
    sql = re.sub(
        r"^CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;$",
        (
            "DO $$ BEGIN\n"
            "  IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'pg_cron') THEN\n"
            "    CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;\n"
            "  END IF;\n"
            "END $$;"
        ),
        sql,
        flags=re.MULTILINE,
    )
    # Remove any `SET transaction_timeout` introduced in Postgres 17 if target is older
    sql = re.sub(r"^SET transaction_timeout = 0;$", "", sql, flags=re.MULTILINE)
    # Drop pre-existing auth trigger safely before creating it
    sql = re.sub(
        r"^(CREATE TRIGGER on_auth_user_created .*)$",
        r"DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;\n\1",
        sql,
        flags=re.MULTILINE,
    )
    # Filter out Lovable-internal sandbox_exec* grants, supabase_admin default privileges
    # (which the non-superuser `postgres` role on Supabase cannot modify), and any ACL
    # referencing roles that do not exist in the destination Postgres instance.
    filtered: list[str] = []
    acl_re = re.compile(
        r"^(?:GRANT|REVOKE|ALTER DEFAULT PRIVILEGES)\b.*\b(?:TO|FROM)\s+\"?([a-zA-Z0-9_-]+)\"?\s*;$"
    )
    for_role_re = re.compile(
        r"^ALTER DEFAULT PRIVILEGES FOR ROLE\s+\"?([a-zA-Z0-9_-]+)\"?"
    )
    for line in sql.splitlines():
        m_for = for_role_re.match(line)
        if m_for:
            owner_role = m_for.group(1)
            if owner_role != "postgres":
                continue
        m = acl_re.match(line)
        if m:
            role = m.group(1)
            if role.startswith("sandbox_exec"):
                continue
            if existing_roles is not None and role.upper() != "PUBLIC" and role not in existing_roles:
                continue
        filtered.append(line)
    return "\n".join(filtered) + "\n"


def psql_query(
    db_url: str,
    sql: str,
    *,
    docker_network: str | None = None,
    tuples_only: bool = True,
) -> str:
    args = [db_url, "-v", "ON_ERROR_STOP=1", "-X"]
    if tuples_only:
        args.extend(["-t", "-A"])
    proc = run_pg_tool(
        "psql",
        args,
        input_bytes=sql.encode("utf-8"),
        docker_network=docker_network,
    )
    if proc.returncode != 0:
        raise RuntimeError(
            f"psql failed (exit {proc.returncode}):\n{proc.stderr.decode('utf-8', errors='replace')}"
        )
    return proc.stdout.decode("utf-8", errors="replace").strip()


def build_auth_insert_sql(
    table: str,
    src_cols: list[str],
    rows: list[list[str | None]],
    target_cols: set[str],
) -> str:
    if not rows:
        return ""
    keep_idx = [i for i, col in enumerate(src_cols) if col in target_cols]
    cols_quoted = ", ".join(f'"{src_cols[i]}"' for i in keep_idx)
    stmts = [f"-- Restoring {len(rows)} row(s) into {table} ({len(keep_idx)} matched columns)"]
    for row in rows:
        vals = ", ".join(sql_literal(row[i]) for i in keep_idx)
        stmts.append(
            f"INSERT INTO {table} ({cols_quoted}) VALUES ({vals}) ON CONFLICT (id) DO NOTHING;"
        )
    return "\n".join(stmts) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description="Restore Lovable Cloud PG17 backup into Supabase")
    parser.add_argument("backup", type=pathlib.Path, help="Path to .backup or .backup.zip file")
    parser.add_argument(
        "--database-url",
        default=os.environ.get("DATABASE_URL", ""),
        help="Target PostgreSQL connection URL (or set DATABASE_URL env var)",
    )
    parser.add_argument(
        "--docker-network",
        default=None,
        help="Optional Docker network name for local integration testing",
    )
    parser.add_argument(
        "--skip-cron",
        action="store_true",
        help="Skip verifying/scheduling zerograph-daily pg_cron job",
    )
    args = parser.parse_args()

    if not args.backup.is_file():
        print(f"ERROR: Backup file not found: {args.backup}", file=sys.stderr)
        return 1
    if not args.database_url:
        print("ERROR: Provide --database-url or set DATABASE_URL", file=sys.stderr)
        return 1

    with tempfile.TemporaryDirectory(prefix="zg-restore-") as tmp:
        workdir = pathlib.Path(tmp)
        backup_path = extract_backup(args.backup, workdir)
        in_container = (
            str(backup_path)
            if (pg_major_version("pg_restore") >= 17 and not args.docker_network)
            else f"/work/{backup_path.name}"
        )

        print("1/5 Inspecting backup table of contents...")
        toc_proc = run_pg_tool(
            "pg_restore",
            ["--list", in_container],
            mount_dir=workdir,
            docker_network=args.docker_network,
        )
        if toc_proc.returncode != 0:
            print(toc_proc.stderr.decode("utf-8", errors="replace"), file=sys.stderr)
            return 1
        toc_text = toc_proc.stdout.decode("utf-8", errors="replace")

        app_toc_lines = build_app_toc(toc_text)
        toc_list_path = workdir / "app_toc.list"
        toc_list_path.write_text("\n".join(app_toc_lines) + "\n", encoding="utf-8")
        print(f"    Matched {len(app_toc_lines)} application objects (public, zg_private, drizzle, auth trigger).")

        print("2/5 Extracting full dump metadata and auth users/identities...")
        full_proc = run_pg_tool(
            "pg_restore",
            ["-f", "-", in_container],
            mount_dir=workdir,
            docker_network=args.docker_network,
        )
        if full_proc.returncode != 0:
            print(full_proc.stderr.decode("utf-8", errors="replace"), file=sys.stderr)
            return 1
        auth_data, expected_counts = parse_dump_sql(full_proc.stdout.decode("utf-8", errors="replace"))

        app_sql_path = workdir / "app_restore.sql"
        list_arg = (
            str(toc_list_path)
            if (pg_major_version("pg_restore") >= 17 and not args.docker_network)
            else "/work/app_toc.list"
        )
        out_arg = (
            str(app_sql_path)
            if (pg_major_version("pg_restore") >= 17 and not args.docker_network)
            else "/work/app_restore.sql"
        )
        app_proc = run_pg_tool(
            "pg_restore",
            ["--no-owner", "-L", list_arg, "-f", out_arg, in_container],
            mount_dir=workdir,
            docker_network=args.docker_network,
        )
        if app_proc.returncode != 0:
            print(app_proc.stderr.decode("utf-8", errors="replace"), file=sys.stderr)
            return 1
        roles_raw = psql_query(
            args.database_url,
            "SELECT rolname FROM pg_roles;",
            docker_network=args.docker_network,
        )
        existing_roles = {r.strip() for r in roles_raw.splitlines() if r.strip()}
        app_sql = sanitize_app_sql(app_sql_path.read_text(encoding="utf-8"), existing_roles)

        print("3/5 Restoring auth.users and auth.identities (column-matched, non-generated)...")
        auth_sql_parts = ["BEGIN;", "DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;"]
        for tbl in ("auth.users", "auth.identities"):
            if tbl not in auth_data:
                continue
            schema_name, table_name = tbl.split(".")
            cols_raw = psql_query(
                args.database_url,
                (
                    "SELECT column_name FROM information_schema.columns "
                    f"WHERE table_schema = '{schema_name}' AND table_name = '{table_name}' "
                    "AND is_generated = 'NEVER';"
                ),
                docker_network=args.docker_network,
            )
            target_cols = {c.strip() for c in cols_raw.splitlines() if c.strip()}
            src_cols, rows = auth_data[tbl]
            auth_sql_parts.append(build_auth_insert_sql(tbl, src_cols, rows, target_cols))
        auth_sql_parts.append("COMMIT;")
        psql_query(
            args.database_url,
            "\n".join(auth_sql_parts),
            docker_network=args.docker_network,
            tuples_only=False,
        )

        print("4/5 Restoring application schemas, RLS policies, functions, triggers, and table data...")
        psql_query(
            args.database_url,
            app_sql,
            docker_network=args.docker_network,
            tuples_only=False,
        )

        if not args.skip_cron:
            cron_sql = """
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'zerograph-daily') THEN
      PERFORM cron.schedule('zerograph-daily', '15 1 * * *', 'select zg_private.maintain();');
    END IF;
  END IF;
END $$;
NOTIFY pgrst, 'reload schema';
"""
            psql_query(
                args.database_url,
                cron_sql,
                docker_network=args.docker_network,
                tuples_only=False,
            )

        print("5/5 Verifying restored row counts...")
        check_tables = sorted(
            t
            for t, c in expected_counts.items()
            if c > 0 and t.split(".")[0] in ("auth", "public", "zg_private")
            and t not in ("auth.flow_state", "auth.sessions", "auth.refresh_tokens", "auth.mfa_amr_claims", "auth.schema_migrations")
        )
        mismatches = 0
        for tbl in check_tables:
            actual_str = psql_query(
                args.database_url,
                f"SELECT count(*) FROM {tbl};",
                docker_network=args.docker_network,
            )
            actual = int(actual_str or "0")
            expected = expected_counts[tbl]
            status = "OK" if actual >= expected else "MISMATCH"
            if status != "OK":
                mismatches += 1
            print(f"    {tbl:36s} expected={expected:4d}  actual={actual:4d}  [{status}]")

        if mismatches:
            print(f"ERROR: {mismatches} table(s) had fewer rows than expected.", file=sys.stderr)
            return 1

    print("Restore completed and verified cleanly.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
