package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "ci_storage")
@DiscriminatorValue(ResourceType.STORAGE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiStorage extends Ci {

    @Column(name = "storage_type", nullable = false, length = 32)
    private String storageType;

    @Column(length = 128)
    private String model;

    @Column(name = "serial_number", length = 128)
    private String serialNumber;

    @Column(name = "capacity_tb", precision = 15, scale = 2)
    private BigDecimal capacityTb;

    @Column(name = "used_tb", precision = 15, scale = 2)
    private BigDecimal usedTb;

    @Column(length = 32)
    private String protocol;

    @Column(name = "raid_level", length = 16)
    private String raidLevel;

    @Column(name = "iops_max")
    private Integer iopsMax;

    @Column(name = "throughput_mbps")
    private Integer throughputMbps;

    @Column(name = "mgmt_url", length = 512)
    private String mgmtUrl;

    @Column(length = 255)
    private String location;

    @Column(name = "install_date")
    private LocalDate installDate;
}
