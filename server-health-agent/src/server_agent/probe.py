"""Inventory probe — SSH vào server, thu thập thông tin cấu hình để fill form CMDB.

Khác `collector` (chạy nhiều lệnh cho health check + cần sudo), probe chạy nhanh
với các lệnh non-privileged để lấy: hostname, FQDN, OS, CPU cores, RAM, disk total,
manufacturer/model/serial, MAC address, IP public, server type.

Tất cả lệnh gộp vào MỘT shell script chạy trên 1 SSH channel — tránh đụng
OpenSSH MaxSessions (mặc định 10) khi probe nhiều thông tin.

Mục đích: phục vụ button "Lấy cấu hình tự động" trên form khai báo Server inventory.
"""

from __future__ import annotations

import re

import structlog
from pydantic import BaseModel

from .collector.ssh_client import AsyncSSHClient, SSHConnectError
from .models.input import ServerInput

log = structlog.get_logger(__name__)


# Marker phân tách output của từng "lệnh" trong script. Dùng chuỗi khó đụng độ
# với output thật (không dùng `===`/`---` vì hay xuất hiện trong help text).
_M = "@@AGX_PROBE@@"


# Helper: emit marker dòng riêng (newline trước + sau) — tránh dính output curl
# không kết thúc bằng \n vào marker → parser miss.
def _marker(key: str) -> str:
    # Dùng printf để guarantee newline-before-marker dù command trước không xuống dòng.
    return f"printf '\\n{_M}{key}\\n'"


# Script duy nhất chạy hết các check. Mỗi block kết thúc bằng marker để parse.
PROBE_SCRIPT_LINUX = "\n".join([
    "set +e",
    _marker("hostname"),
    "hostname",
    _marker("fqdn"),
    "hostname -f 2>/dev/null || hostname",
    _marker("os_release"),
    "cat /etc/os-release 2>/dev/null || cat /etc/redhat-release 2>/dev/null || true",
    _marker("kernel"),
    "uname -r 2>/dev/null || true",
    _marker("nproc"),
    "nproc 2>/dev/null || grep -c ^processor /proc/cpuinfo 2>/dev/null || true",
    _marker("mem_total_kb"),
    "awk '/^MemTotal:/{print $2}' /proc/meminfo 2>/dev/null || true",
    _marker("disk_total_kb"),
    "df -P --total / 2>/dev/null | awk '/^total/{print $2}' || df / 2>/dev/null | tail -1 | awk '{print $2}' || true",
    _marker("manufacturer"),
    "cat /sys/class/dmi/id/sys_vendor 2>/dev/null || true",
    _marker("model"),
    "cat /sys/class/dmi/id/product_name 2>/dev/null || true",
    _marker("serial"),
    # Serial chain — dùng ${VAR:-...} fallback theo EMPTY (không chỉ exit code) vì
    # cat trên file rỗng exit 0 không trigger ||. Cuối cùng fallback /etc/machine-id
    # (world-readable) với prefix để Python biết đánh dấu warning.
    "s=$(cat /sys/class/dmi/id/product_serial 2>/dev/null)",
    "s=${s:-$(sudo -n cat /sys/class/dmi/id/product_serial 2>/dev/null)}",
    "s=${s:-$(sudo -n dmidecode -s system-serial-number 2>/dev/null)}",
    "s=${s:-$(cat /sys/class/dmi/id/board_serial 2>/dev/null)}",
    "s=${s:-$(sudo -n cat /sys/class/dmi/id/board_serial 2>/dev/null)}",
    "s=${s:-$(cat /sys/class/dmi/id/product_uuid 2>/dev/null)}",
    "s=${s:-$(sudo -n cat /sys/class/dmi/id/product_uuid 2>/dev/null)}",
    'if [ -z "$s" ] && [ -r /etc/machine-id ]; then',
    '  s="MACHINE_ID:$(cat /etc/machine-id 2>/dev/null)"',
    "fi",
    'echo "$s"',
    _marker("primary_mac"),
    "iface=$(ip route show default 2>/dev/null | awk '{print $5; exit}')",
    'if [ -z "$iface" ] || [ ! -f /sys/class/net/$iface/address ]; then',
    "  iface=$(ls /sys/class/net 2>/dev/null | grep -Ev '^(lo|docker|br-|veth|tun|tap|virbr|cni|flannel)' | head -1)",
    "fi",
    '[ -n "$iface" ] && cat /sys/class/net/$iface/address 2>/dev/null || true',
    _marker("virt_type"),
    "t=$(systemd-detect-virt 2>/dev/null)",
    'if [ -z "$t" ]; then',
    "  if grep -qE 'docker|lxc|kubepods|containerd' /proc/1/cgroup 2>/dev/null; then t=docker;",
    "  elif dmidecode -s system-product-name 2>/dev/null | grep -qiE 'virtual|vmware|kvm|qemu|xen'; then t=vmware;",
    "  else t=none; fi",
    "fi",
    'echo "$t"',
    _marker("ip_public"),
    "curl -s --max-time 3 -4 https://ifconfig.me 2>/dev/null \\",
    "  || curl -s --max-time 3 -4 https://ipinfo.io/ip 2>/dev/null \\",
    "  || curl -s --max-time 3 -4 https://api.ipify.org 2>/dev/null \\",
    "  || true",
    _marker("END"),
])


