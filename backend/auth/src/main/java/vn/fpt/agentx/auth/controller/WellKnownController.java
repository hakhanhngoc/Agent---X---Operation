package vn.fpt.agentx.auth.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * RFC 9116 — /.well-known/security.txt
 *
 * Cho phép security researcher contact team thay vì public disclosure.
 * Phase 9 pen-test sẽ chỉ định người chịu trách nhiệm + PGP key.
 */
@RestController
@RequestMapping("/.well-known")
public class WellKnownController {

    @Value("${app.security.contact-email:security@fpt.com}")
    private String contactEmail;

    @Value("${app.security.contact-page:}")
    private String contactPage;

    @Value("${app.security.expires:2027-12-31T23:59:59Z}")
    private String expires;

    @GetMapping(value = "/security.txt", produces = "text/plain; charset=utf-8")
    public String securityTxt() {
        StringBuilder sb = new StringBuilder();
        sb.append("Contact: mailto:").append(contactEmail).append("\n");
        if (contactPage != null && !contactPage.isBlank()) {
            sb.append("Contact: ").append(contactPage).append("\n");
        }
        sb.append("Expires: ").append(expires).append("\n");
        sb.append("Preferred-Languages: vi, en\n");
        sb.append("Policy: https://agentx.fpt.com.vn/security-policy\n");
        sb.append("# Báo cáo lỗ hổng bảo mật riêng tư trước khi public disclosure.\n");
        sb.append("# Vui lòng mã hoá email bằng PGP nếu chứa thông tin nhạy cảm.\n");
        return sb.toString();
    }

    @GetMapping(value = "/healthcheck", produces = MediaType.APPLICATION_JSON_VALUE)
    public String healthcheck() {
        return "{\"status\":\"UP\"}";
    }
}
