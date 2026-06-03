package vn.fpt.agentx.inventory.dto.server;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

/**
 * Request từ form "Lấy cấu hình tự động" trên trang khai báo Server.
 *
 * Lưu ý: server chưa tồn tại trong CMDB tại thời điểm này, nên credential phải
 * do FE truyền lên (không lookup từ DB). KHÔNG persist bất kỳ field nào ở đây.
 */
public record ServerProbeRequest(
        @NotBlank String ip,
        @Min(1) @Max(65535) Integer sshPort,
        @NotBlank String sshUsername,
        String sshAuthMethod,   // "PASSWORD" hoặc "SSH_KEY"
        String sshPassword,
        String sshKeyPath
) {
    public int sshPortOrDefault() {
        return sshPort != null ? sshPort : 22;
    }

    public String authMethodOrDefault() {
        return sshAuthMethod != null && !sshAuthMethod.isBlank() ? sshAuthMethod : "PASSWORD";
    }
}