# Windows PowerShell variant — emit cùng marker format `@@AGX_PROBE@@<key>` để
# parser block-based dùng chung cho cả 2. Chạy trên OpenSSH for Windows với
# DefaultShell = powershell.exe (5.1+ trở lên — Windows Server 2019/2022/2025).
#
# Note: dùng Write-Output (= bare expression) để xuống dòng tự động. Mỗi block
# kết thúc tự nhiên bằng newline → marker tiếp theo nằm trên dòng riêng.
PROBE_SCRIPT_WINDOWS = r"""$ErrorActionPreference = 'SilentlyContinue'

function _M($k) { "@@AGX_PROBE@@$k" }

_M 'hostname'
$env:COMPUTERNAME

_M 'fqdn'
try { ([System.Net.Dns]::GetHostByName($env:COMPUTERNAME)).HostName } catch { $env:COMPUTERNAME }

_M 'os_release'
$os = Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue
if ($os) { "NAME=`"$($os.Caption)`""; "VERSION_ID=`"$($os.Version)`"" }

_M 'kernel'
if ($os) { $os.Version }

_M 'nproc'
$cs = Get-CimInstance Win32_ComputerSystem -ErrorAction SilentlyContinue
if ($cs) { $cs.NumberOfLogicalProcessors }

_M 'mem_total_kb'
if ($cs) { [int64]($cs.TotalPhysicalMemory / 1024) }

_M 'disk_total_kb'
$diskSum = (Get-CimInstance Win32_LogicalDisk -Filter "DriveType=3" -ErrorAction SilentlyContinue | Measure-Object Size -Sum).Sum
if ($diskSum) { [int64]($diskSum / 1024) }

_M 'manufacturer'
if ($cs) { $cs.Manufacturer }

_M 'model'
if ($cs) { $cs.Model }

_M 'serial'
$bios = Get-CimInstance Win32_BIOS -ErrorAction SilentlyContinue
$serial = if ($bios) { $bios.SerialNumber } else { $null }
if (-not $serial -or $serial -eq 'To Be Filled By O.E.M.' -or $serial -eq 'System Serial Number') {
    $csp = Get-CimInstance Win32_ComputerSystemProduct -ErrorAction SilentlyContinue
    if ($csp -and $csp.UUID) { $serial = $csp.UUID }
}
if ($serial) { $serial }

_M 'primary_mac'
$nic = Get-NetAdapter -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Up' -and $_.MacAddress } | Select-Object -First 1
if ($nic) { $nic.MacAddress.ToLower().Replace('-', ':') }

_M 'ip_public'
# Dùng path /ip để force plain text — ifconfig.me serve HTML khi UA là PowerShell.
# Validate dạng IPv4 trên client để khỏi nuốt error page nếu request gặp captive portal.
$ipPub = ''
foreach ($url in 'https://api.ipify.org','https://ifconfig.me/ip','https://ipinfo.io/ip') {
    try {
        $r = (Invoke-WebRequest -Uri $url -TimeoutSec 4 -UseBasicParsing).Content.Trim()
        if ($r -match '^\d{1,3}(\.\d{1,3}){3}$') { $ipPub = $r; break }
    } catch { }
}
$ipPub

_M 'virt_type'
$virt = 'none'
if ($cs) {
    $mfr = "$($cs.Manufacturer)"
    $mdl = "$($cs.Model)"
    if ($mfr -match 'VMware')        { $virt = 'vmware' }
    elseif ($mfr -match 'innotek|VirtualBox') { $virt = 'oracle' }
    elseif ($mfr -match 'QEMU|KVM')  { $virt = 'kvm' }
    elseif ($mfr -match 'Xen')       { $virt = 'xen' }
    elseif ($mfr -match 'OpenStack') { $virt = 'kvm' }   # OpenStack Nova = KVM under the hood
    elseif ($mdl -match 'OpenStack|Nova') { $virt = 'kvm' }
    elseif ($mdl -match 'Virtual Machine') { $virt = 'microsoft' }
    elseif ($mdl -match 'Virtual|VM')      { $virt = 'vm' }
}
$virt

_M 'END'
"""


