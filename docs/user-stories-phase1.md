# User Stories — Pilot Phase 1

Tài liệu draft do dev team viết để unblock sprint 0. **PM cần review + bổ sung priority, business value, edge case theo nghiệp vụ khách hàng**.

## Quy ước

- **Role**: `Admin`, `Owner`, `Viewer`. Quy tắc RBAC chi tiết xem [docs/architecture.md ADR-006](architecture.md).
- **Priority**: P0 (blocker pilot) / P1 (cần có) / P2 (nice-to-have, có thể defer).
- **Acceptance criteria** dạng Given-When-Then.
- **Story point** ước lượng theo Fibonacci (1, 2, 3, 5, 8, 13). 1 SP ≈ 0.5 ngày.

---

## EPIC 1: Authentication & User Management

### US-01: Đăng nhập với username/password
**Là** một user đã được cấp tài khoản, **tôi muốn** đăng nhập bằng username + password, **để** truy cập hệ thống. **(P0, 3 SP)**

**Acceptance criteria**:
- Given user có tài khoản ACTIVE, When nhập đúng username + password, Then nhận access token (TTL 15 phút) + refresh token (TTL 7 ngày), được chuyển đến dashboard.
- Given sai password 5 lần liên tiếp, When thử lần thứ 6, Then bị khóa 15 phút, hiển thị message i18n `auth.error.account_locked`.
- Given user có MFA bật, When đăng nhập đúng password, Then chuyển sang màn nhập OTP (chưa cấp token).
- Given user status = DISABLED, When đăng nhập, Then trả 401 message `auth.error.account_disabled`.
- Mọi attempt (success + fail) ghi vào `auth_audit_log`.

### US-02: Bật/tắt MFA (TOTP)
**Là** một user, **tôi muốn** bật MFA cho tài khoản của mình, **để** tăng bảo mật. **(P0, 5 SP)**

**Acceptance criteria**:
- User vào Profile → tab Security → click "Enable MFA".
- Hệ thống generate TOTP secret, hiển thị QR code (otpauth URL) + secret text fallback.
- User scan bằng Google Authenticator/Authy, nhập 1 OTP để xác nhận → MFA bật.
- Khi disable MFA: yêu cầu nhập OTP + password hiện tại trước khi disable.
- Role `Admin` bắt buộc bật MFA — không cho tắt.
- TOTP secret lưu encrypted (`pgcrypto`) trong `users.mfa_secret_encrypted`.

### US-03: Đổi mật khẩu
**Là** một user, **tôi muốn** đổi mật khẩu của mình, **để** giữ tài khoản an toàn. **(P0, 2 SP)**

**Acceptance criteria**:
- Yêu cầu nhập password cũ.
- Mật khẩu mới phải pass policy: ≥ 10 ký tự, có chữ hoa, chữ thường, số, ký tự đặc biệt.
- Mật khẩu mới không trùng 5 mật khẩu gần nhất (`users` có lịch sử lưu hash riêng, dùng bảng `password_history` — tạo trong V2 migration).
- Sau đổi, mọi refresh token cũ bị revoke trừ session hiện tại.
- Email thông báo gửi đến user (defer phase 3 khi có notification engine; phase 1 chỉ log audit).

### US-04: Admin tạo user mới
**Là** Admin, **tôi muốn** tạo tài khoản cho user mới, **để** cấp quyền truy cập hệ thống. **(P0, 3 SP)**

**Acceptance criteria**:
- Form: username (unique), email (unique), full name, role (multi-select), language preference.
- Hệ thống generate mật khẩu ngẫu nhiên (16 ký tự) → hiển thị 1 lần cho admin copy.
- Admin chỉ định bắt-buộc-đổi-password lần đăng nhập đầu (flag `password_changed_at = NULL`).
- User mới đăng nhập → bị redirect sang trang đổi password trước khi vào dashboard.
- Audit log entry với `action=USER_CREATED`.

### US-05: Admin khóa/mở khóa/disable user
**Là** Admin, **tôi muốn** khóa, mở khóa, hoặc disable user, **để** quản lý quyền truy cập. **(P0, 2 SP)**

