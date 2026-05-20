package vn.fpt.agentx.common.context;

import org.slf4j.MDC;

public final class RequestContext {

    public static final String REQUEST_ID_KEY = "requestId";
    public static final String USER_ID_KEY = "userId";
    public static final String USER_NAME_KEY = "userName";
    public static final String CLIENT_IP_KEY = "clientIp";

    private RequestContext() {}

    public static String getRequestId() {
        return MDC.get(REQUEST_ID_KEY);
    }

    public static void setRequestId(String requestId) {
        MDC.put(REQUEST_ID_KEY, requestId);
    }

    public static void setUser(Long userId, String userName) {
        if (userId != null) MDC.put(USER_ID_KEY, userId.toString());
        if (userName != null) MDC.put(USER_NAME_KEY, userName);
    }

    public static void setClientIp(String ip) {
        if (ip != null) MDC.put(CLIENT_IP_KEY, ip);
    }

    public static void clear() {
        MDC.clear();
    }
}
