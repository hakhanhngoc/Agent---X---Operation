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
    # Port nghe socket TCP (best-effort qua `ss -tlnp` + systemd MainPID).
    # Nếu detect được = đúng port instance đang chạy. Nếu không detect được mà
    # kind=DATABASE → fallback default port theo engine (5432/3306/...).
    # Phục vụ logic match-with-CMDB ở BE.
    port: int | None = None
    # Install path / exec path — Sprint B sẽ populate cho non-DATABASE app.
    # Để None ở Sprint A. Khi có, BE dùng kết hợp IP + port + install_path để
    # match ci_application.
    install_path: str | None = None
    # Container name — chỉ set khi kind=CONTAINER (Docker). Là field thứ 4
    # của match identity giúp phân biệt nhiều container cùng compose project
    # (cùng working_dir + cùng container port) khác tên (vd replica scale).
    container_name: str | None = None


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


# Default port theo engine — fallback khi không trích được port từ `ss -tlnp`.
# Dùng key là friendly name (như _LINUX_APPS) để map trực tiếp.
_DB_DEFAULT_PORTS: dict[str, int] = {
    "PostgreSQL": 5432,
    "MySQL": 3306,
    "MariaDB": 3306,
    "MongoDB": 27017,
    "Oracle Database": 1521,
    "Microsoft SQL Server": 1433,
}


