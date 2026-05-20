package vn.fpt.agentx.inventory.dashboardv2.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.exception.BusinessException;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ForbiddenException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dashboardv2.dto.DashboardRequest;
import vn.fpt.agentx.inventory.dashboardv2.dto.DashboardResponse;
import vn.fpt.agentx.inventory.dashboardv2.dto.WidgetRequest;
import vn.fpt.agentx.inventory.dashboardv2.dto.WidgetResponse;
import vn.fpt.agentx.inventory.dashboardv2.entity.CustomDashboard;
import vn.fpt.agentx.inventory.dashboardv2.entity.DashboardWidget;
import vn.fpt.agentx.inventory.dashboardv2.repository.CustomDashboardRepository;
import vn.fpt.agentx.inventory.dashboardv2.repository.DashboardWidgetRepository;

import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CustomDashboardService {

    private final CustomDashboardRepository dashboardRepo;
    private final DashboardWidgetRepository widgetRepo;
    private final WidgetDataService widgetData;

    @Transactional(readOnly = true)
    public List<DashboardResponse> listVisible() {
        Long userId = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        if (userId == null) return List.of();
        return dashboardRepo.findVisibleTo(userId).stream()
                .map(DashboardResponse::summary)
                .toList();
    }

    @Transactional(readOnly = true)
    public DashboardResponse getById(Long id) {
        CustomDashboard d = readableOrThrow(id);
        List<WidgetResponse> widgets = widgetRepo.findByDashboardIdOrderByPositionAsc(d.getId())
                .stream().map(WidgetResponse::from).toList();
        return DashboardResponse.from(d, widgets);
    }

    @Transactional(readOnly = true)
    public Object widgetData(Long widgetId) {
        DashboardWidget w = widgetRepo.findById(widgetId)
                .orElseThrow(() -> ResourceNotFoundException.byId("widget", widgetId));
        // readable check
        readableOrThrow(w.getDashboardId());
        return widgetData.resolve(w);
    }

    @Transactional
    public DashboardResponse create(DashboardRequest req) {
        if (dashboardRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("dashboard.error.code_duplicate");
        }
        Long userId = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        boolean shared = Boolean.TRUE.equals(req.shared());
        if (shared && !SecurityUtils.hasPermission("dashboard.share") && !SecurityUtils.hasRole("ADMIN")) {
            throw new ForbiddenException("dashboard.error.share_forbidden");
        }
        CustomDashboard d = new CustomDashboard();
        d.setCode(req.code());
        d.setName(req.name());
        d.setDescription(req.description());
        d.setIsSystem(false);
        d.setOwnerId(shared ? null : userId);
        d.setSortOrder(req.sortOrder() == null ? 0 : req.sortOrder());
        d = dashboardRepo.save(d);
        applyWidgets(d.getId(), req.widgets());
        return getById(d.getId());
    }

    @Transactional
    public DashboardResponse update(Long id, DashboardRequest req) {
        CustomDashboard d = writableOrThrow(id);
        if (!d.getCode().equals(req.code()) && dashboardRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("dashboard.error.code_duplicate");
        }
        boolean shared = Boolean.TRUE.equals(req.shared());
        if (shared != (d.getOwnerId() == null)) {
            if (shared && !SecurityUtils.hasPermission("dashboard.share") && !SecurityUtils.hasRole("ADMIN")) {
                throw new ForbiddenException("dashboard.error.share_forbidden");
            }
            d.setOwnerId(shared ? null : SecurityUtils.currentUserId());
        }
        d.setCode(req.code());
        d.setName(req.name());
        d.setDescription(req.description());
        if (req.sortOrder() != null) d.setSortOrder(req.sortOrder());
        dashboardRepo.save(d);
        if (req.widgets() != null) {
            widgetRepo.deleteByDashboardId(d.getId());
            applyWidgets(d.getId(), req.widgets());
        }
        return getById(d.getId());
    }

    @Transactional
    public void softDelete(Long id) {
        CustomDashboard d = writableOrThrow(id);
        if (Boolean.TRUE.equals(d.getIsSystem())) {
            throw new BusinessException("dashboard.error.cannot_delete_system");
        }
        d.setDeletedAt(Instant.now());
        dashboardRepo.save(d);
    }

    // ---------- internal ----------

    private CustomDashboard readableOrThrow(Long id) {
        CustomDashboard d = dashboardRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("dashboard", id));
        Long me = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        if (Boolean.TRUE.equals(d.getIsSystem())) return d;
        if (d.getOwnerId() == null) return d;
        if (d.getOwnerId().equals(me)) return d;
        throw new ForbiddenException("dashboard.error.not_readable");
    }

    private CustomDashboard writableOrThrow(Long id) {
        CustomDashboard d = dashboardRepo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("dashboard", id));
        Long me = SecurityUtils.currentUserOpt().map(u -> u.getUserId()).orElse(null);
        boolean isAdmin = SecurityUtils.hasRole("ADMIN");
        if (Boolean.TRUE.equals(d.getIsSystem()) && !isAdmin
                && !SecurityUtils.hasPermission("dashboard.share")) {
            throw new ForbiddenException("dashboard.error.not_writable");
        }
        if (d.getOwnerId() == null && !isAdmin
                && !SecurityUtils.hasPermission("dashboard.share")) {
            throw new ForbiddenException("dashboard.error.not_writable");
        }
        if (d.getOwnerId() != null && !d.getOwnerId().equals(me) && !isAdmin) {
            throw new ForbiddenException("dashboard.error.not_writable");
        }
        return d;
    }

    private void applyWidgets(Long dashboardId, List<WidgetRequest> widgets) {
        if (widgets == null) return;
        int pos = 0;
        for (WidgetRequest w : widgets) {
            DashboardWidget dw = new DashboardWidget();
            dw.setDashboardId(dashboardId);
            dw.setWidgetType(w.widgetType());
            dw.setTitle(w.title());
            dw.setPosition(w.position() == null ? pos : w.position());
            dw.setCols(w.cols() == null ? 4 : w.cols());
            dw.setRows(w.rows() == null ? 2 : w.rows());
            dw.setConfig(w.config() == null ? new HashMap<>() : new HashMap<>(w.config()));
            widgetRepo.save(dw);
            pos++;
        }
    }

    @SuppressWarnings("unused")
    private Map<String, Object> safeMap(Map<String, Object> in) {
        return in == null ? new HashMap<>() : new HashMap<>(in);
    }
}
