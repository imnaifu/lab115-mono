#!/usr/bin/env python3
"""Backs up lab115's Postgres databases to Cloudflare R2 and checks that the backups restore.

Runs on the server from systemd timers (Ubuntu 20.04: Python 3.8, standard library only, plus
docker and gpg), and on a laptop for `list` and `fetch`:

  backup   hourly. pg_dump each database inside the one Postgres container, check the archive
           reads back, bundle it with the server's roles (pg_dumpall --globals-only: each
           database belongs to a role of its own and Logto grants to roles of its own, so a
           restore without them fails), encrypt the bundle with gpg and put it
           in R2 under rotating names. Mails on the first
           failure, again daily while it keeps failing, and once when it works again.
  check    weekly. Fetch the newest backup of each database, restore it into a throwaway
           Postgres container (the live one's image) and compare tables and row counts with
           the live database. Always mails the result, so a quiet week means something stopped.
  list     the backups in R2, newest first.
  fetch K  download backup K (e.g. daily/logto/09.tar.gpg) and write it decrypted to stdout:
           a tar of globals.sql (roles, for psql) and database.dump (for pg_restore).

Rotating names keep a fixed set of copies without ever deleting anything: each run overwrites
hourly/<db>/<day parity>-<HH> (two days of hourly copies), daily/<db>/<DD> (a month: the
last copy of each day) and, on the 1st, monthly/<db>/<MM> (a year).

Settings come from the environment (on the server, /etc/lab115-backup/env via systemd):
R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, BACKUP_PASSPHRASE, and for
mail RESEND_API_KEY and ALERT_TO.
"""

from __future__ import annotations

import datetime
import hashlib
import hmac
import json
import os
import secrets
import subprocess
import sys
import tarfile
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

# The one Postgres (docker-compose.data.yml): Coolify names its container after the service and
# the app's uuid, then appends a timestamp.
CONTAINER_PREFIX = "postgres-qkxmd6sqshhk0pm3j6xhpqg8"
# Each database is owned by the role of the same name. Everything here runs as the superuser
# `postgres`, which the image lets in over the container's own socket without a password.
DATABASES = ["logto", "nakama", "umami", "lingo", "shardbay"]
STATE_FILE = Path("/var/lib/lab115-backup/state.json")
MAIL_FROM = "lab115 backup <backup@lab115.com>"
# The newest hourly copy may be this old before the weekly check calls the backups stale.
MAX_BACKUP_AGE = datetime.timedelta(hours=2)
# A restore must hold at least this share of the live rows: the copy is at most about an hour
# old, but sessions and tokens get cleaned up, so exact equality would be wrong.
MIN_ROW_SHARE = 0.8


class Failure(Exception):
    pass


def log(message: str) -> None:
    print(message, flush=True)


def utcnow() -> datetime.datetime:
    # Naive UTC, as R2 and strftime want it; datetime.utcnow() is deprecated from Python 3.12.
    return datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None)


# On a laptop the settings sit in these files instead. They are read line by line, never sourced
# by a shell: a value holding `|` or `$` would run as a command and print the secret.
LOCAL_SECRETS = ["~/.config/secrets/cloudflare-r2.env", "~/.config/secrets/lab115-backup.env"]


def local_secret(name: str) -> str:
    for path in LOCAL_SECRETS:
        try:
            lines = Path(path).expanduser().read_text().splitlines()
        except OSError:
            continue
        for line in lines:
            key, _, value = line.partition("=")
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "'\"":
                value = value[1:-1]
            if key.strip() == name and value:
                return value
    return ""


def env(name: str) -> str:
    value = os.environ.get(name, "") or local_secret(name)
    if not value:
        raise Failure(f"{name} is not set")
    return value


def run(args: list, **kwargs) -> str:
    result = subprocess.run(args, check=True, stdout=subprocess.PIPE, universal_newlines=True, **kwargs)
    return result.stdout


# ── R2 (S3 API, signature V4) ────────────────────────────────────────


def _hmac(key: bytes, message: str) -> bytes:
    return hmac.new(key, message.encode(), hashlib.sha256).digest()


