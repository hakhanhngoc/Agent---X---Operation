package vn.fpt.agentx.auth.dto;

public record MfaEnrollResponse(
        String secret,
        String otpAuthUri,
        String qrPngBase64
) {}
