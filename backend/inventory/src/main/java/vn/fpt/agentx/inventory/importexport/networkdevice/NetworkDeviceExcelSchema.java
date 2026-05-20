package vn.fpt.agentx.inventory.importexport.networkdevice;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.List;

public final class NetworkDeviceExcelSchema {

    private NetworkDeviceExcelSchema() {}

    public static final List<Column> COLUMNS = List.of(
            Column.of("code",                 "Mã CI",            "Code",               true,  ColumnType.STRING),
            Column.of("name",                 "Tên",              "Name",               true,  ColumnType.STRING),
            Column.of("description",          "Mô tả",            "Description",        false, ColumnType.STRING),
            Column.ofEnum("status",           "Trạng thái",       "Status",             false, ExcelReader.allowedEnumValues(CiStatus.class)),
            Column.ofEnum("environment",      "Môi trường",       "Environment",        false, ExcelReader.allowedEnumValues(Environment.class)),
            Column.ofEnum("businessCriticality", "Mức quan trọng","Criticality",        false, ExcelReader.allowedEnumValues(BusinessCriticality.class)),
            Column.of("technicalOwnerEmail",  "Email kỹ thuật",   "Technical Owner",    false, ColumnType.EMAIL),
            Column.of("businessOwnerEmail",   "Email nghiệp vụ",  "Business Owner",     false, ColumnType.EMAIL),
            Column.of("vendor",               "Nhà cung cấp",     "Vendor",             false, ColumnType.STRING),
            Column.of("vendorContact",        "Liên hệ NCC",      "Vendor Contact",     false, ColumnType.STRING),
            Column.of("goLiveDate",           "Ngày go-live",     "Go Live Date",       false, ColumnType.DATE),
            Column.of("warrantyExpiryDate",   "Hết hạn BH",       "Warranty Expiry",    false, ColumnType.DATE),
            Column.of("costMonthly",          "Chi phí/tháng",    "Monthly Cost",       false, ColumnType.DECIMAL),
            Column.of("tags",                 "Tags",             "Tags",               false, ColumnType.TAGS_CSV),

            Column.ofEnum("deviceType",       "Loại thiết bị",    "Device Type",        true,
                    ExcelReader.allowedStrings("SWITCH","ROUTER","FIREWALL","LOAD_BALANCER","AP","MODEM","GATEWAY","VPN","IDS_IPS")),
            Column.of("model",                "Model",            "Model",              false, ColumnType.STRING),
            Column.of("serialNumber",         "Serial",           "Serial Number",      false, ColumnType.STRING),
            Column.of("mgmtIp",               "Mgmt IP",          "Mgmt IP",            false, ColumnType.STRING),
            Column.of("mgmtVlan",             "Mgmt VLAN",        "Mgmt VLAN",          false, ColumnType.INTEGER),
            Column.of("portCount",            "Số port",          "Port Count",         false, ColumnType.INTEGER),
            Column.of("firmwareVersion",      "Firmware",         "Firmware",           false, ColumnType.STRING),
            Column.of("licenseTier",          "License tier",     "License Tier",       false, ColumnType.STRING),
            Column.of("location",             "Vị trí",           "Location",           false, ColumnType.STRING),
            Column.of("rack",                 "Rack",             "Rack",               false, ColumnType.STRING),
            Column.of("rackUnit",             "U position",       "Rack Unit",          false, ColumnType.INTEGER),
            Column.of("powerWatts",           "Power (W)",        "Power (W)",          false, ColumnType.INTEGER),
            Column.of("installDate",          "Ngày lắp đặt",     "Install Date",       false, ColumnType.DATE)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            List.of("NET-0001", "Core Switch DC1", "Catalyst 9500 - core uplink",
                    "IN_USE", "PROD", "CRITICAL",
                    "admin@agentx.local", "admin@agentx.local",
                    "Cisco", "support@cisco.com",
                    "2024-03-01", "2027-03-01", 2500000, "core,uplink",
                    "SWITCH", "C9500-48Y4C", "FCH2401V234",
                    "10.0.250.1", 100, 48, "v17.6.3", "Enterprise",
                    "FPT-DC1 Row A", "R01", 12, 350, "2024-03-01")
    );
}
