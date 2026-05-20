package vn.fpt.agentx.inventory.importexport.cloudresource;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.Arrays;
import java.util.List;

public final class CloudResourceExcelSchema {

    private CloudResourceExcelSchema() {}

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

            Column.ofEnum("provider",         "Provider",        "Provider",        true,
                    ExcelReader.allowedStrings("AWS","AZURE","GCP","OCI","FPT_CLOUD","VIETTEL_CLOUD","VNG_CLOUD")),
            Column.of("resourceKind",         "Resource kind",   "Resource Kind",   true,  ColumnType.STRING),
            Column.of("region",               "Region",          "Region",          false, ColumnType.STRING),
            Column.of("accountId",            "Account ID",      "Account ID",      false, ColumnType.STRING),
            Column.of("resourceId",           "Resource ID",     "Resource ID",     false, ColumnType.STRING),
            Column.of("instanceType",         "Instance type",   "Instance Type",   false, ColumnType.STRING),
            Column.of("state",                "State",           "State",           false, ColumnType.STRING),
            Column.of("costCurrency",         "Currency",        "Currency",        false, ColumnType.STRING)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            Arrays.asList("CLD-0001", "Production EC2 app01", "AWS EC2 instance hosting app01",
                    "IN_USE", "PROD", "HIGH",
                    "admin@agentx.local", "admin@agentx.local",
                    "Amazon Web Services", "support@aws.com",
                    "2025-03-01", null, 4500000, "ec2,prod",
                    "AWS", "EC2", "ap-southeast-1",
                    "123456789012", "arn:aws:ec2:ap-southeast-1:123456789012:instance/i-0abc123",
                    "t3.xlarge", "running", "USD")
    );
}
