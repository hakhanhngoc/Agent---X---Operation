package vn.fpt.agentx.inventory.itsm.adapter;

import org.springframework.stereotype.Component;
import vn.fpt.agentx.inventory.itsm.entity.ItsmConfig;

import java.util.List;
import java.util.NoSuchElementException;

@Component
public class ItsmAdapterRegistry {

    private final List<ItsmAdapter> adapters;

    public ItsmAdapterRegistry(List<ItsmAdapter> adapters) {
        this.adapters = adapters;
    }

    public ItsmAdapter forSystem(ItsmConfig.System system) {
        return adapters.stream().filter(a -> a.supports(system)).findFirst()
                .orElseThrow(() -> new NoSuchElementException("No ITSM adapter for " + system));
    }
}
