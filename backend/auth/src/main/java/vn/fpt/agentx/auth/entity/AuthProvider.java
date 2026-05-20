package vn.fpt.agentx.auth.entity;

import com.vladmihalcea.hibernate.type.json.JsonType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.HashMap;
import java.util.Map;

@Entity
@Table(name = "auth_provider")
@Getter
@Setter
@NoArgsConstructor
public class AuthProvider {

    public enum ProviderType { SAML, LDAP, OIDC, LOCAL }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String code;

    @Column(name = "display_name", nullable = false, length = 255)
    private String displayName;

    @Enumerated(EnumType.STRING)
    @Column(name = "provider_type", nullable = false, length = 32)
    private ProviderType providerType;

    @Column(nullable = false)
    private Boolean enabled = false;

    @Column(name = "saml_entity_id", length = 512)
    private String samlEntityId;

    @Column(name = "saml_sso_url", length = 512)
    private String samlSsoUrl;

    @Column(name = "saml_slo_url", length = 512)
    private String samlSloUrl;

    @Column(name = "saml_signing_cert", columnDefinition = "TEXT")
    private String samlSigningCert;

    @Column(name = "ldap_url", length = 512)
    private String ldapUrl;

    @Column(name = "ldap_base_dn", length = 512)
    private String ldapBaseDn;

    @Column(name = "ldap_user_dn_pattern", length = 512)
    private String ldapUserDnPattern;

    @Column(name = "ldap_bind_dn", length = 512)
    private String ldapBindDn;

    @Column(name = "ldap_bind_password", length = 512)
    private String ldapBindPassword;

    @Column(name = "ldap_group_search_base", length = 512)
    private String ldapGroupSearchBase;

    @Column(name = "ldap_sync_cron", length = 64)
    private String ldapSyncCron;

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(name = "attribute_mapping", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> attributeMapping = new HashMap<>();

    @org.hibernate.annotations.Type(JsonType.class)
    @Column(name = "group_role_mapping", columnDefinition = "jsonb", nullable = false)
    private Map<String, Object> groupRoleMapping = new HashMap<>();

    @Column(name = "auto_provision", nullable = false)
    private Boolean autoProvision = true;

    @Column(name = "default_roles", columnDefinition = "TEXT")
    private String defaultRoles;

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
