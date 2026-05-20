package vn.fpt.agentx;

import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("User management — CRUD + lock + reset password")
class UserManagementIntegrationTest extends IntegrationTestBase {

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
    @DisplayName("List roles trả ít nhất ADMIN role với permission đầy đủ")
    void list_roles() throws Exception {
        MvcResult res = mockMvc.perform(get("/api/v1/roles")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode body = objectMapper.readTree(res.getResponse().getContentAsString());
        assertThat(body.isArray()).isTrue();
        boolean foundAdmin = false;
        for (JsonNode r : body) {
            if ("ADMIN".equals(r.get("code").asText())) {
                foundAdmin = true;
                assertThat(r.get("permissions").size()).isGreaterThan(0);
            }
        }
        assertThat(foundAdmin).as("ADMIN role present").isTrue();
    }

    @Test
    @DisplayName("Full lifecycle: create → list → update → lock → reset password → soft-delete")
    void user_lifecycle() throws Exception {
        // CREATE
        Map<String, Object> create = Map.of(
                "username", "alice.test",
                "email", "alice@test.local",
                "fullName", "Alice Tester",
                "password", "StrongPass@123",
                "roleCodes", List.of("USER"),
                "forcePasswordChange", false
        );
        MvcResult created = mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(create)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.username").value("alice.test"))
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andReturn();
        long aliceId = objectMapper.readTree(created.getResponse().getContentAsString()).get("id").asLong();

        // LIST shows the new user
        mockMvc.perform(get("/api/v1/users?q=alice")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].username").value("alice.test"));

        // UPDATE fullName
        mockMvc.perform(put("/api/v1/users/" + aliceId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("fullName", "Alice Updated"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Alice Updated"));

        // LOCK
        mockMvc.perform(patch("/api/v1/users/" + aliceId + "/status")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "LOCKED"))))
                .andExpect(status().isNoContent());
        mockMvc.perform(get("/api/v1/users/" + aliceId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.status").value("LOCKED"));

        // RESET PASSWORD with force-change-next-login
        mockMvc.perform(post("/api/v1/users/" + aliceId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "newPassword", "NewStrong@456",
                                "forcePasswordChange", true))))
                .andExpect(status().isNoContent());

        // SOFT DELETE
        mockMvc.perform(delete("/api/v1/users/" + aliceId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        // Deleted user no longer in list
        mockMvc.perform(get("/api/v1/users?q=alice")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    @DisplayName("Create user với username trùng → 409")
    void create_duplicate_username() throws Exception {
        // admin already exists from bootstrap
        Map<String, Object> dup = Map.of(
                "username", "admin",
                "email", "admin2@test.local",
                "password", "StrongPass@123"
        );
        mockMvc.perform(post("/api/v1/users")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(dup)))
                .andExpect(status().isConflict());
    }

    @Test
    @DisplayName("Reset password với password yếu → 400")
    void reset_password_weak() throws Exception {
        // Need a user to reset — use admin (id will be discovered via list)
        MvcResult list = mockMvc.perform(get("/api/v1/users?q=admin")
                        .header("Authorization", "Bearer " + adminToken))
                .andReturn();
        long adminId = objectMapper.readTree(list.getResponse().getContentAsString())
                .get("content").get(0).get("id").asLong();

        mockMvc.perform(post("/api/v1/users/" + adminId + "/reset-password")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "newPassword", "weak"))))
                .andExpect(status().isBadRequest());
    }
}
