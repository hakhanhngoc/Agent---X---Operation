package vn.fpt.agentx.inventory.notification.controller;

import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import vn.fpt.agentx.auth.security.SecurityUtils;
import vn.fpt.agentx.common.dto.PageResponse;
import vn.fpt.agentx.inventory.notification.dto.InboxItemResponse;
import vn.fpt.agentx.inventory.notification.service.InboxService;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/notifications")
@RequiredArgsConstructor
public class InboxController {

    private final InboxService inboxService;

    @GetMapping("/inbox")
    @PreAuthorize("isAuthenticated()")
    public PageResponse<InboxItemResponse> list(Pageable pageable, HttpServletRequest req) {
        Long userId = SecurityUtils.currentUserId();
        String locale = req.getLocale() == null ? "vi" : req.getLocale().getLanguage();
        Pageable p = pageable.isUnpaged() ? PageRequest.of(0, 20) : pageable;
        Page<InboxItemResponse> page = inboxService.list(userId, p, locale);
        return PageResponse.from(page);
    }

    @GetMapping("/inbox/unread-count")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Long> unreadCount() {
        Long userId = SecurityUtils.currentUserId();
        return Map.of("count", inboxService.unreadCount(userId));
    }

    @PostMapping("/inbox/{deliveryId}/read")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Boolean> markRead(@PathVariable Long deliveryId) {
        inboxService.markRead(deliveryId, SecurityUtils.currentUserId());
        return Map.of("ok", true);
    }

    @PostMapping("/inbox/read-all")
    @PreAuthorize("isAuthenticated()")
    public Map<String, Integer> markAllRead() {
        return Map.of("updated", inboxService.markAllRead(SecurityUtils.currentUserId()));
    }
}