**Acceptance criteria**:
- Action menu trong list user: Lock, Unlock, Disable, Enable.
- Lock: set `locked_until = NOW() + 24h` (hoặc admin chọn time).
- Disable: `status = DISABLED`, revoke tất cả refresh token, blacklist access token trong Redis.
- Không cho admin tự disable chính mình.
- Audit log.

### US-06: Admin gán role cho user
**Là** Admin, **tôi muốn** gán/bỏ role cho user, **để** quản lý phân quyền. **(P0, 2 SP)**

**Acceptance criteria**:
- Edit user → multi-select role.
- Save → cập nhật `user_role`, invalidate permission cache trong Redis.
- Audit log với `before_value` và `after_value`.

### US-07: User đổi ngôn ngữ giao diện
**Là** user, **tôi muốn** đổi ngôn ngữ vi/en, **để** dùng tiếng phù hợp. **(P0, 1 SP)**

**Acceptance criteria**:
- Trong profile + dropdown header.
- Persistence: cập nhật `users.language_pref` + cookie cho non-logged-in.
- Tất cả static text + error message đổi ngay không reload.

---

## EPIC 2: Asset Inventory — Server

### US-10: Tạo CI Server (form thủ công)
**Là** Owner hoặc Admin, **tôi muốn** đăng ký 1 server mới, **để** đưa vào quản lý. **(P0, 5 SP)**

**Acceptance criteria**:
- Form chia thành section: Định danh, Phần cứng, Phần mềm, Vận hành, Owner, Tags, Extra attributes (JSON).
- Required: `code` (unique), `name`, `hostname`, `resource_type=SERVER`, `status`, `environment`.
- Validate IP format, MAC format, RAM/CPU > 0, dates hợp lệ.
- `code` unique check tại client + server.
- Khi save thành công → redirect detail page.
- Audit log `CREATE` với full `after_value`.

### US-11: Sửa CI Server
**Là** Owner (của CI đó) hoặc Admin, **tôi muốn** sửa thông tin server, **để** giữ data chính xác. **(P0, 3 SP)**

**Acceptance criteria**:
- Owner chỉ sửa được CI mà mình là technical/business owner; Viewer không sửa được; Admin sửa tất cả.
- Optimistic locking qua cột `version` — nếu concurrent edit, hiển thị conflict error i18n.
- Audit log `UPDATE` với `before_value` + `after_value` (chỉ diff các trường thay đổi).
- Required fields không cho clear; muốn xóa CI phải dùng action Delete.

### US-12: Xóa (soft) CI Server
**Là** Admin, **tôi muốn** xóa server khỏi danh sách active, **để** dọn dẹp data cũ. **(P0, 2 SP)**

**Acceptance criteria**:
- Confirmation dialog kèm warning nếu CI đang là source/target của relationship.
- Set `ci.deleted_at = NOW()`. KHÔNG hard delete.
- CI biến mất khỏi list mặc định, nhưng admin có toggle "Show deleted" để xem + restore.
- Audit log `DELETE`.

### US-13: Xem detail CI Server
**Là** bất kỳ user nào có quyền `ci.read`, **tôi muốn** xem chi tiết server, **để** tra cứu thông tin. **(P0, 3 SP)**

**Acceptance criteria**:
- Tab: Overview (chung), Hardware, Software, Ownership, Tags, Relationships (graph), History (audit log của CI này), Extra Attributes (JSON viewer).
- Relationships tab: graph 1-2 hop (defer impact analysis sang Epic 5).
- History: paginated audit_log filter theo entity, hiển thị who/when/diff dưới dạng JSON diff viewer.

---

## EPIC 3: Asset Inventory — Database

### US-20 đến US-23
Tương tự US-10 đến US-13 nhưng cho `CiDatabase`. Field engine bắt buộc (ORACLE/MYSQL/...), port phải nằm trong [1, 65535], không lưu password (chỉ template). **(P0, mỗi US 3-5 SP)**

---

## EPIC 4: Asset Inventory — Application

### US-30 đến US-33
Tương tự cho `CiApplication`. Có thêm validate URL format cho `url`, `repository_url`. **(P0, mỗi US 3-5 SP)**

---

## EPIC 5: Search, Filter, Tag

