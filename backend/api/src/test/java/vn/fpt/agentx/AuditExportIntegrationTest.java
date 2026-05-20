package vn.fpt.agentx;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Audit log CSV export")
class AuditExportIntegrationTest extends IntegrationTestBase {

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
    @DisplayName("Export trả CSV với BOM + header dòng đầu + Content-Disposition attachment")
    void export_csv_headers_and_content() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/audit-logs/export")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Disposition",
                        org.hamcrest.Matchers.startsWith("attachment; filename=\"audit-log-")))
                .andExpect(header().string("Content-Type",
                        org.hamcrest.Matchers.containsString("text/csv")))
                .andReturn();

        byte[] body = result.getResponse().getContentAsByteArray();
        // First 3 bytes should be UTF-8 BOM (EF BB BF) so Excel reads it as UTF-8
        assertThat(body[0] & 0xFF).isEqualTo(0xEF);
        assertThat(body[1] & 0xFF).isEqualTo(0xBB);
        assertThat(body[2] & 0xFF).isEqualTo(0xBF);

        String csv = new String(body, StandardCharsets.UTF_8);
        // Trim BOM then assert header row
        String content = csv.startsWith("﻿") ? csv.substring(1) : csv;
        assertThat(content).startsWith("occurred_at,user_id,username,action,entity_type,entity_id,ip_address,request_id,before_value,after_value");
    }

    @Test
    @DisplayName("Export không có token → 401")
    void export_unauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/audit-logs/export"))
                .andExpect(status().isUnauthorized());
    }
}
