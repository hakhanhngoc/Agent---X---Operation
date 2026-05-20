package vn.fpt.agentx.inventory.monitoring.source;

import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.monitoring.entity.MonitoringSourceEntity;

import java.util.List;
import java.util.NoSuchElementException;

@Component
public class MonitoringSourceRegistry {

    private final List<MonitoringSource> sources;

    public MonitoringSourceRegistry(List<MonitoringSource> sources) {
        this.sources = sources;
    }

    public MonitoringSource forType(MonitoringSourceEntity.Type type) {
        return sources.stream().filter(s -> s.supports(type)).findFirst()
                .orElseThrow(() -> new NoSuchElementException("No source for type " + type));
    }
}