def r2(method: str, key: str = "", body: bytes = b"", query: dict = None) -> bytes:
    """One signed request to the bucket; returns the response body."""
    account, bucket = env("R2_ACCOUNT_ID"), env("R2_BUCKET")
    access_key, secret_key = env("R2_ACCESS_KEY_ID"), env("R2_SECRET_ACCESS_KEY")
    host = f"{account}.r2.cloudflarestorage.com"
    path = f"/{bucket}" + (f"/{urllib.parse.quote(key, safe='/-_.~')}" if key else "")
    canonical_query = "&".join(
        f"{urllib.parse.quote(name, safe='-_.~')}={urllib.parse.quote(value, safe='-_.~')}"
        for name, value in sorted((query or {}).items())
    )
    now = utcnow()
    amz_date, day = now.strftime("%Y%m%dT%H%M%SZ"), now.strftime("%Y%m%d")
    payload_hash = hashlib.sha256(body).hexdigest()
    headers = {"host": host, "x-amz-content-sha256": payload_hash, "x-amz-date": amz_date}
    signed_headers = ";".join(sorted(headers))
    canonical_request = "\n".join([
        method, path, canonical_query,
        "".join(f"{name}:{headers[name]}\n" for name in sorted(headers)),
        signed_headers, payload_hash,
    ])
    scope = f"{day}/auto/s3/aws4_request"
    string_to_sign = "\n".join(["AWS4-HMAC-SHA256", amz_date, scope, hashlib.sha256(canonical_request.encode()).hexdigest()])
    signing_key = ("AWS4" + secret_key).encode()
    for part in (day, "auto", "s3", "aws4_request"):
        signing_key = _hmac(signing_key, part)
    signature = hmac.new(signing_key, string_to_sign.encode(), hashlib.sha256).hexdigest()
    request = urllib.request.Request(
        f"https://{host}{path}" + (f"?{canonical_query}" if canonical_query else ""),
        data=body if method == "PUT" else None,
        method=method,
        headers={
            "x-amz-content-sha256": payload_hash,
            "x-amz-date": amz_date,
            "Authorization": f"AWS4-HMAC-SHA256 Credential={access_key}/{scope}, SignedHeaders={signed_headers}, Signature={signature}",
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=300) as response:
            return response.read()
    except urllib.error.HTTPError as error:
        raise Failure(f"R2 {method} {key or '/'}: HTTP {error.code} {error.read()[:300]!r}") from None


def list_backups(prefix: str = "") -> list:
    """(key, last modified, size) for every object under prefix, newest first."""
    namespace = {"s3": "http://s3.amazonaws.com/doc/2006-03-01/"}
    found, token = [], None
    while True:
        query = {"list-type": "2", "prefix": prefix}
        if token:
            query["continuation-token"] = token
        root = ET.fromstring(r2("GET", query=query))
        for item in root.findall("s3:Contents", namespace):
            modified = datetime.datetime.strptime(item.findtext("s3:LastModified", "", namespace)[:19], "%Y-%m-%dT%H:%M:%S")
            found.append((item.findtext("s3:Key", "", namespace), modified, int(item.findtext("s3:Size", "0", namespace))))
        token = root.findtext("s3:NextContinuationToken", None, namespace)
        if not token:
            return sorted(found, key=lambda entry: entry[1], reverse=True)


# ── gpg ──────────────────────────────────────────────────────────────


def gpg(args: list, source: Path, target: Path, workdir: Path) -> None:
    # Its own keyring directory: systemd runs this without a usable HOME.
    home = workdir / "gnupg"
    home.mkdir(mode=0o700, exist_ok=True)
    subprocess.run(
        ["gpg", "--homedir", str(home), "--batch", "--yes", "--quiet", "--pinentry-mode", "loopback",
         "--passphrase-fd", "0", *args, "-o", str(target), str(source)],
        input=env("BACKUP_PASSPHRASE").encode(), check=True,
    )


# ── Docker ───────────────────────────────────────────────────────────


def container(prefix: str) -> str:
    ids = run(["docker", "ps", "-q", "-f", f"name=^{prefix}-"]).split()
    if len(ids) != 1:
        raise Failure(f"{prefix}: expected one running container, found {len(ids)}")
    return ids[0]


def row_counts(container_id: str, database: str) -> dict:
    """Exact row count of every table in the database."""
    tables = run(["docker", "exec", container_id, "psql", "-U", "postgres", "-d", database, "-At", "-c",
                  "select format('%I.%I', schemaname, tablename) from pg_tables "
                  "where schemaname not in ('pg_catalog', 'information_schema') order by 1"]).split()
    if not tables:
        return {}
    query = " union all ".join(f"select '{table}', count(*) from {table}" for table in tables)
    counts = {}
    for line in run(["docker", "exec", container_id, "psql", "-U", "postgres", "-d", database, "-At", "-F", "\t", "-c", query]).splitlines():
        table, count = line.split("\t")
        counts[table] = int(count)
    return counts


# ── Mail ─────────────────────────────────────────────────────────────


def mail(subject: str, text: str) -> None:
    key, to = os.environ.get("RESEND_API_KEY"), os.environ.get("ALERT_TO")
    if not key or not to:
        log(f"(no mail settings; would have sent: {subject})")
        return
    request = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps({"from": MAIL_FROM, "to": [to], "subject": subject, "text": text}).encode(),
        method="POST",
        # Resend sits behind Cloudflare, which turns away urllib's default User-Agent.
        headers={"Authorization": f"Bearer {key}", "Content-Type": "application/json", "User-Agent": "lab115-backup"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        log(f"mail sent: {subject} ({json.loads(response.read()).get('id')})")


# ── backup ───────────────────────────────────────────────────────────


def slots(database: str, now: datetime.datetime) -> list:
    names = [
        f"hourly/{database}/{now.toordinal() % 2}-{now:%H}.tar.gpg",
        f"daily/{database}/{now:%d}.tar.gpg",
    ]
    if now.day == 1:
        names.append(f"monthly/{database}/{now:%m}.tar.gpg")
    return names


def back_up(database: str, workdir: Path, now: datetime.datetime) -> str:
    container_id = container(CONTAINER_PREFIX)
    archive = workdir / f"{database}.dump"
    with archive.open("wb") as out:
        subprocess.run(["docker", "exec", container_id, "pg_dump", "-U", "postgres", "-d", database, "-Fc"],
                       stdout=out, check=True, timeout=1800)
    if archive.stat().st_size < 1024:
        raise Failure(f"{database}: dump is only {archive.stat().st_size} bytes")
    # The archive must read back before it overwrites a slot that holds a good copy.
    with archive.open("rb") as source:
        subprocess.run(["docker", "exec", "-i", container_id, "pg_restore", "--list"],
                       stdin=source, stdout=subprocess.DEVNULL, check=True, timeout=600)
    roles = workdir / f"{database}-globals.sql"
    with roles.open("wb") as out:
        subprocess.run(["docker", "exec", container_id, "pg_dumpall", "-U", "postgres", "--globals-only"],
                       stdout=out, check=True, timeout=300)
    bundle = workdir / f"{database}.tar"
    with tarfile.open(str(bundle), "w") as tar:
        tar.add(str(roles), arcname="globals.sql")
        tar.add(str(archive), arcname="database.dump")
    encrypted = workdir / f"{database}.tar.gpg"
    gpg(["--symmetric", "--cipher-algo", "AES256"], bundle, encrypted, workdir)
    body = encrypted.read_bytes()
    names = slots(database, now)
    for name in names:
        r2("PUT", name, body)
    return f"{database}: {archive.stat().st_size} bytes → {', '.join(names)}"


def command_backup() -> None:
    now = utcnow()
    problems, done = [], []
    with tempfile.TemporaryDirectory(prefix="lab115-backup-") as tmp:
        for database in DATABASES:
            try:
                done.append(back_up(database, Path(tmp), now))
                log(done[-1])
            except Exception as error:  # one database failing must not stop the others
                problems.append(f"{database}: {error}")
                log(f"FAILED {problems[-1]}")
    report_backup(problems, done, now)
    if problems:
        sys.exit(1)


def report_backup(problems: list, done: list, now: datetime.datetime) -> None:
    """Mail on the first failure, then daily while it lasts, and once on recovery."""
    try:
        state = json.loads(STATE_FILE.read_text())
    except (OSError, ValueError):
        state = {"failing": False, "last_alert": 0}
    if problems:
        if not state["failing"] or time.time() - state["last_alert"] > 24 * 3600:
            mail("lab115 备份失败", f"{now:%Y-%m-%d %H:%M} UTC 的备份有问题：\n\n" + "\n".join(problems)
                 + ("\n\n成功的：\n" + "\n".join(done) if done else "")
                 + "\n\n服务器上看日志：sudo journalctl -u lab115-backup -n 100")
            state["last_alert"] = time.time()
        state["failing"] = True
    elif state["failing"]:
        mail("lab115 备份恢复正常", f"{now:%Y-%m-%d %H:%M} UTC 的备份成功了：\n\n" + "\n".join(done))
        state["failing"] = False
    STATE_FILE.parent.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state))