class ServerProbeResult(BaseModel):
    """Kết quả probe — các field optional vì có lệnh có thể fail trên server cụ thể.

    Frontend chỉ điền vào input nào còn trống — không overwrite giá trị user đã nhập.
    """

    hostname: str | None = None
    fqdn: str | None = None
    os_name: str | None = None       # ví dụ "Ubuntu" / "Rocky Linux"
    os_version: str | None = None    # ví dụ "22.04" / "9.4"
    cpu_cores: int | None = None
    ram_gb: int | None = None
    disk_total_gb: int | None = None
    manufacturer: str | None = None
    model: str | None = None
    serial_number: str | None = None
    mac_address: str | None = None
    ip_public: str | None = None     # IP egress (NAT gateway) nhìn từ server
    server_type: str | None = None   # PHYSICAL / VM / CONTAINER_HOST
    warnings: list[str] = []         # lệnh fail nhẹ (ví dụ dmidecode không quyền)


def _parse_blocks(output: str) -> dict[str, str]:
    """Tách output theo marker `@@AGX_PROBE@@<key>` → dict key → block stdout."""
    pattern = re.compile(rf"^{re.escape(_M)}(\w+)\s*$", re.MULTILINE)
    blocks: dict[str, str] = {}
    last_key: str | None = None
    last_pos = 0
    for m in pattern.finditer(output):
        if last_key is not None:
            blocks[last_key] = output[last_pos:m.start()].rstrip("\n").strip()
        last_key = m.group(1)
        last_pos = m.end()
    # Block cuối (trước marker END) — nếu marker cuối là END, dùng nó để cắt.
    if last_key is not None and last_key != "END":
        blocks[last_key] = output[last_pos:].rstrip("\n").strip()
    return blocks


def _parse_os_release(text: str) -> tuple[str | None, str | None]:
    """Trả về (NAME, VERSION_ID) từ /etc/os-release. Fallback redhat-release."""
    if not text:
        return None, None
    name = version = None
    for line in text.splitlines():
        line = line.strip()
        if line.startswith("NAME=") and name is None:
            name = line.partition("=")[2].strip().strip('"')
        elif line.startswith("VERSION_ID=") and version is None:
            version = line.partition("=")[2].strip().strip('"')
    if name is None:
        m = re.match(r"^(.+?)\s+release\s+(\S+)", text.strip())
        if m:
            name = m.group(1).strip()
            version = m.group(2).strip()
    return name, version


def _parse_int(text: str) -> int | None:
    if not text:
        return None
    m = re.search(r"\d+", text)
    return int(m.group(0)) if m else None


