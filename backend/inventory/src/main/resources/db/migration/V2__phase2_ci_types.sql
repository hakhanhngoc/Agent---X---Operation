-- =============================================================================
-- V2 — Phase 2 full: 5 CI types mới
--   ci_network_device, ci_storage, ci_cloud_resource, ci_software_license, ci_ssl_certificate
--
-- Tuân thủ JOINED inheritance: PK = ci_id FK → ci(id) ON DELETE CASCADE.
-- =============================================================================

-- ---------- ci_network_device ----------
CREATE TABLE ci_network_device (
    ci_id              BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    device_type        VARCHAR(32)  NOT NULL,           -- SWITCH, ROUTER, FIREWALL, LOAD_BALANCER, AP, MODEM
    -- vendor inherited from ci.vendor
    model              VARCHAR(128),
    serial_number      VARCHAR(128),
    mgmt_ip            VARCHAR(45),
    mgmt_vlan          INT,
    port_count         INT,
    firmware_version   VARCHAR(64),
    license_tier       VARCHAR(64),
    location           VARCHAR(255),
    rack               VARCHAR(64),
    rack_unit          INT,
    power_watts        INT,
    install_date       DATE,
    CONSTRAINT chk_netdev_type
        CHECK (device_type IN ('SWITCH','ROUTER','FIREWALL','LOAD_BALANCER','AP','MODEM','GATEWAY','VPN','IDS_IPS'))
);
CREATE INDEX idx_ci_netdev_type    ON ci_network_device(device_type);
CREATE INDEX idx_ci_netdev_mgmtip  ON ci_network_device(mgmt_ip);
CREATE INDEX idx_ci_netdev_serial  ON ci_network_device(serial_number);

-- ---------- ci_storage ----------
CREATE TABLE ci_storage (
    ci_id              BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    storage_type       VARCHAR(32)  NOT NULL,           -- SAN, NAS, OBJECT, DAS, BLOCK, FILE
    -- vendor inherited from ci.vendor
    model              VARCHAR(128),
    serial_number      VARCHAR(128),
    capacity_tb        NUMERIC(15, 2),
    used_tb            NUMERIC(15, 2),
    protocol           VARCHAR(32),                     -- NFS, iSCSI, FC, S3, SMB
    raid_level         VARCHAR(16),
    iops_max           INT,
    throughput_mbps    INT,
    mgmt_url           VARCHAR(512),
    location           VARCHAR(255),
    install_date       DATE,
    CONSTRAINT chk_storage_type
        CHECK (storage_type IN ('SAN','NAS','OBJECT','DAS','BLOCK','FILE')),
    CONSTRAINT chk_storage_used
        CHECK (used_tb IS NULL OR capacity_tb IS NULL OR used_tb <= capacity_tb)
);
CREATE INDEX idx_ci_storage_type     ON ci_storage(storage_type);
CREATE INDEX idx_ci_storage_serial   ON ci_storage(serial_number);

-- ---------- ci_cloud_resource ----------
CREATE TABLE ci_cloud_resource (
    ci_id              BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    provider           VARCHAR(32)  NOT NULL,           -- AWS, AZURE, GCP, OCI, FPT_CLOUD
    resource_kind      VARCHAR(64)  NOT NULL,           -- EC2, S3, RDS, AKS, GKE, etc.
    region             VARCHAR(64),
    account_id         VARCHAR(128),                    -- AWS account / Azure subscription id
    resource_id        VARCHAR(255),                    -- ARN / Azure resource id / GCP self link
    instance_type      VARCHAR(64),
    state              VARCHAR(32),
    cost_currency      VARCHAR(8)   DEFAULT 'USD',
    tags_json          JSONB,                           -- raw cloud tags
    last_synced_at     TIMESTAMP,
    CONSTRAINT chk_cloud_provider
        CHECK (provider IN ('AWS','AZURE','GCP','OCI','FPT_CLOUD','VIETTEL_CLOUD','VNG_CLOUD'))
);
CREATE INDEX idx_ci_cloud_provider   ON ci_cloud_resource(provider);
CREATE INDEX idx_ci_cloud_region     ON ci_cloud_resource(region);
CREATE INDEX idx_ci_cloud_resource_id ON ci_cloud_resource(resource_id);

