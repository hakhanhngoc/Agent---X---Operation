package vn.fpt.agentx.auth.entity;

public enum AuthEventType {
    LOGIN_SUCCESS,
    LOGIN_FAIL,
    MFA_SUCCESS,
    MFA_FAIL,
    LOGOUT,
    TOKEN_REFRESH,
    PASSWORD_CHANGE,
    ACCOUNT_LOCKED,
    ACCOUNT_UNLOCKED
}
