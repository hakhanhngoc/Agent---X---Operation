package vn.fpt.agentx.inventory.discovery.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "discovery_credential")
@Getter
@Setter
@NoArgsConstructor
public class DiscoveryCredential {

    public enum CredentialType { SSH_PASSWORD, SSH_KEY, WINRM, SNMP_V2, SNMP_V3 }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 128)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(name = "credential_type", nullable = false, length = 32)
    private CredentialType credentialType;

    @Column(name = "encrypted_value", columnDefinition = "TEXT")
    private String encryptedValue;

    @Column(length = 128)
    private String username;

    @Column(name = "scope_cidr", length = 64)
    private String scopeCidr;

    @Column(name = "scope_tag", length = 128)
    private String scopeTag;

    @Column(nullable = false)
    private Boolean enabled = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @Column(name = "updated_by")
    private Long updatedBy;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @PreUpdate
    void touch() { this.updatedAt = Instant.now(); }
}
