package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Entity
@Table(name = "ci_network_device")
@DiscriminatorValue(ResourceType.NETWORK_DEVICE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiNetworkDevice extends Ci {

    @Column(name = "device_type", nullable = false, length = 32)
    private String deviceType;

    @Column(length = 128)
    private String model;

    @Column(name = "serial_number", length = 128)
    private String serialNumber;

    @Column(name = "mgmt_ip", length = 45)
    private String mgmtIp;

    @Column(name = "mgmt_vlan")
    private Integer mgmtVlan;

    @Column(name = "port_count")
    private Integer portCount;

    @Column(name = "firmware_version", length = 64)
    private String firmwareVersion;

    @Column(name = "license_tier", length = 64)
    private String licenseTier;

    @Column(length = 255)
    private String location;

    @Column(length = 64)
    private String rack;

    @Column(name = "rack_unit")
    private Integer rackUnit;

    @Column(name = "power_watts")
    private Integer powerWatts;

    @Column(name = "install_date")
    private LocalDate installDate;
}