### US-40: List & search CI
**Là** user có `ci.read`, **tôi muốn** tìm kiếm CI với nhiều tiêu chí, **để** tra cứu nhanh. **(P0, 5 SP)**

**Acceptance criteria**:
- Filter: resource_type, status, environment, criticality, owner, tags, vendor, date range (go_live, warranty_expiry).
- Free-text search: tìm trong `code`, `name`, `description`, `hostname` (cho server), `db_name` (cho DB), `app_name` (cho app) — dùng `pg_trgm` fuzzy.
- Sort multi-column.
- Paginate, mặc định 25/page, max 200/page.
- URL state: filter + sort + page nằm trong query string để share link được.
- Performance: p95 ≤ 500ms với 10k record.

### US-41: Quản lý tag
**Là** Admin hoặc Owner, **tôi muốn** tạo/sửa/xóa tag, **để** phân nhóm CI. **(P1, 3 SP)**

**Acceptance criteria**:
- Tag global (toàn hệ thống), không scope theo user.
- Tag name unique, max 64 chars, có color hex.
- Khi xóa tag, tự gỡ khỏi tất cả CI (cascade delete trong DB).

### US-42: Gắn/gỡ tag cho CI
**Là** Owner hoặc Admin, **tôi muốn** gắn nhiều tag cho 1 CI, **để** phân loại. **(P1, 2 SP)**

**Acceptance criteria**:
- Multi-select tag trong form edit CI.
- Bulk action: chọn nhiều CI → gắn/gỡ tag hàng loạt.

---

## EPIC 6: Excel Import / Export

### US-50: Export danh sách CI ra Excel
**Là** user có `ci.read`, **tôi muốn** export danh sách CI hiện tại ra Excel, **để** báo cáo. **(P0, 3 SP)**

**Acceptance criteria**:
- Export theo filter hiện tại (không phải toàn bộ DB).
- File có sheet riêng cho từng resource_type nếu mixed; hoặc 1 sheet nếu single type.
- Header tiếng Việt hoặc Anh theo `language_pref` của user.
- File ≤ 50MB hoặc ≤ 50k row (whichever first). Vượt giới hạn → message gợi ý filter.
- Audit log `EXPORT` với count + filter dùng.

### US-51: Import CI từ Excel với rollback batch
**Là** Admin hoặc Owner, **tôi muốn** import nhiều CI từ Excel, **để** nhập liệu nhanh. **(P0, 13 SP)**

**Acceptance criteria**:
- Upload file Excel (`.xlsx`), max 10MB / 10k row.
- Pre-flight: hệ thống detect resource_type từ tên sheet hoặc header.
- **Pass 1 validation (syntax)**: kiểu dữ liệu, format, required fields. Báo lỗi từng cell.
- **Pass 2 validation (business)**: code unique, owner tồn tại, foreign key hợp lệ.
- Nếu có bất kỳ lỗi nào → **KHÔNG import**, trả về error report (download Excel highlight cell lỗi).
- Nếu sạch → import trong **1 transaction**, success thì commit, exception thì rollback toàn bộ.
- Tiến độ % qua WebSocket hoặc SSE → frontend hiển thị progress bar.
- Lưu vào `import_job` table với status, error_report (JSONB), file_name, user_id.
- Audit log `IMPORT` với count.

### US-52: Xem lịch sử import
**Là** Admin, **tôi muốn** xem các job import trước, **để** truy vết. **(P1, 2 SP)**

**Acceptance criteria**:
- List `import_job` paginated, filter status + user.
- Download lại error report của job FAILED.

### US-53: Download template Excel
**Là** user sắp import, **tôi muốn** tải template Excel mẫu, **để** điền đúng format. **(P0, 2 SP)**

**Acceptance criteria**:
- Có template riêng cho mỗi resource_type, header theo `language_pref`.
- Có 1 sheet ví dụ 2-3 row mẫu + 1 sheet "Hướng dẫn" giải thích từng cột + giá trị hợp lệ.

---

## EPIC 7: Dependency Mapping (cơ bản)

### US-60: Tạo quan hệ giữa 2 CI
**Là** Owner hoặc Admin, **tôi muốn** khai báo quan hệ giữa CI, **để** thể hiện phụ thuộc. **(P0, 3 SP)**

