package vn.fpt.agentx.inventory.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

@Entity
@Table(name = "ci_ssl_certificate")
@DiscriminatorValue(ResourceType.SSL_CERTIFICATE)
@PrimaryKeyJoinColumn(name = "ci_id")
@Getter
@Setter
@NoArgsConstructor
public class CiSslCertificate extends Ci {

    @Column(name = "common_name", nullable = false, length = 255)
    private String commonName;

    @Column(columnDefinition = "TEXT")
    private String san;

    @Column(name = "san_count")
    private Integer sanCount;

    @Column(length = 255)
    private String issuer;

    @Column(name = "serial_number", length = 128)
    private String serialNumber;

    @Column(name = "fingerprint_sha256", length = 64)
    private String fingerprintSha256;

    @Column(name = "valid_from")
    private LocalDate validFrom;

    @Column(name = "valid_to", nullable = false)
    private LocalDate validTo;

    @Column(name = "key_algorithm", length = 32)
    private String keyAlgorithm;

    @Column(name = "key_size")
    private Integer keySize;

    @Column(name = "signature_algorithm", length = 64)
    private String signatureAlgorithm;

    @Column(name = "cert_chain_url", length = 512)
    private String certChainUrl;

    @Column(name = "auto_renew", nullable = false)
    private boolean autoRenew = false;

    @Column(name = "renewal_provider", length = 64)
    private String renewalProvider;
}
