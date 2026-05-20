package vn.fpt.agentx.inventory.importexport.common;

import java.util.Set;

import static java.util.Collections.emptySet;

public record Column(
        String key,
        String headerVi,
        String headerEn,
        boolean required,
        ColumnType type,
        Set<String> allowedValues
) {

    public Column {
        if (allowedValues == null) allowedValues = emptySet();
    }

    public static Column of(String key, String vi, String en, boolean required, ColumnType type) {
        return new Column(key, vi, en, required, type, emptySet());
    }

    public static Column ofEnum(String key, String vi, String en, boolean required, Set<String> allowed) {
        return new Column(key, vi, en, required, ColumnType.ENUM, allowed);
    }

    public String header(String locale) {
        return "en".equalsIgnoreCase(locale) ? headerEn : headerVi;
    }
}
