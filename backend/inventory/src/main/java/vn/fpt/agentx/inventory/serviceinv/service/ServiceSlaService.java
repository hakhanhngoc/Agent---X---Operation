package vn.fpt.agentx.inventory.serviceinv.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.inventory.serviceinv.dto.ServiceSlaHistoryResponse;
import vn.fpt.agentx.inventory.serviceinv.repository.ServiceSlaHistoryRepository;

import java.util.List;

/**
 * SLA tracking — pilot dừng ở read-only. Daily roll-up job sẽ thêm ở phase 10
 * (tính uptime từ CI health snapshot history × link weight × period).
 *
 * Endpoint GET trả empty list nếu chưa có row → FE hiển thị "Chưa có dữ liệu".
 */
@Service
@RequiredArgsConstructor
public class ServiceSlaService {

    private final ServiceSlaHistoryRepository repo;

    @Transactional(readOnly = true)
    public List<ServiceSlaHistoryResponse> getHistory(Long serviceId) {
        return repo.findAllByServiceIdOrderByPeriodStartDesc(serviceId).stream()
                .map(ServiceSlaHistoryResponse::from)
                .toList();
    }
}
