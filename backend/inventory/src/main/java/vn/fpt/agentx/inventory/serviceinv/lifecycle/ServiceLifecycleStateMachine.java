package vn.fpt.agentx.inventory.serviceinv.lifecycle;

import vn.fpt.agentx.inventory.serviceinv.entity.ServiceInstance.State;

import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * State machine cho Service Inventory. Transition cho phép:
 *
 * <pre>
 *  PLANNED     → DESIGNED, TERMINATED
 *  DESIGNED    → RESERVED, ACTIVE, TERMINATED
 *  RESERVED    → ACTIVE, TERMINATED
 *  ACTIVE      → SUSPENDED, TERMINATED
 *  SUSPENDED   → ACTIVE, TERMINATED
 *  TERMINATED  → (terminal)
 * </pre>
 *
 * ADMIN có thể bypass qua flag {@code force=true} ở service layer.
 */
public final class ServiceLifecycleStateMachine {

    private static final Map<State, Set<State>> ALLOWED = Map.of(
            State.PLANNED,    EnumSet.of(State.DESIGNED, State.TERMINATED),
            State.DESIGNED,   EnumSet.of(State.RESERVED, State.ACTIVE, State.TERMINATED),
            State.RESERVED,   EnumSet.of(State.ACTIVE, State.TERMINATED),
            State.ACTIVE,     EnumSet.of(State.SUSPENDED, State.TERMINATED),
            State.SUSPENDED,  EnumSet.of(State.ACTIVE, State.TERMINATED),
            State.TERMINATED, EnumSet.noneOf(State.class)
    );

    private ServiceLifecycleStateMachine() {}

    public static boolean isAllowed(State from, State to) {
        if (from == to) return false;
        return ALLOWED.getOrDefault(from, Set.of()).contains(to);
    }

    public static Set<State> nextStates(State from) {
        return ALLOWED.getOrDefault(from, Set.of());
    }
}
