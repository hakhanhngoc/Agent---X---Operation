package vn.fpt.agentx.inventory.importexport.common;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellType;
import org.apache.poi.ss.usermodel.DataFormatter;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

public final class ExcelReader {

    private static final Pattern EMAIL = Pattern.compile("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$");
    private static final Pattern IP = Pattern.compile(
            "^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$");
    private static final Pattern MAC = Pattern.compile("^[0-9A-Fa-f]{2}([:-][0-9A-Fa-f]{2}){5}$");
    private static final Pattern URL = Pattern.compile("^https?://.+");

    private static final DataFormatter FORMATTER = new DataFormatter();

    private ExcelReader() {}

    public record ParseOutcome(List<RowData> rows, List<ImportError> errors) {}

    /**
     * Parse uploaded .xlsx file using the column schema.
     * Reads first sheet only. Header row = first row.
     */
    public static ParseOutcome parse(MultipartFile file, List<Column> schema) {
        Map<String, Column> headerIndex = buildHeaderIndex(schema);
        List<RowData> rows = new ArrayList<>();
        List<ImportError> errors = new ArrayList<>();

        try (InputStream in = file.getInputStream(); Workbook wb = new XSSFWorkbook(in)) {
            Sheet sheet = wb.getSheetAt(0);
            Row headerRow = sheet.getRow(sheet.getFirstRowNum());
            if (headerRow == null) {
                errors.add(ImportError.row(1, "import.error.empty_file"));
                return new ParseOutcome(rows, errors);
            }
            Map<Integer, Column> colByIdx = mapHeader(headerRow, headerIndex, errors);

            for (int r = sheet.getFirstRowNum() + 1; r <= sheet.getLastRowNum(); r++) {
                Row row = sheet.getRow(r);
                if (row == null || isRowBlank(row)) continue;
                int rowNum = r + 1; // 1-based for user
                Map<String, Object> values = new HashMap<>();
                for (Map.Entry<Integer, Column> e : colByIdx.entrySet()) {
                    Cell cell = row.getCell(e.getKey(), Row.MissingCellPolicy.CREATE_NULL_AS_BLANK);
                    Object v = readCell(cell, e.getValue(), rowNum, errors);
                    if (v != null) values.put(e.getValue().key(), v);
                }
                rows.add(new RowData(rowNum, values));
            }
        } catch (IOException e) {
            errors.add(ImportError.row(0, "import.error.invalid_format"));
        }
        return new ParseOutcome(rows, errors);
    }

    private static Map<String, Column> buildHeaderIndex(List<Column> schema) {
        Map<String, Column> index = new HashMap<>();
        for (Column c : schema) {
            index.put(normalize(c.headerVi()), c);
            index.put(normalize(c.headerEn()), c);
            index.put(normalize(c.key()), c);
        }
        return index;
    }

    private static Map<Integer, Column> mapHeader(Row headerRow, Map<String, Column> idx, List<ImportError> errors) {
        Map<Integer, Column> result = new HashMap<>();
        for (Cell cell : headerRow) {
            String text = normalize(FORMATTER.formatCellValue(cell));
            Column col = idx.get(text);
            if (col != null) {
                result.put(cell.getColumnIndex(), col);
            }
        }
        if (result.isEmpty()) {
            errors.add(ImportError.row(1, "import.error.no_recognizable_column"));
        }
        return result;
    }

    private static Object readCell(Cell cell, Column col, int rowNum, List<ImportError> errors) {
        if (cell == null || cell.getCellType() == CellType.BLANK) {
            if (col.required()) {
                errors.add(ImportError.of(rowNum, col.key(), "validation.field.required"));
            }
            return null;
        }
        String raw = FORMATTER.formatCellValue(cell).trim();
        if (raw.isEmpty()) {
            if (col.required()) {
                errors.add(ImportError.of(rowNum, col.key(), "validation.field.required"));
            }
            return null;
        }

        try {
            return switch (col.type()) {
                case STRING -> raw;
                case INTEGER -> Integer.valueOf((int) parseNumber(cell, raw));
                case LONG -> (long) parseNumber(cell, raw);
                case DECIMAL -> java.math.BigDecimal.valueOf(parseNumber(cell, raw));
                case BOOLEAN -> raw.equalsIgnoreCase("true") || raw.equals("1") || raw.equalsIgnoreCase("có");
                case DATE -> parseDate(cell, raw);
                case EMAIL -> validateRegex(raw, EMAIL);
                case IP -> validateRegex(raw, IP);
                case MAC -> validateRegex(raw, MAC);
                case URL -> validateRegex(raw, URL);
                case TAGS_CSV -> parseCsvSet(raw);
                case ENUM -> validateEnum(raw, col.allowedValues());
            };
        } catch (ImportFieldException e) {
            errors.add(ImportError.of(rowNum, col.key(), e.getMessageKey(), e.getArgs()));
            return null;
        }
    }

    private static double parseNumber(Cell cell, String raw) {
        if (cell.getCellType() == CellType.NUMERIC) return cell.getNumericCellValue();
        try {
            return Double.parseDouble(raw);
        } catch (NumberFormatException e) {
            throw new ImportFieldException("validation.field.invalid_format");
        }
    }

    private static LocalDate parseDate(Cell cell, String raw) {
        if (cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
            return cell.getDateCellValue().toInstant().atZone(ZoneId.systemDefault()).toLocalDate();
        }
        try {
            return LocalDate.parse(raw);
        } catch (Exception e) {
            throw new ImportFieldException("validation.field.invalid_format");
        }
    }

    private static String validateRegex(String raw, Pattern p) {
        if (!p.matcher(raw).matches()) {
            throw new ImportFieldException("validation.field.invalid_format");
        }
        return raw;
    }

    private static Set<String> parseCsvSet(String raw) {
        return java.util.Arrays.stream(raw.split("[,;]"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.toCollection(java.util.LinkedHashSet::new));
    }

    private static String validateEnum(String raw, Set<String> allowed) {
        String upper = raw.toUpperCase().trim();
        if (!allowed.contains(upper)) {
            throw new ImportFieldException("validation.field.invalid_format");
        }
        return upper;
    }

    private static boolean isRowBlank(Row row) {
        for (Cell c : row) {
            if (c.getCellType() != CellType.BLANK && !FORMATTER.formatCellValue(c).trim().isEmpty()) {
                return false;
            }
        }
        return true;
    }

    private static String normalize(String s) {
        return s == null ? "" : s.toLowerCase().trim().replaceAll("\\s+", " ");
    }

    /** Convenience for outsiders to access pattern checks */
    public static Set<String> allowedEnumValues(Class<? extends Enum<?>> enumClass) {
        return java.util.Arrays.stream(enumClass.getEnumConstants())
                .map(Enum::name)
                .collect(Collectors.toCollection(java.util.LinkedHashSet::new));
    }

    public static Set<String> allowedStrings(String... values) {
        return Collections.unmodifiableSet(new java.util.LinkedHashSet<>(java.util.Arrays.asList(values)));
    }

    private static class ImportFieldException extends RuntimeException {
        private final String messageKey;
        private final Object[] args;

        ImportFieldException(String messageKey, Object... args) {
            super(messageKey);
            this.messageKey = messageKey;
            this.args = args;
        }

        String getMessageKey() { return messageKey; }
        Object[] getArgs() { return args; }
    }
}
