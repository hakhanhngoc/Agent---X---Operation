package vn.fpt.agentx;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Phase 2 — 5 CI types CRUD + Excel template")
class Phase2CiTypesIntegrationTest extends IntegrationTestBase {

    private String token;

    @BeforeEach
    void login() throws Exception {
        MvcResult res = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "admin", "password", "TestAdmin@123"))))
                .andExpect(status().isOk())
                .andReturn();
        token = objectMapper.readTree(res.getResponse().getContentAsString())
                .get("accessToken").asText();
    }

    @Test
    @DisplayName("Network Device CRUD lifecycle")
    void networkDevice_lifecycle() throws Exception {
        Map<String, Object> create = Map.of(
                "code", "NET-IT-001",
                "name", "Core Switch IT-001",
                "deviceType", "SWITCH",
                "vendor", "Cisco",
                "model", "C9500",
                "mgmtIp", "10.0.250.1",
                "portCount", 48
        );
        MvcResult created = mockMvc.perform(post("/api/v1/inventory/network-devices")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.deviceType").value("SWITCH"))
                .andReturn();
        long id = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        mockMvc.perform(get("/api/v1/inventory/network-devices/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value("NET-IT-001"));

        mockMvc.perform(put("/api/v1/inventory/network-devices/" + id)
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("portCount", 96))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.portCount").value(96));

        mockMvc.perform(delete("/api/v1/inventory/network-devices/" + id)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isNoContent());
    }

    @Test
    @DisplayName("SSL Certificate create với validTo + daysUntilExpiry tính được")
    void sslCertificate_with_expiry() throws Exception {
        Map<String, Object> create = Map.of(
                "code", "SSL-IT-001",
                "name", "Test cert",
                "commonName", "*.test.local",
                "validTo", java.time.LocalDate.now().plusDays(90).toString(),
                "autoRenew", true
        );
        MvcResult res = mockMvc.perform(post("/api/v1/inventory/ssl-certificates")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode body = objectMapper.readTree(res.getResponse().getContentAsString());
        assertThat(body.get("daysUntilExpiry").asInt()).isBetween(88, 92);
        assertThat(body.get("autoRenew").asBoolean()).isTrue();
    }

    @Test
    @DisplayName("Expiring endpoint trả cert sắp hết hạn trong N ngày")
    void sslCertificate_expiring_endpoint() throws Exception {
        mockMvc.perform(post("/api/v1/inventory/ssl-certificates")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "SSL-EXP-001", "name", "Expiring soon",
                                "commonName", "expiring.test.local",
                                "validTo", java.time.LocalDate.now().plusDays(15).toString()))))
                .andExpect(status().isCreated());

        MvcResult res = mockMvc.perform(get("/api/v1/inventory/ssl-certificates/expiring?days=30")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode arr = objectMapper.readTree(res.getResponse().getContentAsString());
        assertThat(arr.isArray()).isTrue();
        assertThat(arr.size()).isGreaterThanOrEqualTo(1);
    }

    @Test
    @DisplayName("Software License — seatsAvailable + duplicate code → 409")
    void softwareLicense_seats_and_dup() throws Exception {
        Map<String, Object> create = Map.of(
                "code", "LIC-IT-001",
                "name", "Office 365 E3",
                "product", "Microsoft 365 E3",
                "licenseType", "SUBSCRIPTION",
                "seatsTotal", 100,
                "seatsUsed", 75
        );
        MvcResult res = mockMvc.perform(post("/api/v1/inventory/software-licenses")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.seatsAvailable").value(25))
                .andReturn();
        assertThat(res.getResponse().getStatus()).isEqualTo(201);

        mockMvc.perform(post("/api/v1/inventory/software-licenses")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Cloud Resource với tagsJson lưu được")
    void cloudResource_tagsJson() throws Exception {
        Map<String, Object> create = Map.of(
                "code", "CLD-IT-001",
                "name", "Prod EC2",
                "provider", "AWS",
                "resourceKind", "EC2",
                "region", "ap-southeast-1",
                "instanceType", "t3.medium",
                "tagsJson", Map.of("env", "prod", "team", "platform")
        );
        MvcResult res = mockMvc.perform(post("/api/v1/inventory/cloud-resources")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isCreated())
                .andReturn();
        JsonNode body = objectMapper.readTree(res.getResponse().getContentAsString());
        assertThat(body.get("tagsJson").get("env").asText()).isEqualTo("prod");
    }

    @Test
    @DisplayName("Storage — usedTb > capacityTb sẽ bị DB check constraint từ chối")
    void storage_used_over_capacity_rejected() throws Exception {
        Map<String, Object> create = Map.of(
                "code", "STO-IT-001",
                "name", "Bad storage",
                "storageType", "SAN",
                "capacityTb", 10,
                "usedTb", 20  // > capacity → DB constraint chk_storage_used
        );
        // Service không validate ở app, để DB enforce. Expect 500 hoặc tương tự.
        mockMvc.perform(post("/api/v1/inventory/storage")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().is5xxServerError());
    }

    @Test
    @DisplayName("Tất cả 5 type — template endpoint trả XLSX")
    void all_types_template_endpoint() throws Exception {
        String[] paths = {
                "/api/v1/inventory/network-devices/template",
                "/api/v1/inventory/storage/template",
                "/api/v1/inventory/ssl-certificates/template",
                "/api/v1/inventory/software-licenses/template",
                "/api/v1/inventory/cloud-resources/template"
        };
        for (String path : paths) {
            mockMvc.perform(get(path + "?lang=vi")
                            .header("Authorization", "Bearer " + token))
                    .andExpect(status().isOk());
        }
    }

    @Test
    @DisplayName("Upstream impact endpoint hoạt động")
    void upstream_impact_endpoint() throws Exception {
        // Tạo 2 CI: app (downstream) + db (upstream)
        MvcResult dbRes = mockMvc.perform(post("/api/v1/inventory/databases")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "DB-IMP-001", "name", "Upstream DB",
                                "dbName", "test_db", "engine", "POSTGRESQL"))))
                .andExpect(status().isCreated())
                .andReturn();
        long dbId = objectMapper.readTree(dbRes.getResponse().getContentAsString()).get("id").asLong();

        MvcResult appRes = mockMvc.perform(post("/api/v1/inventory/applications")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "code", "APP-IMP-001", "name", "Downstream App",
                                "appName", "test-app"))))
                .andExpect(status().isCreated())
                .andReturn();
        long appId = objectMapper.readTree(appRes.getResponse().getContentAsString()).get("id").asLong();

        // app DEPENDS_ON db
        mockMvc.perform(post("/api/v1/inventory/relationships")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "sourceCiId", appId, "targetCiId", dbId,
                                "relationshipType", "DEPENDS_ON"))))
                .andExpect(status().isCreated());

        // Upstream của app = [db]
        mockMvc.perform(get("/api/v1/inventory/relationships/dependencies/" + appId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].ciId").value(dbId));

        // Downstream của db = [app]
        mockMvc.perform(get("/api/v1/inventory/relationships/impact/" + dbId)
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].ciId").value(appId));
    }
}
