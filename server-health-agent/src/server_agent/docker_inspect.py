"""Docker deep inspect — SSH vào server chạy nhiều docker commands, gom kết quả
structured để FE hiển thị trang "View detail" cho 1 Docker container.

Bao gồm 7 sections theo yêu cầu:
 1. System: docker version/info/system df + daemon status + daemon.json
 2. Container (1 cụ thể): inspect + logs + stats
 3. Images: list images + sizes
 4. Networks: ls + inspect (subnet/gateway/containers)
 5. Volumes: ls
 6. Security: SSH user / groups / docker socket perms
 7. Compose: parse labels com.docker.compose.* nếu container thuộc compose stack
"""

from __future__ import annotations

import json

import structlog
from pydantic import BaseModel

from .collector.ssh_client import AsyncSSHClient, SSHConnectError
from .models.input import ServerInput

log = structlog.get_logger(__name__)


# ---------- Models ----------

class DockerSystemInfo(BaseModel):
    daemon_running: bool = False
    docker_version: str | None = None
    api_version: str | None = None
    storage_driver: str | None = None
    cgroup_driver: str | None = None
    kernel_version: str | None = None
    operating_system: str | None = None
    server_arch: str | None = None
    total_containers: int | None = None
    running_containers: int | None = None
    paused_containers: int | None = None
    stopped_containers: int | None = None
    images_count: int | None = None
    daemon_config_json: str | None = None      # raw daemon.json content (truncated)
    df_summary: dict | None = None             # parsed `docker system df --format json`


class DockerImageInfo(BaseModel):
    id: str
    repository: str | None = None
    tag: str | None = None
    size: str | None = None
    created: str | None = None
    dangling: bool = False


class DockerNetworkInfo(BaseModel):
    id: str
    name: str
    driver: str
    scope: str
    subnet: str | None = None
    gateway: str | None = None
    container_count: int = 0
    container_ids: list[str] = []     # rút gọn 12 ký tự


class DockerVolumeInfo(BaseModel):
    name: str
    driver: str
    mountpoint: str | None = None


class DockerSecurityInfo(BaseModel):
    ssh_user: str | None = None
    user_groups: list[str] = []
    in_docker_group: bool = False
    socket_path: str = "/var/run/docker.sock"
    socket_perms: str | None = None            # raw `ls -la` line
    rootless: bool = False


class DockerPortBinding(BaseModel):
    container_port: str                         # vd "80/tcp"
    host_port: str | None = None
    host_ip: str | None = None


class DockerMount(BaseModel):
    type: str | None = None                     # bind / volume / tmpfs
    name: str | None = None                     # volume name (chỉ có với type="volume")
    source: str | None = None                   # với type=volume: mountpoint (vd /var/lib/docker/volumes/<name>/_data); với type=bind: host path
    destination: str | None = None
    mode: str | None = None
    rw: bool | None = None


class DockerContainerNetwork(BaseModel):
    name: str
    ip: str | None = None
    gateway: str | None = None
    mac: str | None = None


class DockerContainerDetail(BaseModel):
    id: str
    name: str
    image: str
    image_id: str | None = None
    status: str | None = None
    state: str | None = None                    # running / exited / paused...
    created: str | None = None
    started_at: str | None = None
    restart_policy: str | None = None
    restart_count: int | None = None
    ports: list[DockerPortBinding] = []
    mounts: list[DockerMount] = []
    networks: list[DockerContainerNetwork] = []
    env: list[str] = []                         # cap ở 30 entries
    labels: dict[str, str] = {}
    health_status: str | None = None
    cpu_limit_nano: int | None = None           # nano CPUs (1 CPU = 1e9)
    mem_limit_bytes: int | None = None
    cpu_usage_percent: float | None = None      # từ docker stats
    mem_usage_str: str | None = None            # vd "1.2GiB / 4GiB"
    recent_logs: list[str] = []                 # tail 30 dòng


class ComposeInfo(BaseModel):
    project_name: str | None = None
    service: str | None = None
    config_files: list[str] = []
    working_dir: str | None = None


class DockerDetailResult(BaseModel):
    server_ip: str
    system: DockerSystemInfo
    images: list[DockerImageInfo] = []
    networks: list[DockerNetworkInfo] = []
    volumes: list[DockerVolumeInfo] = []
    security: DockerSecurityInfo
    container: DockerContainerDetail | None = None
    compose: ComposeInfo | None = None
    warnings: list[str] = []


