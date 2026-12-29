# lab115 数据库备份

服务器（`mydev`）上那一个 Postgres（`docker-compose.data.yml`，Coolify 应用 `lab115-data`）里的五个库——`logto`（所有 lab115 账号）、`nakama`（survivors 存档和排行榜、lingo 多人）、`umami`（访问统计）、`lingo`（lingo 的学习进度）、`shardbay`（星际跑商的账号、船和行情）——每小时加密备份到 Cloudflare R2 的 `lab115-backup` 桶，每周自动恢复一次验证。不依赖 Coolify：跑在宿主机的 systemd 定时器里，Coolify 重建应用也不影响它。

## 怎么跑

- **每小时**（`lab115-backup.timer`）：在 Postgres 容器里逐个库 `pg_dump -Fc`（用超级用户 `postgres`，容器内走 socket 不要密码），用 `pg_restore --list` 确认档案能读，再加上服务器的角色（`pg_dumpall --globals-only`：每个库归同名角色所有，Logto 的表还授权给它自己建的角色，缺了恢复不了），打成 tar，用 gpg（AES256，口令）加密，传到 R2。
- **每周日 12:00 UTC**（`lab115-backup-check.timer`）：从 R2 取每个库最新的备份，解密，起一个和线上同镜像的临时 Postgres（不联网），先建角色、建库（归同名角色），再恢复，和线上逐表比行数（表要一样，行数不低于线上的 80%）。**不管成功失败都发邮件**，哪周没收到就说明停了。
- **邮件**：发到 `help@lab115.com`（Cloudflare 转发给维护者），发件人 `backup@lab115.com`，走 Resend。备份失败时第一次就发，持续失败每天再发一次，恢复了发一封。

## 保留多久

不删任何东西，靠固定的文件名轮流覆盖：

| 前缀 | 名字 | 留多久 |
|---|---|---|
| `hourly/<库>/` | `<日期奇偶>-<小时>.tar.gpg` | 两天，每小时一份 |
| `daily/<库>/` | `<几号>.tar.gpg` | 一个月，每天最后一份 |
| `monthly/<库>/` | `<月>.tar.gpg` | 一年，每月 1 号最后一份 |

一份全量约 8 MB（几乎都是 umami），全部存满约 800 MB，在 R2 免费额度（10 GB）以内。

## 密钥

| 在哪 | 内容 |
|---|---|
| 本机 `~/.config/secrets/cloudflare-r2.env` | `R2_ACCOUNT_ID`、`R2_ACCESS_KEY_ID`、`R2_SECRET_ACCESS_KEY`、`R2_BUCKET`（令牌只能读写这一个桶） |
| 本机 `~/.config/secrets/lab115-backup.env` | `BACKUP_PASSPHRASE`（加密口令）、`ALERT_TO` |
| 服务器 `/etc/lab115-backup/env`（root，600） | 上面两份合起来，加上从 daily 容器抄来的 `RESEND_API_KEY` |

**加密口令丢了，备份就打不开了。** 服务器坏掉时本机那份是唯一的副本，最好再存一份到密码管理器。daily 换了 Resend 密钥，要同步改服务器上这份，否则告警邮件发不出去（每周检查邮件不来就能发现）。

## 恢复

本机要先有 gpg（`brew install gnupg`）。脚本自己逐行读 `~/.config/secrets/` 里的两个文件，不用先 `source`（值里有 `|` 之类的字符时，`source` 会把它当命令执行、把密钥打出来）。

```bash
python3 infra/backup/lab115_backup.py list
```

```bash
python3 infra/backup/lab115_backup.py fetch daily/logto/10.tar.gpg > logto.tar && tar xf logto.tar
```

得到 `globals.sql`（角色）和 `database.dump`（库）。恢复到一个空的、同大版本的 Postgres（以超级用户 `postgres`）：先 `psql -U postgres -d postgres -f globals.sql`（「已存在」的报错可以忽略），再 `CREATE DATABASE logto OWNER logto`，再 `pg_restore -U postgres -d logto --exit-on-error database.dump`。恢复到线上时先停掉用这个库的服务（Coolify 应用 `lab115-platform` 里的 logto / nakama / umami），`DROP DATABASE` 后照上面重建，再启动。

## 装到服务器 / 更新

脚本只用 Python 3.8 标准库，加上宿主机的 docker 和 gpg。改了脚本或定时器后：

```bash
scp infra/backup/lab115_backup.py infra/backup/lab115-backup*.service infra/backup/lab115-backup*.timer mydev:/tmp/
```

```bash
ssh mydev 'sudo install -m 644 /tmp/lab115_backup.py /opt/lab115-backup/ && sudo install -m 644 /tmp/lab115-backup*.service /tmp/lab115-backup*.timer /etc/systemd/system/ && rm /tmp/lab115_backup.py /tmp/lab115-backup*.service /tmp/lab115-backup*.timer && sudo systemctl daemon-reload'
```

手动跑一次、看日志、看定时器：

```bash
ssh mydev 'sudo systemctl start lab115-backup.service; sudo journalctl -u lab115-backup.service -n 20 --no-pager -o cat; systemctl list-timers "lab115-*" --no-pager'
```

容器靠名字前缀 `postgres-<lab115-data 应用的 uuid>-` 找（脚本里的 `CONTAINER_PREFIX`），Coolify 每次部署换的时间戳后缀不影响；重建这个 Coolify 应用（uuid 变了）就要改这里。
