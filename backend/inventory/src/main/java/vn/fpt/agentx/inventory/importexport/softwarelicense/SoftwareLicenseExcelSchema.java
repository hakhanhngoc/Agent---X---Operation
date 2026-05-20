package vn.fpt.agentx.inventory.importexport.softwarelicense;

import vn.fpt.agentx.inventory.entity.BusinessCriticality;
import vn.fpt.agentx.inventory.entity.CiStatus;
import vn.fpt.agentx.inventory.entity.Environment;
import vn.fpt.agentx.inventory.importexport.common.Column;
import vn.fpt.agentx.inventory.importexport.common.ColumnType;
import vn.fpt.agentx.inventory.importexport.common.ExcelReader;

import java.util.Arrays;
import java.util.List;

public final class SoftwareLicenseExcelSchema {

    private SoftwareLicenseExcelSchema() {}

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

            Column.of("product",              "Sản phẩm",        "Product",         true,  ColumnType.STRING),
            Column.ofEnum("licenseType",      "Loại license",    "License Type",    true,
                    ExcelReader.allowedStrings("PERPETUAL","SUBSCRIPTION","CONCURRENT","NAMED_USER","SITE","OEM","TRIAL")),
            Column.of("licenseKey",           "License key",     "License Key",     false, ColumnType.STRING),
            Column.of("publisher",            "Publisher",       "Publisher",       false, ColumnType.STRING),
            Column.of("seatsTotal",           "Seats total",     "Seats Total",     false, ColumnType.INTEGER),
            Column.of("seatsUsed",            "Seats used",      "Seats Used",      false, ColumnType.INTEGER),
            Column.of("purchaseDate",         "Purchase date",   "Purchase Date",   false, ColumnType.DATE),
            Column.of("activationDate",       "Activation date", "Activation Date", false, ColumnType.DATE),
            Column.of("expiryDate",           "Expiry date",     "Expiry Date",     false, ColumnType.DATE),
            Column.of("renewalDate",          "Renewal date",    "Renewal Date",    false, ColumnType.DATE),
            Column.of("costTotal",            "Tổng chi phí",    "Cost Total",      false, ColumnType.DECIMAL),
            Column.of("costCurrency",         "Currency",        "Currency",        false, ColumnType.STRING),
            Column.of("contractNumber",       "Contract number", "Contract Number", false, ColumnType.STRING),
            Column.of("supportContact",       "Support contact", "Support Contact", false, ColumnType.STRING)
    );

    public static final List<List<Object>> EXAMPLE_ROWS = List.of(
            Arrays.asList("LIC-0001", "MS Office 365 E3", "Microsoft 365 E3 enterprise subscription",
                    "IN_USE", "PROD", "HIGH",
                    "admin@agentx.local", "admin@agentx.local",
                    "Microsoft", "support@microsoft.com",
                    "2025-01-01", null, 280000, "office,productivity",
                    "Microsoft 365 E3", "SUBSCRIPTION", "encrypted-key-here",
                    "Microsoft", 100, 87,
                    "2024-12-15", "2025-01-01", "2026-01-01", "2025-11-15",
                    280000000, "VND", "CT-MS-2025-001", "support@microsoft.com")
    );
}