def _kb_to_gb(kb: int | None) -> int | None:
    if kb is None:
        return None
    return max(1, kb // (1024 * 1024))


def _clean(text: str) -> str | None:
    """Strip whitespace, trả về None nếu rỗng hoặc placeholder rác từ DMI."""
    if not text:
        return None
    s = text.strip()
    if not s:
        return None
    junk = {
        "to be filled by o.e.m.",
        "system manufacturer",
        "system product name",
        "system serial number",
        "default string",
        "not specified",
        "none",
        "n/a",
        "unknown",
    }
    if s.lower() in junk:
        return None
    return s


async def probe_server(server: ServerInput) -> ServerProbeResult:
    """SSH vào server, chạy tất cả probe trong 1 shell script, parse trả về kết quả.

    Dùng 1 SSH channel duy nhất → tránh OpenSSH MaxSessions limit khi probe
    nhiều thông tin.

    Raise SSHConnectError nếu không kết nối được — caller (HTTP layer) map sang
    503/422 phù hợp.
    """
    result = ServerProbeResult()

    async with AsyncSSHClient(server, command_timeout=20, connect_retries=2) as ssh:
        # Detect OS qua SSH server banner. OpenSSH for Windows trả về banner kiểu
        # "SSH-2.0-OpenSSH_for_Windows_X.X" — substring "Windows" là cờ rõ ràng.
        # Linux OpenSSH chỉ là "SSH-2.0-OpenSSH_X.X" → không match.
        banner = ""
        if ssh._conn is not None:
            banner = (ssh._conn.get_extra_info("server_version", "") or "")
        is_windows = "windows" in banner.lower()
        log.info("probe_os_detect", ip=server.ip, banner=banner, is_windows=is_windows)

        script = PROBE_SCRIPT_WINDOWS if is_windows else PROBE_SCRIPT_LINUX
        cr = await ssh.run_command(script, timeout=25)

    if cr.exit_code not in (0, -1):
        result.warnings.append(f"script_exit={cr.exit_code}: {cr.stderr.strip()[:160]}")

    blocks = _parse_blocks(cr.stdout)

    result.hostname = _clean(blocks.get("hostname", ""))
    fqdn = _clean(blocks.get("fqdn", ""))
    if fqdn and result.hostname and fqdn != result.hostname and "." in fqdn:
        result.fqdn = fqdn

    os_name, os_version = _parse_os_release(blocks.get("os_release", ""))
    result.os_name = _clean(os_name) if os_name else None
    result.os_version = _clean(os_version) if os_version else None
    if not result.os_version:
        kernel = _clean(blocks.get("kernel", ""))
        if kernel:
            result.os_version = kernel

    result.cpu_cores = _parse_int(blocks.get("nproc", ""))
    result.ram_gb = _kb_to_gb(_parse_int(blocks.get("mem_total_kb", "")))
    result.disk_total_gb = _kb_to_gb(_parse_int(blocks.get("disk_total_kb", "")))

    result.manufacturer = _clean(blocks.get("manufacturer", ""))
    result.model = _clean(blocks.get("model", ""))

    serial_raw = (blocks.get("serial", "") or "").strip()
    if serial_raw.startswith("MACHINE_ID:"):
        # Không đọc được BIOS serial → fallback /etc/machine-id (software UUID).
        # Đánh dấu rõ để user biết đây không phải hardware serial.
        mid = serial_raw[len("MACHINE_ID:"):].strip()
        if mid:
            result.serial_number = mid
            result.warnings.append(
                "Không đọc được BIOS serial (cần root hoặc NOPASSWD sudo). "
                "Đang dùng /etc/machine-id thay thế (UUID phần mềm, unique theo OS install)."
            )
    else:
        result.serial_number = _clean(serial_raw)

    mac = _clean(blocks.get("primary_mac", ""))
    if mac and re.fullmatch(r"([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}", mac) and mac != "00:00:00:00:00:00":
        result.mac_address = mac.lower()

    ip_pub = _clean(blocks.get("ip_public", ""))
    if ip_pub and re.fullmatch(r"\d{1,3}(\.\d{1,3}){3}", ip_pub):
        result.ip_public = ip_pub

    # Server type mapping. systemd-detect-virt strings:
    # https://www.freedesktop.org/software/systemd/man/systemd-detect-virt.html
    container_types = {
        "docker", "lxc", "lxc-libvirt", "openvz", "systemd-nspawn",
        "rkt", "podman", "wsl", "proot", "pouch",
    }
    virt = (blocks.get("virt_type", "") or "").strip().lower()
    if virt:
        if virt == "none":
            result.server_type = "PHYSICAL"
        elif virt in container_types:
            result.server_type = "CONTAINER_HOST"
        else:
            result.server_type = "VM"

    log.info(
        "probe_raw",
        ip=server.ip,
        **{f"raw_{k}": (v[:120] if v else "") for k, v in blocks.items()},
    )
    log.info(
        "probe_done",
        ip=server.ip,
        hostname=result.hostname,
        os=result.os_name,
        cpu=result.cpu_cores,
        ram_gb=result.ram_gb,
        disk_gb=result.disk_total_gb,
        mac=result.mac_address,
        ip_public=result.ip_public,
        server_type=result.server_type,
        warnings=len(result.warnings),
    )
    return result


__all__ = ["ServerProbeResult", "probe_server", "SSHConnectError"]
