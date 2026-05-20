package vn.fpt.agentx.inventory.service;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.fpt.agentx.common.exception.DuplicateResourceException;
import vn.fpt.agentx.common.exception.ResourceNotFoundException;
import vn.fpt.agentx.inventory.dto.CiSearchFilter;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceCreateRequest;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceResponse;
import vn.fpt.agentx.inventory.dto.networkdevice.CiNetworkDeviceUpdateRequest;
import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiNetworkDevice;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.repository.CiNetworkDeviceRepository;
import vn.fpt.agentx.inventory.repository.CiRepository;
import vn.fpt.agentx.inventory.repository.CiSpecifications;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class CiNetworkDeviceService {

    private final CiNetworkDeviceRepository repo;
    private final CiRepository ciRepo;
    private final TagService tagService;

    @Transactional(readOnly = true)
    public Page<CiNetworkDeviceResponse> search(CiSearchFilter filter, Pageable pageable) {
        Specification<CiNetworkDevice> spec = CiSpecifications.all(
                CiSpecifications.<CiNetworkDevice>notDeleted(),
                CiSpecifications.<CiNetworkDevice>status(filter.statuses()),
                CiSpecifications.<CiNetworkDevice>environment(filter.environments()),
                CiSpecifications.<CiNetworkDevice>criticality(filter.criticality()),
                CiSpecifications.<CiNetworkDevice>ownedBy(filter.ownerId()),
                CiSpecifications.<CiNetworkDevice>tagNames(filter.tags()),
                CiSpecifications.<CiNetworkDevice>fullText(filter.q())
        );
        return repo.findAll(spec, pageable).map(CiNetworkDeviceResponse::from);
    }

    @Transactional(readOnly = true)
    public CiNetworkDeviceResponse getById(Long id) {
        return repo.findByIdAndDeletedAtIsNull(id)
                .map(CiNetworkDeviceResponse::from)
                .orElseThrow(() -> ResourceNotFoundException.byId("network-device", id));
    }

    @Transactional
    public CiNetworkDeviceResponse create(CiNetworkDeviceCreateRequest req) {
        if (ciRepo.existsByCodeAndDeletedAtIsNull(req.code())) {
            throw new DuplicateResourceException("ci.error.code_duplicate");
        }
        CiNetworkDevice e = new CiNetworkDevice();
        e.setCode(req.code());
        applyCommon(e, req.name(), req.description(), req.status(), req.environment(),
                req.businessCriticality(), req.technicalOwnerId(), req.businessOwnerId(),
                req.vendor(), req.vendorContact(), req.goLiveDate(), req.warrantyExpiryDate(),
                req.costMonthly(), req.extraAttributes());
        applyFields(e, req);
        if (req.tags() != null) e.setTags(tagService.resolveOrCreate(req.tags()));
        return CiNetworkDeviceResponse.from(repo.save(e));
    }

    @Transactional
    public CiNetworkDeviceResponse update(Long id, CiNetworkDeviceUpdateRequest req) {
        CiNetworkDevice e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("network-device", id));
        applyCommon(e, req.name(), req.description(), req.status(), req.environment(),
                req.businessCriticality(), req.technicalOwnerId(), req.businessOwnerId(),
                req.vendor(), req.vendorContact(), req.goLiveDate(), req.warrantyExpiryDate(),
                req.costMonthly(), req.extraAttributes());
        applyFieldsUpdate(e, req);
        if (req.tags() != null) e.setTags(tagService.resolveOrCreate(req.tags()));
        return CiNetworkDeviceResponse.from(repo.save(e));
    }

    @Transactional
    public void softDelete(Long id) {
        CiNetworkDevice e = repo.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> ResourceNotFoundException.byId("network-device", id));
        e.setDeletedAt(Instant.now());
        repo.save(e);
    }

    private void applyCommon(CiNetworkDevice e, String name, String description, CiStatus status,
                             Environment env, BusinessCriticality crit,
                             Long tech, Long biz, String vendor, String vendorContact,
                             LocalDate goLive, LocalDate warranty, BigDecimal cost,
                             Map<String, Object> extra) {
        if (name != null) e.setName(name);
        if (description != null) e.setDescription(description);
        if (status != null) e.setStatus(status);
        if (env != null) e.setEnvironment(env);
        if (crit != null) e.setBusinessCriticality(crit);
        if (tech != null) e.setTechnicalOwnerId(tech);
        if (biz != null) e.setBusinessOwnerId(biz);
        if (vendor != null) e.setVendor(vendor);
        if (vendorContact != null) e.setVendorContact(vendorContact);
        if (goLive != null) e.setGoLiveDate(goLive);
        if (warranty != null) e.setWarrantyExpiryDate(warranty);
        if (cost != null) e.setCostMonthly(cost);
        if (extra != null) e.setExtraAttributes(new HashMap<>(extra));
    }

    private void applyFields(CiNetworkDevice e, CiNetworkDeviceCreateRequest r) {
        e.setDeviceType(r.deviceType());
        e.setModel(r.model());
        e.setSerialNumber(r.serialNumber());
        e.setMgmtIp(r.mgmtIp());
        e.setMgmtVlan(r.mgmtVlan());
        e.setPortCount(r.portCount());
        e.setFirmwareVersion(r.firmwareVersion());
        e.setLicenseTier(r.licenseTier());
        e.setLocation(r.location());
        e.setRack(r.rack());
        e.setRackUnit(r.rackUnit());
        e.setPowerWatts(r.powerWatts());
        e.setInstallDate(r.installDate());
    }

    private void applyFieldsUpdate(CiNetworkDevice e, CiNetworkDeviceUpdateRequest r) {
        if (r.deviceType() != null) e.setDeviceType(r.deviceType());
        if (r.model() != null) e.setModel(r.model());
        if (r.serialNumber() != null) e.setSerialNumber(r.serialNumber());
        if (r.mgmtIp() != null) e.setMgmtIp(r.mgmtIp());
        if (r.mgmtVlan() != null) e.setMgmtVlan(r.mgmtVlan());
        if (r.portCount() != null) e.setPortCount(r.portCount());
        if (r.firmwareVersion() != null) e.setFirmwareVersion(r.firmwareVersion());
        if (r.licenseTier() != null) e.setLicenseTier(r.licenseTier());
        if (r.location() != null) e.setLocation(r.location());
        if (r.rack() != null) e.setRack(r.rack());
        if (r.rackUnit() != null) e.setRackUnit(r.rackUnit());
        if (r.powerWatts() != null) e.setPowerWatts(r.powerWatts());
        if (r.installDate() != null) e.setInstallDate(r.installDate());
    }
}
