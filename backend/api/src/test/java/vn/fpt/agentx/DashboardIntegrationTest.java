package vn.fpt.agentx;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Dashboard stats endpoint")
class DashboardIntegrationTest extends IntegrationTestBase {

    private String accessToken;

    @BeforeEach
    void login() throws Exception {
        MvcResult login = mockMvc.perform(post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "username", "admin", "password", "TestAdmin@123"))))
                .andExpect(status().isOk())
                .andReturn();
        accessToken = objectMapper.readTree(login.getResponse().getContentAsString())
                .get("accessToken").asText();
    }

    @Test
    @DisplayName("GET /dashboard/stats trả về shape đúng kể cả khi DB rỗng (count = 0)")
    void stats_empty_db() throws Exception {
        mockMvc.perform(get("/api/v1/dashboard/stats")
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totals.all").value(0))
                .andExpect(jsonPath("$.byStatus").isMap())
                .andExpect(jsonPath("$.byEnvironment").isMap())
                .andExpect(jsonPath("$.byCriticality").isMap())
                .andExpect(jsonPath("$.recentActivity").isArray());
    }

    @Test
    @DisplayName("GET /dashboard/stats không có token → 401")
    void stats_unauthorized() throws Exception {
        mockMvc.perform(get("/api/v1/dashboard/stats"))
                .andExpect(status().isUnauthorized());
    }
}