def _parse_ss_listening(ss_output: str) -> dict[int, int]:
    """Parse output `ss -tlnp` → dict {pid: port}. Output mẫu:

        State  Recv-Q Send-Q  Local Address:Port   Peer Address:Port  Process
        LISTEN 0      4096    127.0.0.1:5432       0.0.0.0:*          users:(("postgres",pid=1234,fd=7))
        LISTEN 0      128     *:80                 *:*                users:(("nginx",pid=5678,fd=6))

    Trả về dict pid → port (cùng pid có thể listen nhiều port — lấy port đầu thấy).
    """
    out: dict[int, int] = {}
    for line in ss_output.splitlines():
        if "LISTEN" not in line:
            continue
        # Trích port từ Local Address — column 4 (sau LISTEN, Recv-Q, Send-Q).
        # Format: "host:port" hoặc "*:port" hoặc "[::]:port"
        addr_match = re.search(r":(\d+)\s+", line)
        if not addr_match:
            continue
        port = int(addr_match.group(1))
        # Trích pid từ Process column: users:(("name",pid=N,fd=M))
        pid_matches = re.findall(r"pid=(\d+)", line)
        for p in pid_matches:
            pid = int(p)
            out.setdefault(pid, port)
    return out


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

    # Snapshot listening ports 1 lần — dùng để match port của DB services qua PID.
    # `ss -tlnp` cần root mới thấy được pid; nếu không có root → ra `-` ở cột process.
    # Fallback: dùng default port per engine.
    ss_cr = await ssh.run_command("ss -tlnp 2>/dev/null", timeout=5)
    pid_to_port = _parse_ss_listening(ss_cr.stdout) if ss_cr.stdout else {}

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
                # Lấy MainPID 1 lần — dùng cho cả port lookup và install_path qua /proc/<pid>/exe.
                # Combined command: trả "{pid}|{exe_path}". Nếu PID = 0/null hoặc readlink fail
                # → field tương ứng để trống. Sprint B: port + install_path cho mọi kind.
                meta_cr = await ssh.run_command(
                    f'sh -c "P=$(systemctl show {svc}.service -p MainPID --value 2>/dev/null); '
                    f'echo \\"$P|$(readlink -f /proc/$P/exe 2>/dev/null)\\""', timeout=3
                )
                pid_val: int | None = None
                exe_path: str | None = None
                if meta_cr.stdout:
                    raw = meta_cr.stdout.strip().splitlines()[0] if meta_cr.stdout.strip() else ""
                    pid_str, _, exe = raw.partition("|")
                    if pid_str.isdigit() and int(pid_str) > 0:
                        pid_val = int(pid_str)
                    if exe.strip():
                        exe_path = exe.strip()

                # Port: ưu tiên ss-mapping qua PID (real port); fallback default cho DATABASE.
                if pid_val is not None and pid_val in pid_to_port:
                    app.port = pid_to_port[pid_val]
                elif kind == "DATABASE" and friendly in _DB_DEFAULT_PORTS:
                    app.port = _DB_DEFAULT_PORTS[friendly]

                # Install path: từ /proc/<pid>/exe (executable đang chạy thật).
                # Sprint B match strict yêu cầu non-null; nếu pid_val=null thì field null.
                if exe_path:
                    app.install_path = exe_path

                seen_friendly[friendly] = app
                break

    # Bonus: detect Docker containers (nếu Docker chạy → liệt kê image đang up).
    # `.Ports` trả 2 format:
    #   - Có publish: "0.0.0.0:8080->80/tcp, :::8080->80/tcp" (IPv4 + IPv6 cùng host port)
    #   - Chỉ expose: "80/tcp"
    # Dùng CONTAINER port (số trước /tcp|/udp) — đây là port app thực sự listen bên trong
    # container, ổn định kể cả khi host_port mapping đổi giữa các lần restart.
    # install_path: ưu tiên label `com.docker.compose.project.working_dir` (đường dẫn
    # thư mục chứa docker-compose.yml — định danh đúng deployment); nếu không có
    # (container chạy `docker run` không qua compose) thì fallback `docker://<cname>`.
    if "Docker" in seen_friendly:
        dcr = await ssh.run_command(
            "docker ps --format "
            "'{{.Image}}|{{.Names}}|{{.Ports}}|{{.Label \"com.docker.compose.project.working_dir\"}}' "
            "2>/dev/null | head -20",
            timeout=5,
        )
        for line in dcr.stdout.splitlines():
            parts = line.strip().split("|", 3)  # max-split 3: ports trong field 3, working_dir trong field 4
            if len(parts) < 2:
                continue
            image, cname = parts[0], parts[1]
            ports_str = parts[2] if len(parts) >= 3 else ""
            working_dir = parts[3].strip() if len(parts) == 4 else ""
            # Image dạng "nginx:1.24" hoặc "postgres:16-alpine"
            img_name = image.split("/")[-1].split(":")[0]
            tag = image.split(":")[-1] if ":" in image else None
            friendly = f"Container: {img_name}"
            if friendly in seen_friendly:
                continue
            # Parse container port: số đứng ngay trước /tcp hoặc /udp.
            # Match đầu tiên đủ cho cả 2 format ("0.0.0.0:8080->80/tcp" và "80/tcp").
            container_port: int | None = None
            pm = re.search(r"(\d+)/(?:tcp|udp)", ports_str)
            if pm:
                try:
                    container_port = int(pm.group(1))
                except ValueError:
                    container_port = None
            # working_dir = "<no value>" khi label không tồn tại (Docker template render).
            install_path = working_dir if working_dir and working_dir != "<no value>" else f"docker://{cname}"
            seen_friendly[friendly] = DiscoveredApp(
                name=friendly,
                kind="CONTAINER",
                service_name=f"docker:{cname}",
                version=tag,
                description=f"Docker container '{cname}' ({image})",
                port=container_port,
                install_path=install_path,
                container_name=cname,
            )

    result.apps = list(seen_friendly.values())
    log.info("app_scan_done_linux", ip=ssh.server.ip, count=len(result.apps))
    return result


_WINDOWS_SCAN_SCRIPT = r"""$ErrorActionPreference = 'SilentlyContinue'
# Running services
Write-Output "###SERVICES###"
Get-Service -ErrorAction SilentlyContinue |
    Where-Object { $_.Status -eq 'Running' } |
    ForEach-Object { "$($_.Name)|$($_.DisplayName)" }
# Service → PID + ExecPath (PathName) map
Write-Output "###PIDS###"
Get-CimInstance -ClassName Win32_Service -ErrorAction SilentlyContinue |
    Where-Object { $_.State -eq 'Running' -and $_.ProcessId -gt 0 } |
    ForEach-Object { "$($_.Name)|$($_.ProcessId)|$($_.PathName)" }
# Listening TCP ports → PID map
Write-Output "###PORTS###"
Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue |
    ForEach-Object { "$($_.OwningProcess)|$($_.LocalPort)" }
"""