-- ---------- ci_software_license ----------
CREATE TABLE ci_software_license (
    ci_id                BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    product              VARCHAR(255) NOT NULL,         -- "Microsoft Office 365 E3"
    license_type         VARCHAR(32)  NOT NULL,         -- PERPETUAL, SUBSCRIPTION, CONCURRENT, NAMED_USER
    license_key          VARCHAR(512),                  -- encrypted in app layer
    publisher            VARCHAR(128),
    seats_total          INT,
    seats_used           INT,
    purchase_date        DATE,
    activation_date      DATE,
    expiry_date          DATE,
    renewal_date         DATE,
    cost_total           NUMERIC(15, 2),
    cost_currency        VARCHAR(8)   DEFAULT 'VND',
    contract_number      VARCHAR(128),
    support_contact      VARCHAR(255),
    CONSTRAINT chk_license_type
        CHECK (license_type IN ('PERPETUAL','SUBSCRIPTION','CONCURRENT','NAMED_USER','SITE','OEM','TRIAL')),
    CONSTRAINT chk_license_seats
        CHECK (seats_used IS NULL OR seats_total IS NULL OR seats_used <= seats_total)
);
CREATE INDEX idx_ci_license_product  ON ci_software_license(product);
CREATE INDEX idx_ci_license_expiry   ON ci_software_license(expiry_date) WHERE expiry_date IS NOT NULL;
CREATE INDEX idx_ci_license_renewal  ON ci_software_license(renewal_date) WHERE renewal_date IS NOT NULL;

-- ---------- ci_ssl_certificate ----------
CREATE TABLE ci_ssl_certificate (
    ci_id                BIGINT       PRIMARY KEY REFERENCES ci(id) ON DELETE CASCADE,
    common_name          VARCHAR(255) NOT NULL,
    san                  TEXT,                          -- subject alternative names, comma-separated
    san_count            INT,
    issuer               VARCHAR(255),
    serial_number        VARCHAR(128),
    fingerprint_sha256   VARCHAR(64),
    valid_from           DATE,
    valid_to             DATE         NOT NULL,
    key_algorithm        VARCHAR(32),                   -- RSA, ECDSA, Ed25519
    key_size             INT,
    signature_algorithm  VARCHAR(64),
    cert_chain_url       VARCHAR(512),                  -- where cert lives (vault path / file)
    auto_renew           BOOLEAN      NOT NULL DEFAULT FALSE,
    renewal_provider     VARCHAR(64),                   -- "Let's Encrypt", "DigiCert", etc.
    CONSTRAINT chk_ssl_key_size
        CHECK (key_size IS NULL OR key_size IN (1024, 2048, 3072, 4096, 256, 384, 521))
);
CREATE INDEX idx_ci_ssl_cn        ON ci_ssl_certificate(common_name);
CREATE INDEX idx_ci_ssl_validto   ON ci_ssl_certificate(valid_to);
CREATE INDEX idx_ci_ssl_fingerprint ON ci_ssl_certificate(fingerprint_sha256);

COMMENT ON TABLE ci_network_device  IS 'Phase 2 — thiết bị mạng (switch/router/firewall/...)';
COMMENT ON TABLE ci_storage         IS 'Phase 2 — hệ thống lưu trữ (SAN/NAS/object)';
COMMENT ON TABLE ci_cloud_resource  IS 'Phase 2 — cloud resource (AWS/Azure/GCP/FPT Cloud)';
COMMENT ON TABLE ci_software_license IS 'Phase 2 — license phần mềm + tracking renewal/seats';
COMMENT ON TABLE ci_ssl_certificate IS 'Phase 2 — SSL/TLS certificate + expiry tracking';
