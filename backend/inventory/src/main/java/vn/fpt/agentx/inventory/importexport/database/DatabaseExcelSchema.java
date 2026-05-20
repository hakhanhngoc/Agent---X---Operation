package vn.fpt.agentx.inventory.importexport.database;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class DatabaseExcelSchema {

    private DatabaseExcelSchema() {}

    public static final List<Column> COLUMNS = List.of(
            Column.of("code",                 "Mã CI",            "Code",               true,  ColumnType.STRING),
            Column.of("name",                 "Tên",              "Name",               true,  ColumnType.STRING),
            Column.of("description",          "Mô tả",            "Description",        false, ColumnType.STRING),
            Column.ofEnum("status",           "Trạng thái",       "Status",             false, ExcelReader.allowedEnumValues(CiStatus.class)),
            Column.ofEnum("environment",      "Môi trường",       "Environment",        false, ExcelReader.allowedEnumValues(Environment.class)),
            Column.ofEnum("businessCriticality","Mức quan trọng", "Criticality",        false, ExcelReader.allowedEnumValues(BusinessCriticality.class)),
            Column.of("technicalOwnerEmail",  "Email kỹ thuật",   "Technical Owner",    false, ColumnType.EMAIL),
            Column.of("businessOwnerEmail",   "Email nghiệp vụ",  "Business Owner",     false, ColumnType.EMAIL),
            Column.of("vendor",               "Nhà cung cấp",     "Vendor",             false, ColumnType.STRING),
            Column.of("vendorContact",        "Liên hệ NCC",      "Vendor Contact",     false, ColumnType.STRING),
            Column.of("goLiveDate",           "Ngày go-live",     "Go Live Date",       false, ColumnType.DATE),
            Column.of("warrantyExpiryDate",   "Hết hạn BH",       "Warranty Expiry",    false, ColumnType.DATE),
            Column.of("costMonthly",          "Chi phí/tháng",    "Monthly Cost",       false, ColumnType.DECIMAL),
            Column.of("tags",                 "Tags",             "Tags",               false, ColumnType.TAGS_CSV),

            Column.of("dbName",               "Tên DB",           "DB Name",            true,  ColumnType.STRING),
            Column.of("instanceName",         "Tên instance",     "Instance Name",      false, ColumnType.STRING),
            Column.ofEnum("engine",           "Engine",           "Engine",             true,
                    ExcelReader.allowedStrings("ORACLE", "MYSQL", "MARIADB", "POSTGRESQL", "SQLITE", "SQL_SERVER", "MONGODB", "REDIS")),
            Column.of("engineVersion",        "Version engine",   "Engine Version",     false, ColumnType.STRING),
            Column.of("edition",              "Edition",          "Edition",            false, ColumnType.STRING),
            Column.of("host",                 "Host",             "Host",               false, ColumnType.STRING),
            Column.of("port",                 "Port",             "Port",               false, ColumnType.INTEGER),
            Column.of("deploymentModel",      "Mô hình triển khai","Deployment Model",  false, ColumnType.STRING),
            Column.of("storageEngine",        "Storage engine",   "Storage Engine",     false, ColumnType.STRING),
            Column.of("currentSizeGb",        "Dung lượng (GB)",  "Current Size (GB)",  false, ColumnType.DECIMAL),
            Column.of("maxSizeGb",            "Tối đa (GB)",      "Max Size (GB)",      false, ColumnType.DECIMAL),
            Column.of("authMethod",           "Phương thức auth", "Auth Method",        false, ColumnType.STRING),
            Column.of("connectionStringTemplate","Connection string mẫu","Conn String Template", false, ColumnType.STRING),
            Column.of("encryptionAtRest",     "Mã hóa khi nghỉ",  "Encryption at Rest", false, ColumnType.BOOLEAN),
            Column.of("encryptionInTransit",  "Mã hóa khi truyền","Encryption in Transit", false, ColumnType.BOOLEAN),
            Column.of("backupSchedule",       "Lịch backup",      "Backup Schedule",    false, ColumnType.STRING),
            Column.of("retentionDays",        "Retention (ngày)", "Retention (days)",   false, ColumnType.INTEGER),
            Column.of("rpoMinutes",           "RPO (phút)",       "RPO (minutes)",      false, ColumnType.INTEGER),
            Column.of("rtoMinutes",           "RTO (phút)",       "RTO (minutes)",      false, ColumnType.INTEGER)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("DB-001", "Order DB", "Production order database", "IN_USE", "PROD", "CRITICAL",
                    "admin@agentx.local", "admin@agentx.local", "Oracle", "support@oracle.com",
                    "2024-02-01", "2027-02-01", 5000000, "core,oltp",
                    "order_db", "ORCL", "ORACLE", "19c", "ENTERPRISE",
                    "db.prod.internal", 1521, "RAC", "InnoDB",
                    500, 2000, "OS", "jdbc:oracle:thin:@//<host>:1521/<service>",
                    true, true, "Daily 02:00 UTC", 30, 5, 15)
    );
}
