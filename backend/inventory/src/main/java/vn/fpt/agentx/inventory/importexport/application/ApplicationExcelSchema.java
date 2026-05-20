package vn.fpt.agentx.inventory.importexport.application;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class ApplicationExcelSchema {

    private ApplicationExcelSchema() {}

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

            Column.of("appName",              "Tên ứng dụng",     "App Name",           true,  ColumnType.STRING),
            Column.of("version",              "Version",          "Version",            false, ColumnType.STRING),
            Column.ofEnum("appType",          "Loại app",         "App Type",           false,
                    ExcelReader.allowedStrings("WEB", "MOBILE", "DESKTOP", "MICROSERVICE", "BATCH_JOB")),
            Column.of("url",                  "URL",              "URL",                false, ColumnType.URL),
            Column.of("techStack",            "Tech stack",       "Tech Stack",         false, ColumnType.STRING),
            Column.of("framework",            "Framework",        "Framework",          false, ColumnType.STRING),
            Column.of("repositoryUrl",        "URL repo",         "Repository URL",     false, ColumnType.URL),
            Column.of("cicdPipelineUrl",      "URL CI/CD",        "CI/CD URL",          false, ColumnType.URL),
            Column.of("userCount",            "Số người dùng",    "User Count",         false, ColumnType.INTEGER),
            Column.of("slaUptimePercent",     "SLA uptime (%)",   "SLA Uptime (%)",     false, ColumnType.DECIMAL),
            Column.ofEnum("licenseType",      "Loại license",     "License Type",       false,
                    ExcelReader.allowedStrings("PER_USER", "PER_CORE", "SUBSCRIPTION", "PERPETUAL")),
            Column.of("licenseCount",         "Số lượng license", "License Count",      false, ColumnType.INTEGER),
            Column.of("licenseExpiryDate",    "Hết hạn license",  "License Expiry",     false, ColumnType.DATE),
            Column.of("licenseCost",          "Chi phí license",  "License Cost",       false, ColumnType.DECIMAL),
            Column.of("department",           "Phòng ban",        "Department",         false, ColumnType.STRING)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("APP-001", "Order Portal", "Order management web app", "IN_USE", "PROD", "HIGH",
                    "admin@agentx.local", "admin@agentx.local", "FPT Software", "support@fpt.com",
                    "2024-03-01", "2027-03-01", 2000000, "frontend,critical",
                    "Order Portal", "2.1.0", "WEB", "https://order.example.com",
                    "Java/Spring Boot", "Spring Boot 3", "https://git.example.com/order",
                    "https://ci.example.com/order", 500, 99.50,
                    "SUBSCRIPTION", 100, "2027-03-01", 50000000, "Sales")
    );
}
