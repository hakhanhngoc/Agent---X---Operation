package vn.fpt.agentx;

import com.fasterxml.jackson.databind.JsonNode;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.HashingAlgorithm;
import dev.samstevens.totp.time.SystemTimeProvider;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("MFA enrollment flow")
class MfaEnrollmentIntegrationTest extends IntegrationTestBase {

    private String adminToken;

    @BeforeEach
    void login() throws Exception {
        MvcResult result = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "admin", "password", "TestAdmin@123"))))
                .andExpect(status().isOk())
                .andReturn();
        adminToken = objectMapper.readTree(result.getResponse().getContentAsString())
                .get("accessToken").asText();
    }

    @Test
    @DisplayName("Begin MFA enrollment trả secret + URI + qrPngBase64 không rỗng")
    void mfa_begin_returns_enrollment_data() throws Exception {
        mockMvc.perform(post("/api/v1/me/mfa/begin")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.secret").isNotEmpty())
                .andExpect(jsonPath("$.otpAuthUri").isNotEmpty())
                .andExpect(jsonPath("$.qrPngBase64").isNotEmpty());
    }

    @Test
    @DisplayName("Confirm với OTP đúng tính từ secret → mfaEnabled=true; OTP sai → 401")
    void mfa_confirm_with_valid_otp() throws Exception {
        MvcResult begin = mockMvc.perform(post("/api/v1/me/mfa/begin")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        String secret = objectMapper.readTree(begin.getResponse().getContentAsString())
                .get("secret").asText();

        // Generate a valid TOTP code from the secret using the same library backend uses
        DefaultCodeGenerator gen = new DefaultCodeGenerator(HashingAlgorithm.SHA1, 6);
        long currentBucket = new SystemTimeProvider().getTime() / 30;
        String validCode = gen.generate(secret, currentBucket);

        // Confirm with valid OTP
        mockMvc.perform(post("/api/v1/me/mfa/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("otpCode", validCode))))
                .andExpect(status().isNoContent());

        // Profile now reports mfaEnabled=true
        MvcResult me = mockMvc.perform(get("/api/v1/me")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode profile = objectMapper.readTree(me.getResponse().getContentAsString());
        assertThat(profile.get("mfaEnabled").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("Confirm với OTP sai → 401, mfaEnabled vẫn false")
    void mfa_confirm_wrong_otp() throws Exception {
        mockMvc.perform(post("/api/v1/me/mfa/begin")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/v1/me/mfa/confirm")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("otpCode", "000000"))))
                .andExpect(status().isUnauthorized());

        MvcResult me = mockMvc.perform(get("/api/v1/me")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn();
        assertThat(objectMapper.readTree(me.getResponse().getContentAsString())
                .get("mfaEnabled").asBoolean()).isFalse();
    }
}
