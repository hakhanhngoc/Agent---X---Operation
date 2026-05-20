# Backup & Restore drill

Tài liệu hướng dẫn backup/restore database Postgres của Agent-X. Yêu cầu cứng trong [docs/plan.md](../../docs/plan.md): restore từ backup hôm qua xong trong < 30 phút.

## Quy ước

- **Format**: `pg_dump --format=custom` (file `.dump`), nén mặc định level 6.
- **Tần suất**: full backup hàng ngày 03:00 UTC (cron host hoặc systemd timer). Có thể bổ sung incremental qua WAL archiving khi data > 10GB.
- **Retention**: 14 ngày local + 90 ngày offsite (rsync sang server backup riêng).
- **Verification**: checksum SHA-256 + smoke restore vào `agentx_restore_drill` mỗi Chủ Nhật.

## Backup

### Linux (production)
```bash
export PGHOST=localhost PGUSER=postgres PGPASSWORD=<pwd>
./scripts/backup/pg-backup.sh
```

### Windows (dev / portable Postgres)
```powershell
$env:PGPASSWORD = "postgres_dev_pwd"
./scripts/backup/pg-backup.ps1
```

## Restore drill

```bash
export PGHOST=localhost PGUSER=postgres PGPASSWORD=<pwd>
DB_NAME=agentx_restore_drill ./scripts/backup/pg-restore.sh ./backups/agentx_20260515T030000Z.dump
```

Script sẽ:
1. Verify checksum SHA-256 (skip nếu env `VERIFY_CHECKSUM=0`)
2. `DROP DATABASE IF EXISTS` + `CREATE DATABASE` đích
3. `pg_restore --exit-on-error --jobs=4` (parallel)
4. Smoke count rows: `users`, `ci`, `audit_log`

## Cron sample (Linux production)

```cron
# /etc/cron.d/agentx-backup
0 3 * * *  postgres  PGPASSWORD=$(cat /etc/agentx/db.pass) /opt/agentx/scripts/backup/pg-backup.sh >> /var/log/agentx-backup.log 2>&1
0 4 * * 0  postgres  PGPASSWORD=$(cat /etc/agentx/db.pass) /opt/agentx/scripts/backup/pg-restore.sh /var/backups/agentx/$(ls -1t /var/backups/agentx/agentx_*.dump | head -1) >> /var/log/agentx-restore-drill.log 2>&1
```

## Disaster recovery RTO/RPO

- **RPO**: ≤ 24h (daily backup) cho pilot. Sau pilot bổ sung WAL archiving để giảm xuống ≤ 15 phút.
- **RTO**: ≤ 30 phút cho DB ~5GB; thực tế đo qua restore drill hàng tuần.

## Off-site replication (sau pilot)

- `rsync --archive --delete /var/backups/agentx/ backup-server:/srv/agentx-offsite/`
- Hoặc S3-compatible (MinIO / Wasabi) qua `rclone` sau khi pháp lý duyệt.
