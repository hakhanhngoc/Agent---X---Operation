package vn.fpt.agentx.inventory.importexport.common;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.CreationHelper;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.function.Function;

public final class ExcelWriter {

    private ExcelWriter() {}

    public interface RowValueExtractor<T> {
        Object extract(T entity, String columnKey);
    }

    public static <T> byte[] write(List<Column> schema, Collection<T> data,
                                    RowValueExtractor<T> extractor, String locale) {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(100)) {
            SXSSFSheet sheet = wb.createSheet("Data");
            CellStyle headerStyle = headerStyle(wb);
            writeHeader(sheet, schema, locale, headerStyle);

            CellStyle dateStyle = dateStyle(wb);

            int rowIdx = 1;
            for (T item : data) {
                Row row = sheet.createRow(rowIdx++);
                for (int c = 0; c < schema.size(); c++) {
                    Column col = schema.get(c);
                    Object v = extractor.extract(item, col.key());
                    writeCell(row.createCell(c), v, dateStyle);
                }
            }
            for (int c = 0; c < schema.size(); c++) sheet.setColumnWidth(c, 5000);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            wb.dispose();
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Failed to write Excel", e);
        }
    }

    public static byte[] writeTemplate(List<Column> schema, String locale, List<List<Object>> exampleRows) {
        try (SXSSFWorkbook wb = new SXSSFWorkbook(100)) {
            SXSSFSheet sheet = wb.createSheet("Template");
            writeHeader(sheet, schema, locale, headerStyle(wb));

            CellStyle dateStyle = dateStyle(wb);
            int rowIdx = 1;
            for (List<Object> values : exampleRows) {
                Row row = sheet.createRow(rowIdx++);
                for (int c = 0; c < values.size() && c < schema.size(); c++) {
                    writeCell(row.createCell(c), values.get(c), dateStyle);
                }
            }

            // Help sheet
            SXSSFSheet help = wb.createSheet("en".equalsIgnoreCase(locale) ? "Instructions" : "Hướng dẫn");
            int helpRow = 0;
            for (Column col : schema) {
                Row row = help.createRow(helpRow++);
                row.createCell(0).setCellValue(col.header(locale));
                row.createCell(1).setCellValue(col.required() ? "required" : "optional");
                row.createCell(2).setCellValue(col.type().name());
                if (!col.allowedValues().isEmpty()) {
                    row.createCell(3).setCellValue(String.join(" | ", col.allowedValues()));
                }
            }

            for (int c = 0; c < schema.size(); c++) sheet.setColumnWidth(c, 5000);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            wb.dispose();
            return out.toByteArray();
        } catch (IOException e) {
            throw new RuntimeException("Failed to write template", e);
        }
    }

    private static void writeHeader(Sheet sheet, List<Column> schema, String locale, CellStyle style) {
        Row header = sheet.createRow(0);
        for (int i = 0; i < schema.size(); i++) {
            Cell cell = header.createCell(i);
            cell.setCellValue(schema.get(i).header(locale));
            cell.setCellStyle(style);
        }
    }

    private static void writeCell(Cell cell, Object v, CellStyle dateStyle) {
        if (v == null) return;
        if (v instanceof Number n) {
            cell.setCellValue(n.doubleValue());
        } else if (v instanceof Boolean b) {
            cell.setCellValue(b);
        } else if (v instanceof LocalDate d) {
            cell.setCellValue(d.toString());
            cell.setCellStyle(dateStyle);
        } else if (v instanceof BigDecimal bd) {
            cell.setCellValue(bd.doubleValue());
        } else if (v instanceof Collection<?> coll) {
            cell.setCellValue(coll.stream().map(Object::toString).reduce((a, b) -> a + "," + b).orElse(""));
        } else {
            cell.setCellValue(v.toString());
        }
    }

    private static CellStyle headerStyle(Workbook wb) {
        CellStyle s = wb.createCellStyle();
        Font f = wb.createFont();
        f.setBold(true);
        s.setFont(f);
        s.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        s.setFillPattern(org.apache.poi.ss.usermodel.FillPatternType.SOLID_FOREGROUND);
        return s;
    }

    private static CellStyle dateStyle(Workbook wb) {
        CellStyle s = wb.createCellStyle();
        CreationHelper ch = wb.getCreationHelper();
        s.setDataFormat(ch.createDataFormat().getFormat("yyyy-mm-dd"));
        return s;
    }

    public static <T> Function<T, Object> noop() {
        return t -> null;
    }
}