# ---------- Collectors ----------

async def _gather_system(ssh: AsyncSSHClient, warnings: list[str]) -> DockerSystemInfo:
    sysinfo = DockerSystemInfo()
    cmds = [
        "systemctl is-active docker 2>/dev/null || echo unknown",
        "docker info --format '{{json .}}' 2>/dev/null",
        "docker version --format '{{json .}}' 2>/dev/null",
        "docker system df --format '{{json .}}' 2>/dev/null",
        "cat /etc/docker/daemon.json 2>/dev/null",
    ]
    results = await ssh.run_commands_parallel(cmds, timeout=10)
    daemon_status, info_json, ver_json, df_json, daemon_cfg = results

    sysinfo.daemon_running = "active" in daemon_status.stdout.lower()

    try:
        info = json.loads(info_json.stdout) if info_json.stdout.strip() else {}
        sysinfo.docker_version = info.get("ServerVersion")
        sysinfo.storage_driver = info.get("Driver")
        sysinfo.cgroup_driver = info.get("CgroupDriver")
        sysinfo.kernel_version = info.get("KernelVersion")
        sysinfo.operating_system = info.get("OperatingSystem")
        sysinfo.server_arch = info.get("Architecture")
        sysinfo.total_containers = info.get("Containers")
        sysinfo.running_containers = info.get("ContainersRunning")
        sysinfo.paused_containers = info.get("ContainersPaused")
        sysinfo.stopped_containers = info.get("ContainersStopped")
        sysinfo.images_count = info.get("Images")
    except (json.JSONDecodeError, AttributeError) as e:
        warnings.append(f"parse docker info: {e}")

    try:
        ver = json.loads(ver_json.stdout) if ver_json.stdout.strip() else {}
        sysinfo.api_version = (ver.get("Client") or {}).get("ApiVersion")
    except (json.JSONDecodeError, AttributeError):
        pass

    try:
        if df_json.stdout.strip():
            # df --format json trả 1 row JSON per category trên nhiều dòng — gom lại.
            df_lines = [json.loads(ln) for ln in df_json.stdout.splitlines() if ln.strip()]
            if df_lines:
                sysinfo.df_summary = {"rows": df_lines}
    except json.JSONDecodeError:
        pass

    if daemon_cfg.stdout.strip():
        sysinfo.daemon_config_json = daemon_cfg.stdout.strip()[:4000]

    return sysinfo


async def _gather_images(ssh: AsyncSSHClient, limit: int = 50) -> list[DockerImageInfo]:
    cmd = f"docker images --format '{{{{json .}}}}' 2>/dev/null | head -{limit}"
    cr = await ssh.run_command(cmd, timeout=10)
    imgs: list[DockerImageInfo] = []
    for line in cr.stdout.splitlines():
        try:
            row = json.loads(line)
            repo = row.get("Repository")
            tag = row.get("Tag")
            imgs.append(DockerImageInfo(
                id=(row.get("ID") or "")[:12],
                repository=repo,
                tag=tag,
                size=row.get("Size"),
                created=row.get("CreatedSince"),
                dangling=(repo == "<none>" or tag == "<none>"),
            ))
        except json.JSONDecodeError:
            continue
    return imgs


async def _gather_networks(ssh: AsyncSSHClient) -> list[DockerNetworkInfo]:
    ls_cr = await ssh.run_command("docker network ls --format '{{json .}}' 2>/dev/null", timeout=8)
    ids: list[str] = []
    for line in ls_cr.stdout.splitlines():
        try:
            row = json.loads(line)
            nid = row.get("ID")
            if nid:
                ids.append(nid)
        except json.JSONDecodeError:
            continue

    if not ids:
        return []

    # `docker network inspect <id>...` trả 1 JSON ARRAY chứa tất cả objects.
    ins_cr = await ssh.run_command(
        "docker network inspect " + " ".join(ids) + " 2>/dev/null",
        timeout=10,
    )
    nets: list[DockerNetworkInfo] = []
    try:
        arr = json.loads(ins_cr.stdout) if ins_cr.stdout.strip() else []
    except json.JSONDecodeError:
        return nets
    for row in arr:
        ipam_cfg = ((row.get("IPAM") or {}).get("Config") or [])
        subnet = ipam_cfg[0].get("Subnet") if ipam_cfg else None
        gateway = ipam_cfg[0].get("Gateway") if ipam_cfg else None
        containers = row.get("Containers") or {}
        nets.append(DockerNetworkInfo(
            id=(row.get("Id") or "")[:12],
            name=row.get("Name") or "",
            driver=row.get("Driver") or "",
            scope=row.get("Scope") or "",
            subnet=subnet,
            gateway=gateway,
            container_count=len(containers),
            container_ids=[k[:12] for k in list(containers.keys())[:10]],
        ))
    return nets


