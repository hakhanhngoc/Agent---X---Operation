"""Application scanner — SSH vào server, liệt kê các ứng dụng đang chạy.

Phục vụ feature "Tạo Application từ server đã có" trên FE: user chọn server,
agent scan ra danh sách app (nginx, mysql, postgres, redis, docker, jenkins,...),
user click "Tạo mới" để pre-fill form Application CI.

Logic:
- Detect OS qua SSH banner (Linux/Windows)
- Linux: systemctl list-units --type=service --state=running + match whitelist
- Windows: Get-Service Status=Running + match whitelist
- Mỗi match: trả về name + kind (WEB/DATABASE/CACHE/...) + version (best-effort)
"""

from __future__ import annotations

import re

import structlog
from pydantic import BaseModel

from .collector.ssh_client import AsyncSSHClient, SSHConnectError
from .models.input import ServerInput

log = structlog.get_logger(__name__)


class DiscoveredApp(BaseModel):
    """1 application phát hiện được trên server."""

    name: str                # vd "Nginx", "PostgreSQL", "Docker"
    kind: str                # WEB / DATABASE / CACHE / MESSAGING / CONTAINER / MIDDLEWARE / MONITORING / DEVOPS / OTHER
    service_name: str        # tên systemd service / Windows service (raw)
    version: str | None = None
    description: str | None = None


class AppScanResult(BaseModel):
    server_ip: str
    os: str                  # "linux" / "windows"
    apps: list[DiscoveredApp] = []
    warnings: list[str] = []


# Whitelist: (regex match service name) → (friendly name, kind, version_cmd hoặc None).
# version_cmd dùng cho Linux — chạy 1 lệnh ngắn, parse stdout.
_LINUX_APPS: list[tuple[str, str, str, str | None]] = [
    # pattern, friendly, kind, version_cmd
    (r"^nginx", "Nginx", "WEB", "nginx -v 2>&1"),
    (r"^apache2|^httpd", "Apache HTTP Server", "WEB", "apache2 -v 2>/dev/null || httpd -v 2>/dev/null"),
    (r"^lighttpd", "Lighttpd", "WEB", "lighttpd -v 2>/dev/null"),
    (r"^haproxy", "HAProxy", "WEB", "haproxy -v 2>/dev/null"),

    (r"^mysql|^mysqld", "MySQL", "DATABASE", "mysql --version 2>/dev/null"),
    (r"^mariadb", "MariaDB", "DATABASE", "mariadb --version 2>/dev/null || mysql --version 2>/dev/null"),
    (r"^postgresql|^postgres", "PostgreSQL", "DATABASE", "psql --version 2>/dev/null"),
    (r"^mongod", "MongoDB", "DATABASE", "mongod --version 2>/dev/null | head -1"),
    (r"^oracle|^ohasd|^dbora", "Oracle Database", "DATABASE", None),

    (r"^redis", "Redis", "CACHE", "redis-server --version 2>/dev/null"),
    (r"^memcached", "Memcached", "CACHE", "memcached --version 2>/dev/null"),

    (r"^elasticsearch", "Elasticsearch", "SEARCH", None),
    (r"^kibana", "Kibana", "MONITORING", None),
    (r"^logstash", "Logstash", "SEARCH", None),
    (r"^solr", "Apache Solr", "SEARCH", None),

    (r"^kafka", "Apache Kafka", "MESSAGING", None),
    (r"^rabbitmq", "RabbitMQ", "MESSAGING", "rabbitmqctl version 2>/dev/null"),
    (r"^activemq", "ActiveMQ", "MESSAGING", None),

    (r"^docker$|^dockerd", "Docker", "CONTAINER", "docker --version 2>/dev/null"),
    (r"^containerd", "containerd", "CONTAINER", "containerd --version 2>/dev/null"),
    (r"^kubelet", "Kubernetes (kubelet)", "CONTAINER", "kubelet --version 2>/dev/null"),
    (r"^k3s", "K3s", "CONTAINER", "k3s --version 2>/dev/null | head -1"),

    (r"^tomcat", "Apache Tomcat", "MIDDLEWARE", None),
    (r"^jboss|^wildfly", "JBoss/WildFly", "MIDDLEWARE", None),
    (r"^jetty", "Jetty", "MIDDLEWARE", None),

    (r"^jenkins", "Jenkins", "DEVOPS", None),
    (r"^gitlab", "GitLab", "DEVOPS", None),
    (r"^sonarqube", "SonarQube", "DEVOPS", None),
    (r"^nexus", "Sonatype Nexus", "DEVOPS", None),

    (r"^prometheus", "Prometheus", "MONITORING", None),
    (r"^grafana", "Grafana", "MONITORING", None),
    (r"^zabbix-server", "Zabbix Server", "MONITORING", None),
    (r"^zabbix-agent", "Zabbix Agent", "MONITORING", None),
    (r"^node_exporter", "Prometheus Node Exporter", "MONITORING", None),

    (r"^samba|^smbd", "Samba", "OTHER", "smbd --version 2>/dev/null"),
    (r"^bind|^named", "BIND DNS", "OTHER", "named -v 2>/dev/null"),
]