# ── check ────────────────────────────────────────────────────────────


def check_restore(database: str, workdir: Path) -> str:
    newest = list_backups(f"hourly/{database}/")
    if not newest:
        raise Failure("no backups in R2")
    key, modified, size = newest[0]
    age = utcnow() - modified
    if age > MAX_BACKUP_AGE:
        raise Failure(f"newest backup {key} is {age} old")
    encrypted, bundle = workdir / f"{database}.tar.gpg", workdir / f"{database}.tar"
    encrypted.write_bytes(r2("GET", key))
    gpg(["--decrypt"], encrypted, bundle, workdir)
    with tarfile.open(str(bundle)) as tar:
        roles, archive = (tar.extractfile(member).read() for member in ("globals.sql", "database.dump"))

    live = container(CONTAINER_PREFIX)
    image = run(["docker", "inspect", "-f", "{{.Config.Image}}", live]).strip()
    name = f"lab115-restore-check-{database}"
    subprocess.run(["docker", "rm", "-f", name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    # No network: the copy only needs to start and answer psql inside its own container.
    run(["docker", "run", "-d", "--rm", "--network", "none", "--name", name,
         "-e", f"POSTGRES_PASSWORD={secrets.token_hex(16)}", image])
    try:
        # Over TCP: during first-start setup Postgres listens on its socket only, so this waits
        # for the real server rather than the setup one.
        for _ in range(60):
            if subprocess.run(["docker", "exec", name, "pg_isready", "-h", "127.0.0.1", "-U", "postgres"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0:
                break
            time.sleep(1)
        else:
            raise Failure("throwaway Postgres did not start")
        # Roles first, then the database owned by its role, as a real restore would. Errors in the
        # roles are expected and harmless here (`postgres` already exists); a missing role still
        # fails pg_restore below.
        subprocess.run(["docker", "exec", "-i", name, "psql", "-q", "-U", "postgres", "-d", "postgres"],
                       input=roles, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        run(["docker", "exec", name, "psql", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "postgres",
             "-c", f"CREATE DATABASE {database} OWNER {database}"])
        subprocess.run(["docker", "exec", "-i", name, "pg_restore", "-U", "postgres", "-d", database, "--exit-on-error"],
                       input=archive, check=True, timeout=1800)
        restored, current = row_counts(name, database), row_counts(live, database)
    finally:
        subprocess.run(["docker", "stop", name], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    if set(restored) != set(current):
        raise Failure(f"tables differ: only in backup {sorted(set(restored) - set(current))}, only live {sorted(set(current) - set(restored))}")
    restored_rows, live_rows = sum(restored.values()), sum(current.values())
    if live_rows and restored_rows < live_rows * MIN_ROW_SHARE:
        raise Failure(f"backup has {restored_rows} rows, live has {live_rows}")
    return (f"{database}: {key}（{age.seconds // 60} 分钟前，{size} 字节）恢复成功，"
            f"{len(restored)} 张表，{restored_rows} 行（线上 {live_rows} 行）")


def command_check() -> None:
    lines, failed = [], False
    with tempfile.TemporaryDirectory(prefix="lab115-backup-check-") as tmp:
        for database in DATABASES:
            try:
                lines.append(check_restore(database, Path(tmp)))
            except Exception as error:
                failed = True
                lines.append(f"{database}: 失败：{error}")
            log(lines[-1])
    mail("lab115 备份检查：" + ("失败" if failed else "通过"),
         "每周从 R2 取最新的备份，恢复到临时数据库，再和线上比对表和行数。\n\n" + "\n".join(lines)
         + "\n\n没按时收到这封邮件，说明备份或检查停了：sudo systemctl list-timers 'lab115-*'")
    if failed:
        sys.exit(1)


# ── list / fetch ─────────────────────────────────────────────────────


def command_list() -> None:
    for key, modified, size in list_backups():
        print(f"{modified:%Y-%m-%d %H:%M} UTC  {size:>10}  {key}")


def command_fetch(key: str) -> None:
    with tempfile.TemporaryDirectory(prefix="lab115-backup-fetch-") as tmp:
        workdir = Path(tmp)
        encrypted, bundle = workdir / "backup.gpg", workdir / "backup.tar"
        encrypted.write_bytes(r2("GET", key))
        gpg(["--decrypt"], encrypted, bundle, workdir)
        sys.stdout.buffer.write(bundle.read_bytes())


def main() -> None:
    command = sys.argv[1] if len(sys.argv) > 1 else ""
    try:
        if command == "backup":
            command_backup()
        elif command == "check":
            command_check()
        elif command == "list":
            command_list()
        elif command == "fetch" and len(sys.argv) == 3:
            command_fetch(sys.argv[2])
        else:
            sys.exit("usage: lab115_backup.py backup | check | list | fetch <key>")
    except Failure as error:
        sys.exit(f"error: {error}")


if __name__ == "__main__":
    main()
