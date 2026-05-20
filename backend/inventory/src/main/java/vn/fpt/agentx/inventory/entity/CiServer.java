package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Entity
@Table(name = "ci_server")
@DiscriminatorValue(ResourceType.SERVER)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiServer extends Ci {

    @Column(nullable = false, length = 255)
    private String hostname;

    @Column(length = 255)
    private String fqdn;

    @Column(name = "ip_private", length = 45)
    private String ipPrivate;

    @Column(name = "ip_public", length = 45)
    private String ipPublic;

    @Column(name = "mac_address", length = 17)
    private String macAddress;

    @Column(name = "server_type", length = 32)
    private String serverType;     // PHYSICAL, VM, CONTAINER_HOST

    @Column(length = 128)
    private String manufacturer;

    @Column(length = 128)
    private String model;

    @Column(name = "serial_number", length = 128)
    private String serialNumber;

    @Column(name = "cpu_cores")
    private Integer cpuCores;

    @Column(name = "cpu_model", length = 128)
    private String cpuModel;

    @Column(name = "ram_gb")
    private Integer ramGb;

    @Column(name = "disk_total_gb")
    private Integer diskTotalGb;

    @Column(name = "disk_type", length = 16)
    private String diskType;       // SSD, HDD, NVMe, MIXED

    @Column(name = "os_name", length = 128)
    private String osName;

    @Column(name = "os_version", length = 64)
    private String osVersion;

    @Column(name = "kernel_version", length = 64)
    private String kernelVersion;

    @Column(length = 16)
    private String architecture;

    @Column(length = 32)
    private String hypervisor;

    @Column(name = "cluster_name", length = 128)
    private String clusterName;

    @Column(length = 128)
    private String datacenter;

    @Column(length = 64)
    private String rack;

    @Column(name = "rack_unit")
    private Integer rackUnit;

    @Column(name = "patch_level", length = 64)
    private String patchLevel;

    @Column(name = "install_date")
    private LocalDate installDate;

    // ---- SSH credentials for Server Health Check Agent (V12) ----
    // Null nếu CI chưa cấu hình health check.
    @Column(name = "ssh_port")
    private Integer sshPort;

    @Column(name = "ssh_username", length = 64)
    private String sshUsername;

    @Column(name = "ssh_auth_method", length = 16)
    private String sshAuthMethod;  // SSH_KEY | PASSWORD

    @Column(name = "ssh_key_path", length = 255)
    private String sshKeyPath;

    // Password đã mã hoá (column-level encryption qua SecretEncryptionService).
    // FE chỉ thấy flag `hasSshPassword`, không thấy giá trị plain hay cipher.
    @Column(name = "ssh_password_encrypted", columnDefinition = "text")
    private String sshPasswordEncrypted;
}