_WINDOWS_APPS: list[tuple[str, str, str]] = [
    # pattern (match DisplayName hoặc Name, case-insensitive), friendly, kind
    (r"nginx", "Nginx", "WEB"),
    (r"apache.*tomcat", "Apache Tomcat", "MIDDLEWARE"),
    (r"^apache\b", "Apache HTTP Server", "WEB"),
    (r"^iis|w3svc|world wide web", "IIS", "WEB"),
    (r"mysql", "MySQL", "DATABASE"),
    (r"mariadb", "MariaDB", "DATABASE"),
    (r"postgresql", "PostgreSQL", "DATABASE"),
    (r"mssql\b|sql server", "Microsoft SQL Server", "DATABASE"),
    (r"oracleservice", "Oracle Database", "DATABASE"),
    (r"mongodb", "MongoDB", "DATABASE"),
    (r"redis", "Redis", "CACHE"),
    (r"elasticsearch", "Elasticsearch", "SEARCH"),
    (r"rabbitmq", "RabbitMQ", "MESSAGING"),
    (r"docker", "Docker", "CONTAINER"),
    (r"jenkins", "Jenkins", "DEVOPS"),
    (r"grafana", "Grafana", "MONITORING"),
    (r"prometheus", "Prometheus", "MONITORING"),
    (r"zabbix agent", "Zabbix Agent", "MONITORING"),
]


def _strip_version(text: str) -> str | None:
    """Trích version số đầu tiên từ stdout vd 'nginx version: nginx/1.24.0' → '1.24.0'."""
    if not text:
        return None
    m = re.search(r"(\d+(?:\.\d+)+(?:[-_a-zA-Z0-9]*)?)", text)
    return m.group(1) if m else None