_WIN_EXE_RE = re.compile(r'^"([^"]+)"|^(\S+)')


def _parse_windows_pathname(raw: str) -> str | None:
    """Trích executable path từ Win32_Service.PathName.

    PathName mẫu:
      "C:\\Program Files\\nginx\\nginx.exe" -p ...
      C:\\Windows\\system32\\svchost.exe -k netsvcs
      "C:\\path\\with spaces\\app.exe" arg1 arg2

    Lấy phần đầu (quoted hoặc đến whitespace đầu tiên).
    """
    if not raw:
        return None
    m = _WIN_EXE_RE.match(raw.strip())
    if not m:
        return None
    return m.group(1) or m.group(2)


def _parse_windows_scan_output(
    output: str,
) -> tuple[list[str], dict[str, tuple[int, str | None]], dict[int, int]]:
    """Parse output 3-section. Trả tuple:
       (service_lines, svc_to_(pid, exe_path), pid_to_port).
    """
    sections: dict[str, list[str]] = {"###SERVICES###": [], "###PIDS###": [], "###PORTS###": []}
    current: str | None = None
    for line in output.splitlines():
        line = line.strip()
        if line in sections:
            current = line
            continue
        if current and line:
            sections[current].append(line)

    svc_to_meta: dict[str, tuple[int, str | None]] = {}
    for line in sections["###PIDS###"]:
        # Format: "name|pid|pathname-with-spaces-args"
        parts = line.split("|", 2)
        if len(parts) >= 2 and parts[1].isdigit():
            name = parts[0].lower()
            pid = int(parts[1])
            raw_path = parts[2] if len(parts) == 3 else ""
            svc_to_meta[name] = (pid, _parse_windows_pathname(raw_path))

    pid_to_port: dict[int, int] = {}
    for line in sections["###PORTS###"]:
        parts = line.split("|", 1)
        if len(parts) == 2 and parts[0].isdigit() and parts[1].isdigit():
            pid = int(parts[0])
            port = int(parts[1])
            pid_to_port.setdefault(pid, port)

    return sections["###SERVICES###"], svc_to_meta, pid_to_port


async def _scan_windows(ssh: AsyncSSHClient) -> AppScanResult:
    result = AppScanResult(server_ip=ssh.server.ip, os="windows")
    cr = await ssh.run_command(_WINDOWS_SCAN_SCRIPT, timeout=15)
    if cr.exit_code not in (0, -1):
        result.warnings.append(f"Get-Service failed: {cr.stderr[:120]}")
        return result

    service_lines, svc_to_meta, pid_to_port = _parse_windows_scan_output(cr.stdout)

    seen_friendly: dict[str, DiscoveredApp] = {}
    for line in service_lines:
        parts = line.strip().split("|", 1)
        if len(parts) != 2:
            continue
        name, display = parts
        haystack = f"{name} {display}".lower()
        for pattern, friendly, kind in _WINDOWS_APPS:
            if re.search(pattern, haystack, flags=re.IGNORECASE):
                if friendly in seen_friendly:
                    break
                app = DiscoveredApp(
                    name=friendly,
                    kind=kind,
                    service_name=name,
                    description=display if display != name else None,
                )
                meta = svc_to_meta.get(name.lower())
                if meta is not None:
                    pid, exe_path = meta
                    # Port: ưu tiên real port qua PID; fallback DB default per engine.
                    if pid in pid_to_port:
                        app.port = pid_to_port[pid]
                    elif kind == "DATABASE" and friendly in _DB_DEFAULT_PORTS:
                        app.port = _DB_DEFAULT_PORTS[friendly]
                    # Install path: từ Win32_Service.PathName (đã strip args/quotes).
                    if exe_path:
                        app.install_path = exe_path
                elif kind == "DATABASE" and friendly in _DB_DEFAULT_PORTS:
                    app.port = _DB_DEFAULT_PORTS[friendly]
                seen_friendly[friendly] = app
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