async def _gather_volumes(ssh: AsyncSSHClient) -> list[DockerVolumeInfo]:
    cr = await ssh.run_command("docker volume ls --format '{{json .}}' 2>/dev/null", timeout=8)
    vols: list[DockerVolumeInfo] = []
    for line in cr.stdout.splitlines():
        try:
            row = json.loads(line)
            vols.append(DockerVolumeInfo(
                name=row.get("Name") or "",
                driver=row.get("Driver") or "local",
                mountpoint=row.get("Mountpoint"),
            ))
        except json.JSONDecodeError:
            continue
    return vols


async def _gather_security(ssh: AsyncSSHClient) -> DockerSecurityInfo:
    cmds = [
        "whoami",
        "groups 2>/dev/null",
        "ls -la /var/run/docker.sock 2>/dev/null",
        "docker info --format '{{.SecurityOptions}}' 2>/dev/null",
    ]
    results = await ssh.run_commands_parallel(cmds, timeout=5)
    sec = DockerSecurityInfo()
    sec.ssh_user = (results[0].stdout.strip() or None)
    groups_str = results[1].stdout.strip()
    if groups_str:
        # `groups` output có thể là "user : group1 group2" hoặc "group1 group2"
        if ":" in groups_str:
            groups_str = groups_str.split(":", 1)[1]
        sec.user_groups = [g for g in groups_str.split() if g]
        sec.in_docker_group = "docker" in sec.user_groups
    sock_ls = results[2].stdout.strip()
    if sock_ls:
        sec.socket_perms = sock_ls.split("\n")[0]
    sec_opts = results[3].stdout.strip()
    sec.rootless = "rootless" in sec_opts.lower()
    return sec