async def _scan_linux(ssh: AsyncSSHClient) -> AppScanResult:
    result = AppScanResult(server_ip=ssh.server.ip, os="linux")

    # Lấy danh sách systemd service đang active running, không header/legend.
    list_cmd = (
        "systemctl list-units --type=service --state=running "
        "--no-pager --no-legend 2>/dev/null | awk '{print $1}'"
    )
    cr = await ssh.run_command(list_cmd, timeout=10)
    if cr.exit_code not in (0, -1):
        result.warnings.append(f"systemctl list failed: {cr.stderr[:120]}")
        return result

    services = [s.strip() for s in cr.stdout.splitlines() if s.strip().endswith(".service")]
    services = [s[:-len(".service")] for s in services]  # bỏ đuôi .service

    # Match từng service với whitelist; nhiều service có thể trỏ chung 1 app
    # (vd "mysql@instance" + "mysql") → dedupe theo friendly name.
    seen_friendly: dict[str, DiscoveredApp] = {}
    for svc in services:
        for pattern, friendly, kind, version_cmd in _LINUX_APPS:
            if re.search(pattern, svc, flags=re.IGNORECASE):
                if friendly in seen_friendly:
                    break
                app = DiscoveredApp(name=friendly, kind=kind, service_name=svc)
                # Lấy version nếu có command
                if version_cmd:
                    vcr = await ssh.run_command(version_cmd, timeout=5)
                    if vcr.stdout:
                        v = _strip_version(vcr.stdout)
                        if v:
                            app.version = v
                seen_friendly[friendly] = app
                break

    # Bonus: detect Docker containers (nếu Docker chạy → liệt kê image đang up).
    if "Docker" in seen_friendly:
        dcr = await ssh.run_command(
            "docker ps --format '{{.Image}}|{{.Names}}' 2>/dev/null | head -20", timeout=5
        )
        for line in dcr.stdout.splitlines():
            parts = line.strip().split("|")
            if len(parts) != 2:
                continue
            image, cname = parts
            # Image dạng "nginx:1.24" hoặc "postgres:16-alpine"
            img_name = image.split("/")[-1].split(":")[0]
            tag = image.split(":")[-1] if ":" in image else None
            friendly = f"Container: {img_name}"
            if friendly in seen_friendly:
                continue
            seen_friendly[friendly] = DiscoveredApp(
                name=friendly,
                kind="CONTAINER",
                service_name=f"docker:{cname}",
                version=tag,
                description=f"Docker container '{cname}' ({image})",
            )

    result.apps = list(seen_friendly.values())
    log.info("app_scan_done_linux", ip=ssh.server.ip, count=len(result.apps))
    return result


_WINDOWS_SCAN_SCRIPT = r"""$ErrorActionPreference = 'SilentlyContinue'
Get-Service -ErrorAction SilentlyContinue |
    Where-Object { $_.Status -eq 'Running' } |
    ForEach-Object { "$($_.Name)|$($_.DisplayName)" }
"""


async def _scan_windows(ssh: AsyncSSHClient) -> AppScanResult:
    result = AppScanResult(server_ip=ssh.server.ip, os="windows")
    cr = await ssh.run_command(_WINDOWS_SCAN_SCRIPT, timeout=15)
    if cr.exit_code not in (0, -1):
        result.warnings.append(f"Get-Service failed: {cr.stderr[:120]}")
        return result

    seen_friendly: dict[str, DiscoveredApp] = {}
    for line in cr.stdout.splitlines():
        parts = line.strip().split("|", 1)
        if len(parts) != 2:
            continue
        name, display = parts
        haystack = f"{name} {display}".lower()
        for pattern, friendly, kind in _WINDOWS_APPS:
            if re.search(pattern, haystack, flags=re.IGNORECASE):
                if friendly in seen_friendly:
                    break
                seen_friendly[friendly] = DiscoveredApp(
                    name=friendly,
                    kind=kind,
                    service_name=name,
                    description=display if display != name else None,
                )
                break

    result.apps = list(seen_friendly.values())
    log.info("app_scan_done_windows", ip=ssh.server.ip, count=len(result.apps))
    return result


async def scan_apps(server: ServerInput) -> AppScanResult:
    """SSH vào server, scan ra danh sách app dựa OS detect.

    Raise SSHConnectError nếu connect fail.
    """
    async with AsyncSSHClient(server, command_timeout=15, connect_retries=2) as ssh:
        banner = ""
        if ssh._conn is not None:
            banner = (ssh._conn.get_extra_info("server_version", "") or "")
        is_windows = "windows" in banner.lower()
        log.info("app_scan_os_detect", ip=server.ip, banner=banner, is_windows=is_windows)

        if is_windows:
            return await _scan_windows(ssh)
        return await _scan_linux(ssh)


__all__ = ["DiscoveredApp", "AppScanResult", "scan_apps", "SSHConnectError"]
