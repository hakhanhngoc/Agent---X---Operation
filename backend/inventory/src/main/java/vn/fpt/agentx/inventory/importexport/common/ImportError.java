package vn.fpt.agentx.inventory.importexport.common;

public record ImportError(
        int rowNum,         // 1-based, Excel row number (header = row 1, data starts row 2)
        String column,      // column key, null if row-level
        String messageKey,
        Object[] args
) {
    public static ImportError of(int rowNum, String column, String messageKey, Object... args) {
        return new ImportError(rowNum, column, messageKey, args);
    }

    public static ImportError row(int rowNum, String messageKey, Object... args) {
        return new ImportError(rowNum, null, messageKey, args);
    }
}
