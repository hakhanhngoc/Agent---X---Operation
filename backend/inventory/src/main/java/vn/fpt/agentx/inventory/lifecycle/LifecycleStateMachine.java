package vn.fpt.agentx.inventory.lifecycle;

import vn.fpt.agentx.inventory.entity.CiStatus;

import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * State machine cho {@link CiStatus}. Transition cho phép:
 *
 * <pre>
 *  PLANNED     → PROCURED, RETIRED
 *  PROCURED    → IN_USE, RETIRED
 *  IN_USE      → MAINTENANCE, RETIRED
 *  MAINTENANCE → IN_USE, RETIRED
 *  RETIRED     → DISPOSED
 *  DISPOSED    → (terminal)
 * </pre>
 *
 * ADMIN có thể override qua flag {@code force=true} ở service layer.
 */
public final class LifecycleStateMachine {

    private static final Map<CiStatus, Set<CiStatus>> ALLOWED = Map.of(
            CiStatus.PLANNED,     EnumSet.of(CiStatus.PROCURED, CiStatus.RETIRED),
            CiStatus.PROCURED,    EnumSet.of(CiStatus.IN_USE,    CiStatus.RETIRED),
            CiStatus.IN_USE,      EnumSet.of(CiStatus.MAINTENANCE, CiStatus.RETIRED),
            CiStatus.MAINTENANCE, EnumSet.of(CiStatus.IN_USE,    CiStatus.RETIRED),
            CiStatus.RETIRED,     EnumSet.of(CiStatus.DISPOSED),
            CiStatus.DISPOSED,    EnumSet.noneOf(CiStatus.class)
    );

    private LifecycleStateMachine() {}

    public static boolean isAllowed(CiStatus from, CiStatus to) {
        if (from == to) return false;
        return ALLOWED.getOrDefault(from, Set.of()).contains(to);
    }

    public static Set<CiStatus> nextStates(CiStatus from) {
        return ALLOWED.getOrDefault(from, Set.of());
    }
}
