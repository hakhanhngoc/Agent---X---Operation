package vn.fpt.agentx.inventory.importexport.server;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class ServerExcelSchema {

    private ServerExcelSchema() {}

    public static final List<Column> COLUMNS = List.of(
            Column.of("code",                 "Mã CI",            "Code",              true,  ColumnType.STRING),
            Column.of("name",                 "Tên",              "Name",              true,  ColumnType.STRING),
            Column.of("description",          "Mô tả",            "Description",       false, ColumnType.STRING),
            Column.ofEnum("status",           "Trạng thái",       "Status",            false, ExcelReader.allowedEnumValues(CiStatus.class)),
            Column.ofEnum("environment",      "Môi trường",       "Environment",       false, ExcelReader.allowedEnumValues(Environment.class)),
            Column.ofEnum("businessCriticality","Mức quan trọng", "Criticality",       false, ExcelReader.allowedEnumValues(BusinessCriticality.class)),
            Column.of("technicalOwnerEmail",  "Email kỹ thuật",   "Technical Owner Email", false, ColumnType.EMAIL),
            Column.of("businessOwnerEmail",   "Email nghiệp vụ",  "Business Owner Email",  false, ColumnType.EMAIL),
            Column.of("vendor",               "Nhà cung cấp",     "Vendor",            false, ColumnType.STRING),
            Column.of("vendorContact",        "Liên hệ NCC",      "Vendor Contact",    false, ColumnType.STRING),
            Column.of("goLiveDate",           "Ngày go-live",     "Go Live Date",      false, ColumnType.DATE),
            Column.of("warrantyExpiryDate",   "Hết hạn BH",       "Warranty Expiry",   false, ColumnType.DATE),
            Column.of("costMonthly",          "Chi phí/tháng",    "Monthly Cost",      false, ColumnType.DECIMAL),
            Column.of("tags",                 "Tags",             "Tags",              false, ColumnType.TAGS_CSV),

            // Server-specific
            Column.of("hostname",             "Hostname",         "Hostname",          true,  ColumnType.STRING),
            Column.of("fqdn",                 "FQDN",             "FQDN",              false, ColumnType.STRING),
            Column.of("ipPrivate",            "IP nội bộ",        "Private IP",        false, ColumnType.IP),
            Column.of("ipPublic",             "IP public",        "Public IP",         false, ColumnType.IP),
            Column.of("macAddress",           "MAC",              "MAC Address",       false, ColumnType.MAC),
            Column.ofEnum("serverType",       "Loại",             "Server Type",       false, ExcelReader.allowedStrings("PHYSICAL", "VM", "CONTAINER_HOST")),
            Column.of("manufacturer",         "Hãng SX",          "Manufacturer",      false, ColumnType.STRING),
            Column.of("model",                "Model",            "Model",             false, ColumnType.STRING),
            Column.of("serialNumber",         "Số serial",        "Serial Number",     false, ColumnType.STRING),
            Column.of("cpuCores",             "Số core CPU",      "CPU Cores",         false, ColumnType.INTEGER),
            Column.of("cpuModel",             "Model CPU",        "CPU Model",         false, ColumnType.STRING),
            Column.of("ramGb",                "RAM (GB)",         "RAM (GB)",          false, ColumnType.INTEGER),
            Column.of("diskTotalGb",          "Disk (GB)",        "Disk (GB)",         false, ColumnType.INTEGER),
            Column.ofEnum("diskType",         "Loại disk",        "Disk Type",         false, ExcelReader.allowedStrings("SSD", "HDD", "NVMe", "MIXED")),
            Column.of("osName",               "OS",               "OS",                false, ColumnType.STRING),
            Column.of("osVersion",            "OS version",       "OS Version",        false, ColumnType.STRING),
            Column.of("kernelVersion",        "Kernel",           "Kernel Version",    false, ColumnType.STRING),
            Column.of("architecture",         "Kiến trúc",        "Architecture",      false, ColumnType.STRING),
            Column.of("hypervisor",           "Hypervisor",       "Hypervisor",        false, ColumnType.STRING),
            Column.of("clusterName",          "Cluster",          "Cluster",           false, ColumnType.STRING),
            Column.of("datacenter",           "Datacenter",       "Datacenter",        false, ColumnType.STRING),
            Column.of("rack",                 "Rack",             "Rack",              false, ColumnType.STRING),
            Column.of("rackUnit",             "U trong rack",     "Rack Unit",         false, ColumnType.INTEGER),
            Column.of("patchLevel",           "Patch level",      "Patch Level",       false, ColumnType.STRING),
            Column.of("installDate",          "Ngày cài đặt",     "Install Date",      false, ColumnType.DATE)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("SRV-001", "Web Server 01", "Production web server", "IN_USE", "PROD", "HIGH",
                    "admin@agentx.local", "admin@agentx.local", "Dell", "support@dell.com",
                    "2024-01-15", "2027-01-15", 1200000, "web,frontend",
                    "web01.example.com", "web01.prod.example.com", "10.0.1.10", "", "00:1B:44:11:3A:B7",
                    "VM", "Dell", "PowerEdge R740", "SN-XYZ-001",
                    16, "Intel Xeon Gold", 64, 1000, "SSD",
                    "Ubuntu", "22.04 LTS", "5.15.0", "x86_64",
                    "VMWARE", "cluster-prod", "DC1", "R12", 23,
                    "patch-2024-10", "2024-01-10")
    );
}