**Acceptance criteria**:
- Trong tab Relationships của CI detail: button "Add relationship".
- Form: source (auto fill = CI hiện tại), target (search picker), type (RUNS_ON / CONNECTS_TO / DEPENDS_ON / HOSTS / USES), description.
- Không cho self-loop (source = target).
- Unique constraint: (source, target, type) — nếu trùng, hiển thị conflict message.
- Audit log.

### US-61: Xem graph dependency 1-2 hop
**Là** user có `ci.read`, **tôi muốn** thấy graph dependency của 1 CI, **để** hiểu kiến trúc. **(P0, 5 SP)**

**Acceptance criteria**:
- Cytoscape.js render graph với layout dagre.
- Hiển thị 1 hop upstream + 1 hop downstream mặc định, có toggle 2 hop.
- Node màu theo resource_type, edge label theo relationship_type.
- Click node → navigate sang CI detail.

### US-62: Impact analysis (downstream)
**Là** Owner, **tôi muốn** biết những CI nào bị ảnh hưởng nếu CI này down, **để** plan maintenance. **(P0, 5 SP)**

**Acceptance criteria**:
- Trong CI detail: tab "Impact" hoặc button "Show impact".
- API recursive CTE, max depth 10, hiển thị danh sách CI affected kèm depth.
- Graph view + list view với count theo resource_type.
- Performance ≤ 500ms cho graph 100 node.

---

## EPIC 8: Audit & Observability cơ bản

### US-70: Xem audit log
**Là** Admin (hoặc user có `audit.read`), **tôi muốn** xem audit log, **để** điều tra. **(P0, 3 SP)**

**Acceptance criteria**:
- List paginated, filter user, entity_type, action, date range.
- Click entry → xem JSON diff before/after.
- Export ra CSV cho 1 filter (max 10k row).

### US-71: Xem audit log của 1 CI
**Là** Owner hoặc Admin, **tôi muốn** xem lịch sử thay đổi của 1 CI, **để** biết ai sửa gì khi nào. **(P0, 2 SP)**

**Acceptance criteria**:
- Tab "History" trong CI detail.
- List paginated, click vào item xem diff.

### US-72: Xem audit log đăng nhập của 1 user
**Là** Admin, **tôi muốn** xem lịch sử đăng nhập của 1 user, **để** điều tra security. **(P1, 2 SP)**

**Acceptance criteria**:
- Trong user detail → tab "Auth history" → list `auth_audit_log`.
- Filter event_type, date range.

---

## Tổng ước lượng

| Epic | Stories | Tổng SP |
|---|---|---|
| 1. Auth & User | 7 | 18 |
| 2. Server CRUD | 4 | 13 |
| 3. Database CRUD | 4 | 13 |
| 4. Application CRUD | 4 | 13 |
| 5. Search/Tag | 3 | 10 |
| 6. Excel Import/Export | 4 | 20 |
| 7. Dependency | 3 | 13 |
| 8. Audit | 3 | 7 |
| **Tổng** | **32 stories** | **~107 SP** |

107 SP ÷ team 5 dev (BE+FE) ÷ velocity ~10 SP/người/sprint = **~2.1 sprint hai-tuần** ≈ **4-5 tuần thuần dev**. Cộng setup (sprint 0) + hardening (sprint 4) + UAT (sprint 5) → khớp **8 tuần pilot**. **Không có buffer** — bất kỳ scope creep nào sẽ trượt.

## Việc PM cần làm

1. **Review từng story** với SME/khách hàng để confirm acceptance criteria.
2. **Bổ sung edge case** mà dev chưa nghĩ tới (theo domain knowledge).
3. **Priority hóa**: confirm hoặc đổi P0/P1/P2.
4. **Viết thêm cho phase 2+**: 5 nhóm CI còn lại, dependency multi-hop, lifecycle workflow.
5. **Định nghĩa "Owner"** chính thức về phương diện business: ai được làm owner, quy trình đề xuất/duyệt owner.
6. **Confirm policy cụ thể**:
   - Số ký tự password min: 10? 12?
   - Lockout duration: 15p hay 30p?
   - MFA bắt buộc cho role nào ngoài Admin?
   - Password expiry: 90 ngày? Hay không expire?
   - File size limit Excel import: 10MB? 50MB?
