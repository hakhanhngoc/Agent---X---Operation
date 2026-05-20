package vn.fpt.agentx.inventory.importexport.storage;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class StorageExcelSchema {

    private StorageExcelSchema() {}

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

            Column.ofEnum("storageType",      "Loại",            "Storage Type",    true,
                    ExcelReader.allowedStrings("SAN","NAS","OBJECT","DAS","BLOCK","FILE")),
            Column.of("model",                "Model",           "Model",           false, ColumnType.STRING),
            Column.of("serialNumber",         "Serial",          "Serial",          false, ColumnType.STRING),
            Column.of("capacityTb",           "Capacity (TB)",   "Capacity (TB)",   false, ColumnType.DECIMAL),
            Column.of("usedTb",               "Used (TB)",       "Used (TB)",       false, ColumnType.DECIMAL),
            Column.of("protocol",             "Protocol",        "Protocol",        false, ColumnType.STRING),
            Column.of("raidLevel",            "RAID",            "RAID Level",      false, ColumnType.STRING),
            Column.of("iopsMax",              "IOPS max",        "IOPS max",        false, ColumnType.INTEGER),
            Column.of("throughputMbps",       "Throughput (MB/s)","Throughput",     false, ColumnType.INTEGER),
            Column.of("mgmtUrl",              "Mgmt URL",        "Mgmt URL",        false, ColumnType.STRING),
            Column.of("location",             "Vị trí",          "Location",        false, ColumnType.STRING),
            Column.of("installDate",          "Ngày lắp đặt",    "Install Date",    false, ColumnType.DATE)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("STO-0001", "Primary SAN", "Production SAN array", "IN_USE", "PROD", "CRITICAL",
                    "admin@agentx.local", "admin@agentx.local", "NetApp", "support@netapp.com",
                    "2024-01-15", "2027-01-15", 8500000, "primary,san",
                    "SAN", "AFF-A800", "SN-NETAPP-123",
                    50, 12, "FC", "RAID6", 500000, 8000, "https://san.fpt.local",
                    "FPT-DC1 Row B", "2024-01-15")
    );
}
