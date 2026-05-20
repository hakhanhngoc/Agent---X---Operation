package vn.fpt.agentx.inventory.importexport.sslcertificate;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class SslCertificateExcelSchema {

    private SslCertificateExcelSchema() {}

    public static final List<Column> COLUMNS = List.of(
            Column.of("code",                 "Mã CI",           "Code",            true,  ColumnType.STRING),
            Column.of("name",                 "Tên",             "Name",            true,  ColumnType.STRING),
            Column.of("description",          "Mô tả",           "Description",     false, ColumnType.STRING),
            Column.ofEnum("status",           "Trạng thái",      "Status",          false, ExcelReader.allowedEnumValues(CiStatus.class)),
            Column.ofEnum("environment",      "Môi trường",      "Environment",     false, ExcelReader.allowedEnumValues(Environment.class)),
            Column.ofEnum("businessCriticality","Mức quan trọng","Criticality",     false, ExcelReader.allowedEnumValues(BusinessCriticality.class)),
            Column.of("technicalOwnerEmail",  "Email kỹ thuật",  "Technical Owner", false, ColumnType.EMAIL),
            Column.of("businessOwnerEmail",   "Email nghiệp vụ", "Business Owner",  false, ColumnType.EMAIL),
            Column.of("vendor",               "Nhà cung cấp",    "Vendor",          false, ColumnType.STRING),
            Column.of("vendorContact",        "Liên hệ NCC",     "Vendor Contact",  false, ColumnType.STRING),
            Column.of("goLiveDate",           "Ngày go-live",    "Go Live Date",    false, ColumnType.DATE),
            Column.of("warrantyExpiryDate",   "Hết hạn BH",      "Warranty Expiry", false, ColumnType.DATE),
            Column.of("costMonthly",          "Chi phí/tháng",   "Monthly Cost",    false, ColumnType.DECIMAL),
            Column.of("tags",                 "Tags",            "Tags",            false, ColumnType.TAGS_CSV),

            Column.of("commonName",           "Common Name",     "Common Name",     true,  ColumnType.STRING),
            Column.of("san",                  "SAN",             "SAN",             false, ColumnType.STRING),
            Column.of("sanCount",             "SAN count",       "SAN Count",       false, ColumnType.INTEGER),
            Column.of("issuer",               "Issuer",          "Issuer",          false, ColumnType.STRING),
            Column.of("serialNumber",         "Serial",          "Serial",          false, ColumnType.STRING),
            Column.of("fingerprintSha256",    "Fingerprint",     "Fingerprint SHA-256", false, ColumnType.STRING),
            Column.of("validFrom",            "Valid from",      "Valid From",      false, ColumnType.DATE),
            Column.of("validTo",              "Valid to",        "Valid To",        true,  ColumnType.DATE),
            Column.of("keyAlgorithm",         "Key algorithm",   "Key Algorithm",   false, ColumnType.STRING),
            Column.of("keySize",              "Key size",        "Key Size",        false, ColumnType.INTEGER),
            Column.of("signatureAlgorithm",   "Signature algo",  "Signature Algo",  false, ColumnType.STRING),
            Column.of("certChainUrl",         "Cert chain URL",  "Cert Chain URL",  false, ColumnType.STRING),
            Column.of("autoRenew",            "Auto-renew",      "Auto-renew",      false, ColumnType.BOOLEAN),
            Column.of("renewalProvider",      "Renewal provider","Renewal Provider",false, ColumnType.STRING)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("SSL-0001", "Wildcard FPT", "Production wildcard certificate", "IN_USE", "PROD", "CRITICAL",
                    "admin@agentx.local", "admin@agentx.local", "DigiCert", "support@digicert.com",
                    "2025-06-01", "2027-06-01", 0, "wildcard,prod",
                    "*.agentx.fpt.com.vn", "fpt.com.vn,api.fpt.com.vn", 2,
                    "DigiCert SHA2 Secure Server CA", "0123456789ABCDEF",
                    "DEADBEEF...64HEX...",
                    "2025-06-01", "2027-06-01",
                    "RSA", 2048, "SHA256withRSA", "vault://secret/ssl/wildcard",
                    true, "DigiCert")
    );
}
