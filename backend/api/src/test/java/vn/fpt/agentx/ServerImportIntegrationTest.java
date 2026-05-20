package vn.fpt.agentx;

import com.fasterxml.jackson.databind.JsonNode;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.xssf.usermodel.XSSFSheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.transaction.TestTransaction;
import org.springframework.test.web.servlet.MvcResult;
import vn.fpt.agentx.inventory.repository.CiServerRepository;

import java.io.ByteArrayOutputStream;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@DisplayName("Server Excel import — rollback semantics")
class ServerImportIntegrationTest extends IntegrationTestBase {

    @Autowired
    private CiServerRepository serverRepo;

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
    @DisplayName("Import file hợp lệ → SUCCESS, các CI được lưu")
    void import_valid_succeeds() throws Exception {
        byte[] xlsx = buildXlsx(List.of(
                List.of("Mã CI", "Tên", "Hostname"),
                List.of("SRV-T-001", "Test Server 1", "test1.local"),
                List.of("SRV-T-002", "Test Server 2", "test2.local")
        ));

        long countBefore = serverRepo.count();

        MockMultipartFile file = new MockMultipartFile(
                "file", "test.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx);

        mockMvc.perform(multipart("/api/v1/inventory/servers/import")
                        .file(file)
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCESS"))
                .andExpect(jsonPath("$.totalRows").value(2))
                .andExpect(jsonPath("$.successCount").value(2));

        // Commit outer tx so we can read what was actually persisted
        TestTransaction.flagForCommit();
        TestTransaction.end();
        TestTransaction.start();

        assertThat(serverRepo.count()).isEqualTo(countBefore + 2);
    }

    @Test
    @DisplayName("Import file có mã trùng trong file → FAILED, không CI nào được lưu (rollback toàn batch)")
    void import_duplicate_in_file_rolls_back() throws Exception {
        byte[] xlsx = buildXlsx(List.of(
                List.of("Mã CI", "Tên", "Hostname"),
                List.of("SRV-DUP", "Server A", "a.local"),
                List.of("SRV-OK",  "Server B", "b.local"),
                List.of("SRV-DUP", "Server C", "c.local")   // duplicate code in file
        ));

        long countBefore = serverRepo.count();

        MockMultipartFile file = new MockMultipartFile(
                "file", "dup.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx);

        MvcResult result = mockMvc.perform(multipart("/api/v1/inventory/servers/import")
                        .file(file)
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.errors").isArray())
                .andReturn();

        JsonNode body = objectMapper.readTree(result.getResponse().getContentAsString());
        boolean hasDuplicateError = false;
        for (JsonNode err : body.get("errors")) {
            if ("ci.error.code_duplicate_in_file".equals(err.get("messageKey").asText())) {
                hasDuplicateError = true;
                break;
            }
        }
        assertThat(hasDuplicateError).as("duplicate error reported").isTrue();

        TestTransaction.flagForCommit();
        TestTransaction.end();
        TestTransaction.start();

        // No CI persisted — entire batch rolled back even though SRV-OK was syntactically valid
        assertThat(serverRepo.count()).as("no CI persisted").isEqualTo(countBefore);
    }

    @Test
    @DisplayName("Import file thiếu required field (hostname) → FAILED, error có rowNum + column")
    void import_missing_required_field() throws Exception {
        byte[] xlsx = buildXlsx(List.of(
                List.of("Mã CI", "Tên", "Hostname"),
                List.of("SRV-X", "Server X", "")    // empty hostname (required)
        ));

        MockMultipartFile file = new MockMultipartFile(
                "file", "missing.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", xlsx);

        mockMvc.perform(multipart("/api/v1/inventory/servers/import")
                        .file(file)
                        .header("Authorization", "Bearer " + accessToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.errors[0].column").value("hostname"))
                .andExpect(jsonPath("$.errors[0].messageKey").value("validation.field.required"));
    }

    @Test
    @DisplayName("Import không có token → 401")
    void import_unauthorized() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file", "x.xlsx", "application/octet-stream", new byte[]{1, 2, 3});
        mockMvc.perform(multipart("/api/v1/inventory/servers/import").file(file))
                .andExpect(status().isUnauthorized());
    }

    private static byte[] buildXlsx(List<List<Object>> rows) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            XSSFSheet sheet = wb.createSheet("Servers");
            for (int r = 0; r < rows.size(); r++) {
                Row row = sheet.createRow(r);
                List<Object> values = rows.get(r);
                for (int c = 0; c < values.size(); c++) {
                    Cell cell = row.createCell(c);
                    Object v = values.get(c);
                    if (v instanceof Number n) cell.setCellValue(n.doubleValue());
                    else cell.setCellValue(String.valueOf(v));
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        }
    }
}
