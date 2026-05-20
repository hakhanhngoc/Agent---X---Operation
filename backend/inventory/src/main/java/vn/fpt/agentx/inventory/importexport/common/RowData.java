package vn.fpt.agentx.inventory.importexport.common;

import java.util.Map;

public record RowData(int rowNum, Map<String, Object> values) {

    @SuppressWarnings("unchecked")
    public <T> T get(String key) {
        return (T) values.get(key);
    }

    public String getString(String key) {
        Object v = values.get(key);
        return v == null ? null : v.toString();
    }
}
