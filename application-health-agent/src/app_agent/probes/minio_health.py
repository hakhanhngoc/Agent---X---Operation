"""MINIO_HEALTH — kiểm tra MinIO qua 2 endpoint health chuẩn.

  - GET /minio/health/live    → 200 = process alive
  - GET /minio/health/cluster → 200 = quorum đủ; 503 = unhealthy

Config:
  - check_cluster (bool, default true) — single-node có thể tắt
  - prometheus_path (optional) — vd "/minio/v2/metrics/cluster" (lấy thêm metric nếu set)
  - prometheus_token (optional) — bearer token cho metrics endpoint
"""

from __future__ import annotations

import re

from .common import ProbeOutput, _conf_str, base_url, http_get, join_path
from ..models import Issue, ProfileSection


async def run(ctx) -> ProbeOutput:
    out = ProbeOutput()
    burl = base_url(ctx)
    if not burl:
        out.issues.append(
            Issue(severity="WARNING", category="CONFIG",
                  title="No URL/host configured",
                  message="MINIO_HEALTH cần URL hoặc host:port.")
        )
        out.score_delta = -100
        out.forced_status = "UNREACHABLE"
        return out

    cfg = ctx.config or {}
    check_cluster = bool(cfg.get("check_cluster", True))
    prom_path = _conf_str(cfg, "prometheus_path")
    prom_token = _conf_str(cfg, "prometheus_token")
    timeout = float(ctx.timeout_seconds or 10)

    # 1) /minio/health/live
    live_url = join_path(burl, "/minio/health/live")
    live_http, live_resp = await http_get(live_url, timeout)
    out.http_probe = live_http

    live_ok = (live_resp is not None and live_resp.status_code == 200)
    details_live = {"url": live_url, "status": live_http.status_code, "error": live_http.error}

    if not live_ok:
        out.issues.append(
            Issue(severity="CRITICAL", category="MINIO",
                  title="MinIO not live",
                  message=f"{live_url}: HTTP {live_http.status_code or '—'} {live_http.error or ''}")
        )
        out.score_delta -= 70
        out.forced_status = "UNREACHABLE" if live_http.error else None
        out.sections.append(ProfileSection(
            key="minio.live", label="MinIO live",
            ok=False, summary=f"HTTP {live_http.status_code or '—'}", details=details_live))
        return out

    out.sections.append(ProfileSection(
        key="minio.live", label="MinIO live",
        ok=True, summary=f"HTTP {live_resp.status_code}", details=details_live))

    # 2) /minio/health/cluster
    if check_cluster:
        cl_url = join_path(burl, "/minio/health/cluster")
        cl_http, cl_resp = await http_get(cl_url, timeout)
        cl_ok = cl_resp is not None and cl_resp.status_code == 200
        details_cl = {"url": cl_url, "status": cl_http.status_code, "error": cl_http.error}
        if cl_resp is not None:
            details_cl["x_minio_write_quorum"] = cl_resp.headers.get(
                "x-minio-write-quorum"
            )
            details_cl["x_minio_healing_drives"] = cl_resp.headers.get(
                "x-minio-healing-drives"
            )
        if not cl_ok:
            out.issues.append(
                Issue(severity="CRITICAL", category="MINIO",
                      title="Cluster not healthy (quorum)",
                      message=f"{cl_url}: HTTP {cl_http.status_code or '—'}")
            )
            out.score_delta -= 50
            out.sections.append(ProfileSection(
                key="minio.cluster", label="MinIO cluster quorum",
                ok=False, summary=f"HTTP {cl_http.status_code or '—'}", details=details_cl))
        else:
            out.sections.append(ProfileSection(
                key="minio.cluster", label="MinIO cluster quorum",
                ok=True, summary=f"HTTP {cl_resp.status_code}", details=details_cl))

    # 3) (Optional) Prometheus metrics — lấy disk_total / disk_free
    if prom_path:
        pm_url = join_path(burl, prom_path)
        pm_http, pm_resp = await http_get(pm_url, timeout, bearer=prom_token)
        if pm_resp is not None and pm_resp.status_code == 200:
            txt = pm_resp.text
            disk_total = _sum_metric(txt, "minio_node_disk_total_bytes")
            disk_free = _sum_metric(txt, "minio_node_disk_free_bytes")
            objects = _sum_metric(txt, "minio_cluster_usage_object_total")
            buckets = _sum_metric(txt, "minio_cluster_bucket_total")
            details_pm: dict = {"url": pm_url}
            ok_pm = True
            summary_parts: list[str] = []
            if disk_total and disk_total > 0:
                used_pct = 100 * (1 - (disk_free or 0) / disk_total)
                details_pm["disk_total_gb"] = round(disk_total / (1024 ** 3), 2)
                details_pm["disk_free_gb"] = round((disk_free or 0) / (1024 ** 3), 2)
                details_pm["disk_used_pct"] = round(used_pct, 2)
                summary_parts.append(f"disk used={used_pct:.1f}%")
                if used_pct >= 90:
                    out.issues.append(
                        Issue(severity="CRITICAL", category="MINIO",
                              title="Disk almost full",
                              message=f"{used_pct:.1f}% used")
                    )
                    out.score_delta -= 30
                    ok_pm = False
                elif used_pct >= 80:
                    out.issues.append(
                        Issue(severity="WARNING", category="MINIO",
                              title="High disk usage",
                              message=f"{used_pct:.1f}% used")
                    )
                    out.score_delta -= 10
                    ok_pm = False
            if objects is not None:
                details_pm["objects_total"] = int(objects)
                summary_parts.append(f"objects={int(objects)}")
            if buckets is not None:
                details_pm["buckets_total"] = int(buckets)
            out.sections.append(ProfileSection(
                key="minio.metrics", label="MinIO Prometheus metrics",
                ok=ok_pm,
                summary=" · ".join(summary_parts) if summary_parts else "OK",
                details=details_pm,
            ))
        else:
            out.sections.append(ProfileSection(
                key="minio.metrics", label="MinIO Prometheus metrics",
                ok=False,
                summary=f"HTTP {pm_http.status_code or '—'} {pm_http.error or ''}",
                details={"url": pm_url},
            ))
            out.score_delta -= 5

    return out


_NUM_RE = re.compile(r"\s+([0-9.eE+\-]+)\s*$")


def _sum_metric(text: str, name: str) -> float | None:
    """Sum tất cả sample của 1 metric name (bỏ qua labels)."""
    total: float | None = None
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if not line.startswith(name):
            continue
        # Có thể là "name value" hoặc "name{labels} value"
        next_ch = line[len(name):len(name) + 1]
        if next_ch not in (" ", "{"):
            continue
        m = _NUM_RE.search(line)
        if m:
            try:
                v = float(m.group(1))
                total = (total or 0.0) + v
            except ValueError:
                pass
    return total