async def _gather_container(
    ssh: AsyncSSHClient, name: str, warnings: list[str]
) -> DockerContainerDetail | None:
    # Sanitize name — chỉ cho phép ký tự hợp lệ container name
    safe = "".join(c for c in name if c.isalnum() or c in "_.-")
    if not safe:
        warnings.append(f"invalid container name: {name!r}")
        return None

    cmds = [
        f"docker inspect {safe} --format '{{{{json .}}}}' 2>/dev/null",
        f"docker logs --tail 30 --timestamps {safe} 2>&1 | tail -30",
        f"docker stats --no-stream --format '{{{{json .}}}}' {safe} 2>/dev/null",
    ]
    results = await ssh.run_commands_parallel(cmds, timeout=10)
    inspect, logs, stats = results

    try:
        ins = json.loads(inspect.stdout) if inspect.stdout.strip() else None
    except json.JSONDecodeError as e:
        warnings.append(f"parse inspect: {e}")
        return None
    if not ins:
        return None

    state = ins.get("State") or {}
    config = ins.get("Config") or {}
    host_cfg = ins.get("HostConfig") or {}
    net_settings = ins.get("NetworkSettings") or {}

    # Ports: NetworkSettings.Ports = {"80/tcp": [{"HostIp": "0.0.0.0", "HostPort": "8080"}]}
    ports: list[DockerPortBinding] = []
    for cport, bindings in (net_settings.get("Ports") or {}).items():
        if bindings:
            for b in bindings:
                ports.append(DockerPortBinding(
                    container_port=cport,
                    host_port=b.get("HostPort"),
                    host_ip=b.get("HostIp"),
                ))
        else:
            ports.append(DockerPortBinding(container_port=cport))

    mounts: list[DockerMount] = []
    for m in (ins.get("Mounts") or []):
        mounts.append(DockerMount(
            type=m.get("Type"),
            name=m.get("Name"),
            source=m.get("Source"),
            destination=m.get("Destination"),
            mode=m.get("Mode"),
            rw=m.get("RW"),
        ))

    networks: list[DockerContainerNetwork] = []
    for net_name, net_cfg in (net_settings.get("Networks") or {}).items():
        networks.append(DockerContainerNetwork(
            name=net_name,
            ip=net_cfg.get("IPAddress"),
            gateway=net_cfg.get("Gateway"),
            mac=net_cfg.get("MacAddress"),
        ))

    env = (config.get("Env") or [])[:30]
    labels = config.get("Labels") or {}
    rp = ((host_cfg.get("RestartPolicy") or {}).get("Name") or None)
    rc = state.get("RestartCount")

    # Resource limits
    cpu_nano = host_cfg.get("NanoCpus")
    mem_bytes = host_cfg.get("Memory")

    # docker stats
    cpu_pct: float | None = None
    mem_str: str | None = None
    try:
        if stats.stdout.strip():
            st = json.loads(stats.stdout)
            cpu_str = (st.get("CPUPerc") or "").rstrip("%")
            cpu_pct = float(cpu_str) if cpu_str else None
            mem_str = st.get("MemUsage")
    except (json.JSONDecodeError, ValueError):
        pass

    detail = DockerContainerDetail(
        id=(ins.get("Id") or "")[:12],
        name=(ins.get("Name") or "").lstrip("/"),
        image=config.get("Image") or "",
        image_id=ins.get("Image"),
        status=state.get("Status"),
        state="running" if state.get("Running") else (state.get("Status") or "unknown"),
        created=ins.get("Created"),
        started_at=state.get("StartedAt"),
        restart_policy=rp,
        restart_count=rc if isinstance(rc, int) else None,
        ports=ports,
        mounts=mounts,
        networks=networks,
        env=env,
        labels=labels,
        health_status=((state.get("Health") or {}).get("Status")),
        cpu_limit_nano=cpu_nano if isinstance(cpu_nano, int) and cpu_nano else None,
        mem_limit_bytes=mem_bytes if isinstance(mem_bytes, int) and mem_bytes else None,
        cpu_usage_percent=cpu_pct,
        mem_usage_str=mem_str,
    )

    if logs.stdout:
        detail.recent_logs = [ln for ln in logs.stdout.splitlines() if ln.strip()][:30]

    return detail


def _extract_compose(labels: dict[str, str]) -> ComposeInfo | None:
    project = labels.get("com.docker.compose.project")
    service = labels.get("com.docker.compose.service")
    cfg_files_str = labels.get("com.docker.compose.project.config_files") or ""
    cwd = labels.get("com.docker.compose.project.working_dir")
    if not (project or service):
        return None
    return ComposeInfo(
        project_name=project,
        service=service,
        config_files=[f.strip() for f in cfg_files_str.split(",") if f.strip()],
        working_dir=cwd,
    )


async def docker_detail(
    server: ServerInput, container_name: str | None = None
) -> DockerDetailResult:
    """SSH vào server, gom toàn bộ thông tin Docker. Optional `container_name` để
    inspect 1 container cụ thể (kèm logs/stats/compose labels).
    """
    warnings: list[str] = []
    async with AsyncSSHClient(server, command_timeout=15, connect_retries=2) as ssh:
        # Banner check optional — Docker chủ yếu Linux. Windows Docker thường dùng
        # với WSL2 hoặc Windows container — vẫn dùng `docker` CLI giống nhau.
        sysinfo = await _gather_system(ssh, warnings)
        images = await _gather_images(ssh)
        networks = await _gather_networks(ssh)
        volumes = await _gather_volumes(ssh)
        security = await _gather_security(ssh)

        container = None
        compose = None
        if container_name:
            container = await _gather_container(ssh, container_name, warnings)
            if container:
                compose = _extract_compose(container.labels)

    result = DockerDetailResult(
        server_ip=server.ip,
        system=sysinfo,
        images=images,
        networks=networks,
        volumes=volumes,
        security=security,
        container=container,
        compose=compose,
        warnings=warnings,
    )
    log.info(
        "docker_detail_done",
        ip=server.ip,
        container=container_name,
        images=len(images),
        networks=len(networks),
        volumes=len(volumes),
    )
    return result


__all__ = ["DockerDetailResult", "docker_detail", "SSHConnectError"]
