# EduShare · Giai đoạn 3 — Chuẩn bị triển khai

**17/12/2026 · Nền `a9ddf05` · Nhánh `chore/ci-quality-security`**

**Giai đoạn 3 đã triển khai B28 và kiểm thử MySQL 8.4.11 cục bộ.** Kết quả audit Aiven, tích hợp Flyway và thứ tự chuyển AWS tại mục 13. Chờ kết quả GitHub trên SHA mới và đối chiếu dữ liệu AWS sau restore để nghiệm thu.

## 1. Kết quả và ranh giới

| Kiểm tra | Bằng chứng |
|---|---|
| Backend, Java 21.0.8, Maven Wrapper 3.9.16 | `clean verify` đạt trong 4 phút 14 giây, Surefire 259/259, 0 bỏ qua. Checkstyle 433 file, 0 lỗi, 0 cảnh báo |
| JaCoCo | Dòng 70,32% (6062/8620), nhánh 48,42% (2155/4451), lệnh 69,50%, phương thức 67,82%, lớp 91,19% |
| Frontend, Node 22.21.1, npm 10.9.4 | `npm ci`, build đạt, Vitest 181/181, 0 bỏ qua. ESLint 154 file, 0 lỗi, 0 cảnh báo. Vite còn cảnh báo chunk trên 500 kB |
| Security Scan | Trivy 0.77.0 `--enforce` đạt. 0 lỗ hổng ở cả 5 mức, 2 kết quả HIGH là fixture test đã kiểm tra theo hash, 0 ứng viên secret cần rà soát mới |
| Công cụ CI | actionlint 1.7.12 đạt, 8 test Python đạt. Tạo được báo cáo đã lọc cho hai module |
| MySQL không có bảng | V2 gặp lỗi 1146 khi ALTER `email_verifications`. Chứng minh thiếu tiền đề |
| MySQL với DDL tham chiếu | 47 entity, 50 bảng, 457 cột. Xem mục 2 và phụ lục |
| V28 với dữ liệu tổng hợp | Đạt ca hợp lệ, chặn xung đột, khôi phục bản sao thành công. Chỉ dùng tập con schema |
| Flyway, dựng từ zero và nâng cấp toàn hệ thống | Chưa chạy. Không có lịch sử Flyway đã xác minh để chứng minh migration chỉ thực hiện một lần |
| CI Giai đoạn 3, staging thật, production thật | Chưa chạy. Các tên profile dưới đây chỉ được thử cục bộ |

Không kết nối database của người dùng. Không đổi nội dung, tên, thứ tự hoặc checksum SQL lịch sử. Không dùng `ddl-auto=update` hay `create-drop` trên MySQL. Không thay workflow, ngưỡng bảo mật, proxy, kiến trúc ứng dụng hoặc triển khai hạ tầng.

## 2. Database hiện tại

Kiểm tra [28 file SQL](backend/edushare/src/main/resources/db/migration), mapping và quan hệ JPA trong `org.example.edushare`. POM dùng Spring Boot 4.1.3, Hibernate 7.4.15.Final, MySQL Connector/J 26.10.0 (đối chiếu cây dependency và thư viện trong JAR). Không tìm thấy trình chạy Flyway/Liquibase trong project. Số thứ tự trong Git không chứng minh SQL đã chạy ở môi trường nào.

### 2.1. Schema mà ứng dụng cần

Dùng 47 lớp `@Entity` cùng converter, `MySQLDialect`, `SpringImplicitNamingStrategy` và `PhysicalNamingStrategySnakeCaseImpl` để **xuất script ở thư mục tạm**. Tắt truy cập JDBC metadata và đặt JPA database action bằng `none` lúc xuất. Nạp DDL kiểm thử bằng client MySQL vào schema rỗng riêng. Kết quả từ information_schema có 50 bảng kể cả bảng liên kết, 457 cột, 95 FK, 29 ràng buộc UNIQUE, 10 CHECK và 176 index tính cả PK, UNIQUE và index MySQL tự tạo. Hibernate khai báo 55 lệnh CREATE INDEX riêng. Phụ lục liệt kê PK, quan hệ, unique, index và check từng bảng.

**16 bảng không có CREATE TABLE trong lịch sử hiện tại** gồm `users`, `profiles`, `role`, `permission`, `users_roles`, `role_permissions`, `faculties`, `majors`, `major_subjects`, `subjects`, `email_verifications`, `documents`, `document_moderations`, `document_interactions`, `document_discussion_comments`, `document_discussion_likes`. Không thể suy ngược V1 chỉ bằng cách lấy DDL cuối. V2, V7–V10 và V12 cần cột cũ nay đã biến mất.

Có các sai khác cần xử lý khi thống nhất schema chuẩn.

- V16 lưu FK đến báo cáo, phiên bản bài và tài liệu, có `ck_ai_report_target`, index hàng đợi và các index tra cứu. Mapping AI có trường ID đơn nên Hibernate không tự sinh đủ các quan hệ hay điều kiện này. V24 có FK `notifications.actor_id` nhưng DDL mapping chỉ có FK người nhận.
- V3, V6 và V17 có quy tắc `ON DELETE CASCADE` cần kiểm tra riêng. Các index như `idx_refresh_token_expiry`, `idx_content_report_quiz`, `idx_email_verification_current` và `idx_document_moderation_version` cần so khóa theo **thứ tự cột**, không chỉ tên. Một số index FK được MySQL tự tạo. Một số index V8 đã được chủ động thay ở V12.
- Kiểm tra cả khác biệt ENUM/VARCHAR, BIT/BOOLEAN, UUID và độ dài ID, collation, timezone, giá trị mặc định, NULL, hành vi ON UPDATE/DELETE và tính toàn vẹn liên bảng. `validate` thành công trên DDL tham chiếu chỉ chứng minh tương thích mapping, chưa chứng minh schema lịch sử tương đương hay dữ liệu đúng.

### 2.2. Thứ tự, phụ thuộc và rủi ro

Có 27 số phiên bản từ 2 tới 28. Hai dòng V22 dưới đây giữ nguyên tên file. Đây là bản phân tích để rà soát, không phải danh sách lệnh chạy tự động.

| Phiên bản | Tiền đề, tác động và việc phải kiểm tra |
|---|---|
| V2 | Cần `email_verifications` với OTP, lần thử, mốc thời gian và user. Thêm loại, trạng thái, thời điểm gửi, index. Đặt mã cũ thành REGISTER/EXPIRED và xóa mốc xác minh, giữ cột used |
| V3 | Cần users. Cho phép password NULL, tạo user_auth_providers và backfill LOCAL cho tài khoản có password. Kiểm tra hai khóa unique |
| V4 | Tạo invalidated_tokens theo ID và thời gian hết hạn. Cần tên bảng còn trống |
| V5 | Tạo notifications tham chiếu users, hai index theo người nhận, ban đầu còn document_id |
| V6 | Tạo subject_follows cần users và subjects. Unique theo cặp và FK cascade. IF NOT EXISTS không bảo đảm tương thích các index đã có |
| V7 | Cần documents cũ. Thêm thời điểm hoàn tất scan và gửi duyệt |
| V8 | Cần documents, subjects, users. Thêm latest/published, lock và bảng document_versions. Unique theo tài liệu và số phiên bản |
| V9 | Dùng V7/V8 cùng document_moderations. Chép dữ liệu bản 1, lấy quyết định duyệt gần nhất, gắn con trỏ và FK. Kiểm tra hòa thời điểm và bản đã duyệt nhưng chưa CLEAN |
| V10 | Cần bảng tài liệu, thảo luận, tương tác, duyệt, notifications và follows. Đọc metadata, gỡ rồi dựng FK qua procedure và SQL động. Đổi qua VARBINARY, 16 byte thành LOWER(HEX(...)), kết thúc VARCHAR. Kiểm tra khóa trùng, FK ngoài phạm vi, DELIMITER và quyền routine |
| V11 | Cần users, documents. Tạo posts, post_versions, post_version_images và post_version_documents, FK vòng qua hai con trỏ phiên bản |
| V12 | Chỉ sau khi đối soát V9. Đổi trạng thái, gỡ FK subject theo metadata, **bỏ 16 cột documents**, thay index, thêm CHECK số lượt, điểm và version. Kiểm tra giá trị và orphan trước DDL |
| V13 | Sau V11. Đổi ID hai loại đính kèm từ BIGINT tự tăng sang VARCHAR, thêm created_at và post_image_uploads. Không tự sinh lại UUID cho ID số đã có |
| V14 | Sau V11 và users. Tạo post_moderations gắn bài, phiên bản và người xử lý |
| V15 | Cần profiles. Thêm object key và MIME ảnh đại diện |
| V16 | Cần post_versions và document_versions. Tạo ai_moderation_reports, ai_moderation_document_results, CHECK loại đích, dedupe, FK và index |
| V17 | Cần users. Tạo refresh_tokens với hash unique, thời hạn, thu hồi, thông tin thiết bị cũ |
| V18 | Sau V8/V16. Thêm cờ và index auto_moderation_pending. Chuyển job PENDING cũ sang SKIPPED, xóa thời điểm retry/claim |
| V19 | Sau V16. Bổ sung model_used trên cả hai bảng AI |
| V20 | Cần comment tài liệu, users, tài liệu và bài kèm phiên bản. Thêm hidden và content_reports với các FK cùng index |
| V21 | Cần users, subjects, documents. Tạo 6 bảng upload ảnh quiz, quiz, câu hỏi, lựa chọn, lượt làm, câu trả lời. Kiểm tra thứ tự và điểm |
| V22__add_quiz_report_and_hidden_fields | Sau V20/V21. Thêm hidden_at/reason/by cho quiz và quiz_id vào báo cáo, FK và index |
| V22__post_review_sessions | Cần V5/V8–V13/V16. Gắn phiên bản và hash snapshot tài liệu từ latest, tạo post_review_decisions, post_review_events, post_activity_events, thêm notification post_id và các trường AI nội dung. Rà hàng không join được |
| V23 | Sau V5 và nghiệp vụ thông báo bài viết. Thu hẹp type sang ENUM 12 giá trị, kiểm tra giá trị ngoài danh sách trước khi đổi |
| V24 | Cần profiles, users, notifications. Mở rộng hồ sơ, tạo friendships, user_blocks và thêm actor/target cho thông báo |
| V25 | Cần posts, users và V20. Thêm save_count, post_reactions, post_saves, post_comments lồng nhau, post_comment_likes, liên kết báo cáo với comment |
| V26 | Cần users, documents, quizzes. Tạo conversations, conversation_participants, chat_messages. Kiểm tra khóa cặp và index hội thoại |
| V27 | Cần V26 và users. Tạo chat_message_deletions theo người dùng và tin nhắn, unique theo cặp |
| V28 | MySQL ≥ 8.0.16, cần users, V5, V8, V11, V16, V17, V22 post và V24. Dừng writer cũ, backup đã thử khôi phục, kiểm tra dữ liệu trước khi bỏ cột |

**Riêng V28.** Script dùng CHECK và JSON_TABLE. Mỗi scope phải là mảng, phần tử đúng hình dạng, trạng thái hợp lệ, phiên bản tài liệu tồn tại, không mâu thuẫn kết quả chi tiết. Kiểm tra trùng cặp report/version ngay cả ở bảng đích. Giữ kết quả chi tiết, chỉ thêm hàng còn thiếu với mức UNKNOWN. Kiểm tra xung đột và tính đầy đủ cặp target trước/sau backfill DOCUMENT, POST và USER. Kiểm tra thêm target có tồn tại theo loại và trường hợp thiếu dữ liệu vì guard của V28 không chứng minh mọi liên kết đa hình.

Mười cột có thể mất gồm `users.last_login_at` nếu có, `posts.deleted_at`, `post_version_documents.document_version_lock_version`, `refresh_tokens.device_name/ip_address/user_agent/last_used_at`, `ai_moderation_reports.scope_json`, `notifications.document_id/post_id`. Không chạy lại V28 trên schema sau khi bỏ cột. [DDL MySQL có thể implicit commit](https://dev.mysql.com/doc/refman/8.0/en/implicit-commit.html). Khi một lệnh thất bại, dừng triển khai và kiểm tra trạng thái thực thay vì giả định rollback transaction đã phục hồi mọi bảng.


## 3. Quyết định về Flyway và đường nâng cấp

**Thiết kế ban đầu trước khi nhận file audit Aiven.** Không có V1. Hai file cùng V22 tạo thay đổi độc lập, đều có dấu vết trong nghiệp vụ hiện tại. Bản xuất ở mục 11 có dấu vết cấu trúc của cả hai V22. Chưa biết môi trường nào đã chạy file nào, áp dụng thủ công hay có lịch sử nằm ngoài phạm vi xuất. Cấu hình quét thẳng `db/migration` sẽ có phiên bản trùng. Bỏ qua các phiên bản cũ bằng baseline không giải quyết được nguồn script trùng.

- Sau khi duyệt, dùng `org.springframework.boot:spring-boot-starter-flyway` và `org.flywaydb:flyway-mysql` theo BOM Spring Boot 4.1.3 (thuộc tính `flyway.version` là 12.4.0), kiểm thử với đúng phiên bản MySQL đích. Xem [cấu hình chính thức của Spring Boot](https://docs.spring.io/spring-boot/how-to/data-initialization.html). Giữ một cơ chế tạo schema. Tài khoản chạy migration riêng có quyền DDL theo yêu cầu, tài khoản ứng dụng chỉ có quyền dữ liệu cần thiết.
- Với đường lịch sử mới đã duyệt, đặt rõ `spring.flyway.locations=classpath:db/verified`, tách khỏi 28 file bất biến. Giữ `baseline-on-migrate=false`, `validate-on-migrate=true`, `clean-disabled=true`. Chưa thêm dependency, thư mục, script hay cờ Flyway vào repo. Không tự mở migration cho H2.
- **Database trống** dùng [baseline migration](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/baseline-migrations) dự kiến `B28__verified_schema.sql` nếu xác nhận schema chuẩn sau V28. Soạn từ DDL đã đối chiếu, gồm đầy đủ FK vòng, index, CHECK, collation và dữ liệu tham chiếu được duyệt. Giữ riêng phần seed hiện có của ứng dụng, không sao chép tài khoản. Thử dựng sạch, chạy các phiên bản kế tiếp từ V29 nếu mốc 28 được chấp thuận.
- **Database sau V28 chưa có lịch sử Flyway** cần đối chiếu từng đối tượng và dữ liệu chuyển đổi, sao lưu, thử restore, rồi mới xem xét lệnh `baseline` thủ công với `baselineVersion=28` trên đúng schema đã phê duyệt. Lệnh này ghi mốc, không tạo bảng nghiệp vụ và không bổ sung phần thiếu của một V22.
- **Database cũ hoặc lệch schema** cần xác nhận mốc, đầy đủ cả hai V22, các DDL thủ công và thay đổi dữ liệu. Dựng bản đại diện cùng dữ liệu giả, viết đường chuyển tiếp có điều kiện cho đúng phần còn thiếu, đối chiếu với schema chuẩn trước khi ghi mốc. Nếu đã có lịch sử Flyway, bảo tồn tập script, version, nội dung và checksum thực đã áp dụng. Giải quyết xung đột theo từng lịch sử đã duyệt trước khi chọn location. Không chuyển thẳng sang location mới gây thiếu lịch sử, không `repair`, không baseline lại.
- **Chạy lặp** trên từng database thử nghiệm đã kiểm chứng nguồn. Lần đầu chạy `info`, `migrate`, `validate`, kiểm tra dữ liệu và Hibernate. Ghi metadata, lịch sử thành công và số hàng. Lần hai chạy lại qua Flyway, đòi hỏi 0 pending, 0 migration mới, lịch sử và dữ liệu ổn định. Thử checksum sai trong bản thử riêng để chắc chắn có chặn. Không gọi lại file SQL phá hủy trực tiếp.

### 3.1. Chủ dự án cần xác nhận

1. Xác nhận bản schema-only đã nhận có phải mốc chuẩn, MySQL đích có phải 8.4.11 và cung cấp `sql_mode`, `lower_case_table_names` và múi giờ. Cho biết có bảng lịch sử hay từng tạo bảng bằng Hibernate, công cụ khác hoặc chạy SQL tay.
2. Xác nhận tên, thứ tự, checksum nếu có và kết quả chạy của từng V22, V12 và V28 hoặc cho biết phần lịch sử đã mất, bao gồm trường hợp dừng giữa chừng. Xác nhận các thay đổi ngoài Git, môi trường cũ cần hỗ trợ và nguồn chuẩn khi SQL khác mapping.
3. Duyệt baseline, dữ liệu tham chiếu, quyền migrator, kế hoạch dừng ghi, thời hạn giữ backup và điều kiện phục hồi trước khi áp dụng. Chưa có phê duyệt tác động database đang sử dụng.

**Cách tự xuất của chủ dự án.** Chỉ khi được phép, đặt các biến PowerShell dưới đây thành host, cổng, tên tài khoản đọc metadata, đường dẫn đích mới nằm ngoài Git và tên schema. `--password` sẽ hỏi tương tác. Không gửi mật khẩu, URL có credential, dump dữ liệu hoặc file cấu hình cá nhân.

```powershell
mysqldump --no-defaults --host=$DbHost --port=$DbPort --user=$DbUser --password --no-data --no-tablespaces --set-gtid-purged=OFF --routines --events --triggers --result-file=$SchemaFile $DbName
```

Rà soát thủ công trước khi chia sẻ, loại bỏ DEFINER, tài khoản, thông tin kết nối, dữ liệu riêng và literal nhạy cảm trong view, routine, event, comment hay default. Nếu có bảng lịch sử, chỉ cần metadata sau, bỏ thông tin nhạy cảm nếu có. Nếu thiếu bảng, gửi nhật ký thực thi đã lọc hoặc ghi rõ phần chưa biết.

```sql
SELECT VERSION(), @@sql_mode, @@character_set_database, @@collation_database,
       @@lower_case_table_names, @@time_zone;
-- Chỉ chạy câu sau khi đã xác minh có bảng này.
SELECT installed_rank, version, script, checksum, success
FROM flyway_schema_history ORDER BY installed_rank;
```

## 4. Kiểm chứng MySQL độc lập

Docker CLI có context `desktop-linux` nhưng không kết nối được Engine khi kiểm tra. Chưa chạy Testcontainers. Dùng MySQL Server **8.0.40** cài sẵn để thử CHECK thực thi và JSON_TABLE. Đây là phiên bản của lab, chưa xác nhận phiên bản đích. Khởi tạo tiến trình mới bằng `--no-defaults`, thư mục dữ liệu và cổng ngẫu nhiên riêng, chỉ bind loopback, tắt X Protocol và binlog. Đối chiếu PID và cổng trước kết nối, xác nhận lại `@@datadir` và `@@port` trước khi thử. Dùng khóa và tài khoản tạm, dữ liệu giả, dừng tiến trình riêng sau kiểm tra. Các thử nghiệm dưới đây chạy thủ công bằng chương trình tạm ngoài repo.

| Ca thử | Kết quả thực tế |
|---|---|
| Bắt đầu V2 trên database rỗng | MySQL 1146. Không có đường chạy sạch từ bộ file hiện tại |
| Nạp DDL tham chiếu ở schema trống khác | Đạt. Đối chiếu 55/55 index theo bảng, tên và thứ tự cột. Rating 6 bị chặn 3819, email trùng 1062, users_roles mồ côi 1452 |
| Nâng cấp một phần trước V28 | Dùng `src/test/resources/db/entity-cleanup-legacy.sql` và V16 tạo phần AI trên lab. V28 giữ kết quả chi tiết LOW/COMPLETED và tóm tắt của dv1, bổ sung dv2 UNKNOWN/SKIPPED. Ba thông báo nhận đúng DOCUMENT, POST, USER. Đã kiểm tra bỏ 10 cột trên fixture |
| Dữ liệu xung đột | Bản sao có cùng thông báo chứa document_id và post_id bị chặn 3819. Cột document_id vẫn còn tại điểm kiểm tra |
| Khôi phục | Dump fixture trước V28, phục hồi vào database mới rồi dump cùng tùy chọn, trùng từng byte (10.225 byte). Chỉ chứng minh khôi phục fixture |
| Khởi động JAR hai lần với cùng schema tham chiếu | `staging` rồi `production`, chỉ cấp SELECT, INSERT, UPDATE, DELETE trên schema lab. Hibernate validate đạt cả hai lần, mỗi lần 0 user, 2 role, 41 permission, 50 bảng. Số cột và số cột PK theo bảng ổn định. Không sinh admin mẫu dù có đặt cờ dev |
| HTTP thực qua loopback | Cả hai profile trả UP cho hai GET probe. Discovery, env, health tổng và notifications bị chặn khi ẩn danh. Không thấy các giá trị thử đã đối chiếu của mật khẩu DB, hai khóa HS512, secret R2 và mật khẩu admin trong log |
| Tính lặp của migration | Chưa thể kết luận. Hai lần mở JAR không kích hoạt trình chạy SQL. Chưa chạy đường nâng cấp đầy đủ từ database cũ tới JAR hiện tại |

**Quy trình trước DDL phá hủy.** Dừng writer, worker và DDL cạnh tranh. Kiểm tra InnoDB, dung lượng, quyền, khóa và số liệu đối chiếu. Trong lab dùng [mysqldump](https://dev.mysql.com/doc/refman/8.0/en/mysqldump.html) với `--single-transaction --no-tablespaces --set-gtid-purged=OFF --hex-blob --order-by-primary --skip-dump-date --skip-comments`. Lưu cả schema và dữ liệu, khác với bản chỉ cấu trúc ở mục 3. Với môi trường đích phải xét GTID, routine, event, trigger, quyền, mã hóa, băm kiểm tra, thời hạn và quyền truy cập bản sao. Thử restore vào instance cách ly, kiểm tra FK, số hàng, điều kiện dữ liệu, và ứng dụng tương ứng trước khi cho phép chạy. Nếu lỗi, dừng ghi, giữ hiện trạng để điều tra, khôi phục vào đích riêng và chỉ chuyển lại sau khi xác minh và được phê duyệt. Không ghi đè trực tiếp môi trường đang sử dụng.

## 5. Profile, bảo vệ và health check

| Môi trường | Cấu hình và giới hạn |
|---|---|
| Chung | `application.yaml` dùng port 8080, context `/edushare`, JDBC UTC, tắt Open Session in View và show-sql. Import `probes.yaml`. Không tự bật dev |
| Development | `application-dev.yaml` hiện có, kích hoạt rõ `dev` cho HTTP local, hai cookie không Secure. Giữ nguyên guard `dev & !staging & !prod & !production` và cờ tạo mẫu mặc định tắt |
| Testing | `src/test/resources/application.yaml` chỉ có trên classpath test, mặc định test, H2 memory ở MODE=MySQL, create-drop trên H2, import cùng cấu hình probe. Không khởi động JAR vận hành bằng profile test |
| Staging | `application-staging.yaml` import `deployment.yaml`. Yêu cầu DB, khóa, thông số R2 và CORS riêng. `ddl-auto=validate`, SQL init never, cookie Secure |
| Production | `application-production.yaml` import cùng file, nhận cấu hình độc lập. Group `prod` kích hoạt production. Không dùng chung database, credential hay bucket với staging |

`DeploymentConfig` kiểm tra trước khi tạo DataSource với profile triển khai. Chặn kết hợp dev/test, một số override tạo hoặc sửa schema qua JPA/Hibernate, SQL init, cookie không Secure, thuộc tính bắt buộc trống và hai khóa HS512 quá ngắn. Vẫn cần giới hạn quyền DB và kiểm soát quyền truyền cấu hình. `AuthorizationDataInitializer` vẫn bảo đảm role và có thể gán ADMIN cho **tài khoản đã có** nếu đặt `APP_ADMIN_EMAIL`. Chỉ cấp biến này sau phê duyệt. Không nhầm với tạo admin mẫu.

`SecurityConfig` giữ xác thực, CSRF và các route công khai hiện hữu. HTTP và WebSocket dùng danh sách origin cụ thể. Profile triển khai chỉ chấp nhận HTTPS, không nhận wildcard, userinfo, path kể cả dấu / cuối, query hoặc fragment. Cookie XSRF-TOKEN dùng cùng cờ Secure với access cookie. Đã bỏ email khỏi log đăng nhập, khởi tạo quyền, gửi OTP. Tránh in exception SMTP gốc, SQL và bind, loại stack trace mặc định trên console triển khai và hạn chế chi tiết lỗi HTTP. Không coi đây là bộ lọc mọi thông điệp thư viện. Giữ log riêng có phân quyền, không bật debug hay ghi header, cookie, payload, khóa hoặc URL chứa credential. Khi cần điều tra, dùng log đã lọc trên môi trường cách ly.

### Probe của Actuator

Dùng [health groups của Spring Boot](https://docs.spring.io/spring-boot/reference/actuator/endpoints.html), chỉ cấp quyền đọc health, tắt discovery, chi tiết, components và health mail. Chỉ hai đường dẫn GET sau được phép đọc ẩn danh trong nhóm Actuator.

| Đường dẫn từ gốc máy chủ | Tín hiệu | Hành động |
|---|---|---|
| `/edushare/actuator/health/liveness` | `livenessState` | Kiểm tra tiến trình. Không khởi động lại chỉ vì DB hoặc AI lỗi |
| `/edushare/actuator/health/readiness` | `readinessState,db` | Chỉ nhận lưu lượng khi ứng dụng sẵn sàng và DataSource kết nối được |

`HealthProbeTest` dùng MockMvc qua Spring Security. Bình thường HTTP 200 với `{"status":"UP"}`. Khi giả lập SQLException từ DataSource, readiness trả 503 và DOWN, liveness vẫn 200. Kiểm tra chặn discovery, health tổng, health/db, env, configprops, heapdump, POST probe và GET notifications chưa đăng nhập. `DeploymentConfigTest` kiểm tra hai profile, override, trộn profile và origin. Không mở toàn bộ `/actuator/**` qua cổng công cộng.

MySQL là điều kiện nhận request toàn ứng dụng. R2 cần cấu hình lúc khởi động, nhưng tính khả dụng của R2, ClamAV, Gotenberg, SMTP, OAuth và AI liên quan chức năng riêng. Probe UP không đảm bảo upload, quét tệp, chuyển đổi, gửi OTP, đăng nhập Google hay AI hoạt động. Cần kiểm tra từng chức năng trên môi trường thử được cấp quyền, không bỏ qua kiểm tra tệp khi dịch vụ lỗi.

## 6. Danh mục biến môi trường

### 6.1. Backend · runtime

Áp dụng cho dev, staging và production trừ khi ghi khác. Test H2 dùng cấu hình riêng. **Secret** phải cấp từ kho bí mật hoặc môi trường tiến trình được bảo vệ. **Nội bộ** là cấu hình không phải mật khẩu nhưng cần giới hạn công khai. **Công khai** không dùng để xác thực. Mặc định trong mỗi dòng theo thứ tự biến. Biến tùy chọn nên để chưa khai báo nếu muốn dùng fallback. Chuỗi trống có thể ghi đè mặc định.

| Biến | Loại | Yêu cầu và mặc định |
|---|---|---|
| `SPRING_PROFILES_ACTIVE` | Công khai | Chỉ định dev, staging hoặc production khi chạy. Không có mặc định dev |
| `SERVER_PORT`, `SERVER_ADDRESS` | Nội bộ | Override chuẩn Spring tùy chọn, 8080 và địa chỉ bind theo server. Giới hạn giao diện khi thử |
| `DB_URL`, `DB_USERNAME` | Nội bộ | Bắt buộc khi triển khai. Local giữ `jdbc:mysql://localhost:3307/edushare` và root để tương thích, nên cấp tài khoản riêng. Không nhúng password trong URL |
| `DB_PASSWORD` | Secret | Bắt buộc, không fallback |
| `JPA_DDL_AUTO` | Nội bộ | Tùy chọn local, validate. Hai profile triển khai cố định validate |
| `JWT_SECRET_KEY`, `GOOGLE_LINK_TOKEN_SECRET` | Secret | Bắt buộc, hai khóa ngẫu nhiên riêng, mỗi khóa tối thiểu 64 byte UTF-8 cho HS512, kể cả khi chưa dùng OAuth |
| `JWT_ACCESS_DURATION_SECONDS`, `JWT_ISSUER` | Công khai | Tùy chọn, 900 và edushare |
| `GOOGLE_CLIENT_ID`, `GOOGLE_LINK_TOKEN_EXPIRATION_MINUTES` | Công khai | ID trống, cần khi bật đăng nhập Google và phải khớp frontend. Hạn link mặc định 10 phút |
| `OTP_HMAC_SECRET` | Secret | Bắt buộc trên staging và production. Cấu hình chung còn fallback JWT khi bỏ biến, nên đặt khóa độc lập ở dev |
| `OTP_LENGTH`, `OTP_EXPIRATION_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_RESENDS` | Công khai | Tùy chọn, 6, 5 phút, 5, 60 giây, 5 |
| `APP_ADMIN_EMAIL` | Nội bộ | Tùy chọn, trống. Có thể cấp quyền quản trị, kiểm soát như cấu hình đặc quyền |
| `DEV_ADMIN_ENABLED`, `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD` | Nội bộ, nội bộ, secret | Chỉ dev, false. Cả email và mật khẩu bắt buộc khi bật. Không cấp cho môi trường triển khai |
| `CORS_ALLOWED_ORIGINS` | Công khai | Triển khai bắt buộc, danh sách origin HTTPS phân cách dấu phẩy. Local mặc định http://localhost:3000 và http://localhost:5173 |
| `AUTH_COOKIE_NAME`, `AUTH_COOKIE_PATH`, `AUTH_COOKIE_SAME_SITE`, `AUTH_COOKIE_SECURE` | Công khai | Tùy chọn, access_token, /, Lax, true. Dev ghi đè false cho Secure, triển khai cố định true |
| `REFRESH_COOKIE_NAME`, `REFRESH_COOKIE_PATH`, `REFRESH_COOKIE_DOMAIN`, `REFRESH_COOKIE_SAME_SITE`, `REFRESH_COOKIE_SECURE` | Công khai | Tùy chọn, refresh_token, /, trống (host-only), Lax, true. Secure theo cùng quy tắc |
| `REFRESH_TOKEN_LIFETIME`, `REFRESH_TOKEN_RETENTION` | Nội bộ | Tùy chọn, 7d và 30d. Không có biến cung cấp giá trị refresh token |
| `TOKEN_REVOCATION_CLEANUP_CRON`, `REFRESH_TOKEN_CLEANUP_CRON` | Nội bộ | Tùy chọn, `0 0 3 * * *` và `0 15 3 * * *`, xác nhận timezone scheduler |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_FROM` | Nội bộ | SMTP auth và STARTTLS, smtp.gmail.com, 587, trống, mặc định theo username. Cần cấu hình hợp lệ để gửi OTP |
| `MAIL_PASSWORD` | Secret | Trống, cần cho SMTP có xác thực |
| `R2_ACCOUNT_ID`, `R2_BUCKET_NAME` | Nội bộ | Bắt buộc, không fallback, tách theo môi trường |
| `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | Secret | Bắt buộc, giới hạn quyền trên bucket được cấp |
| `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_MILLISECONDS` | Nội bộ | Tùy chọn, localhost, 3310, 60000 ms. Cần dịch vụ thực để quét |
| `CLAMAV_CORE_POOL_SIZE`, `CLAMAV_MAX_POOL_SIZE`, `CLAMAV_QUEUE_CAPACITY` | Nội bộ | Tùy chọn, 2, 2, 50 |
| `DOCUMENT_SCAN_POLL_DELAY_MILLISECONDS`, `DOCUMENT_SCAN_RETRY_DELAY_MILLISECONDS`, `DOCUMENT_SCAN_STALE_AFTER_MILLISECONDS` | Nội bộ | Tùy chọn, 1000, 30000, 300000 ms |
| `GOTENBERG_URL`, `DOCUMENT_PREVIEW_TIMEOUT_SECONDS` | Nội bộ | Tùy chọn, http://localhost:3000 và 60 giây. Cần dịch vụ riêng để tạo preview |
| `DOCUMENT_PREVIEW_RETRY_DELAY_MILLISECONDS`, `DOCUMENT_PREVIEW_POLL_DELAY_MILLISECONDS` | Nội bộ | Tùy chọn, 30000 và 5000 ms |
| `AI_MODERATION_ENABLED`, `AI_EXTERNAL_TRANSFER_ALLOWED` | Nội bộ | Mặc định đều false. Chỉ bật khi được phép chuyển dữ liệu |
| `AI_PROVIDER`, `AI_MODEL`, `AI_FALLBACK_MODELS` | Nội bộ | Tùy chọn, openai, gpt-5.4-mini và danh sách gemini-3.5-flash-lite, gemini-3.1-flash-lite, gemini-3.6-flash theo YAML. Chưa xác minh nhà cung cấp |
| `AI_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Secret | Không có khóa mặc định. Cần khi dùng provider tương ứng. Biến chung ưu tiên ở cả hai, nên bỏ biến chung và cấp riêng |
| `AI_MAX_MODELS_PER_ANALYSIS`, `AI_TIMEOUT`, `AI_MAX_RETRIES`, `AI_MAX_CONCURRENT_JOBS`, `AI_POLL_DELAY_MILLISECONDS` | Nội bộ | Tùy chọn, 2, 120s, 2, 2, 5000 ms |
| `AI_MAX_FILE_SIZE_MB`, `AI_MAX_PDF_PAGES`, `AI_MAX_OUTPUT_TOKENS` | Nội bộ | Tùy chọn, 20 MB, 200 trang, 8192 token |

### 6.2. Frontend · tất cả đều công khai

| Biến | Thời điểm | Yêu cầu |
|---|---|---|
| `VITE_API_BASE_URL` | Dev và build | Tùy chọn, `/api`. Cùng gốc cho REST và WebSocket |
| `VITE_GOOGLE_CLIENT_ID` | Dev và build | Trống, cần cùng ID backend cho Google OAuth |
| `VITE_ENABLE_STRICT_MODE` | Dev và build | Tùy chọn, chỉ bật với chuỗi `true` |
| `VITE_API_PROXY_TARGET` | Lúc khởi động Vite dev server | Tùy chọn, http://localhost:8080. Bundle tĩnh không chạy proxy này |

Không có biến WebSocket độc lập. Không đặt secret trong `VITE_*`. Thay giá trị dùng trong bundle cần build lại. Giữ `/api` cùng origin nếu muốn tái dùng bundle giữa các môi trường có cấu hình công khai giống nhau.

## 7. Cách chạy và kiểm tra

### Local

1. Dùng Java 21, Maven Wrapper trong `backend/edushare`, Node.js 22.21.1 và npm 10.9.4. Để chỉ chạy test, dùng terminal sạch, không để biến Spring hoặc credential môi trường khác ghi đè H2. Trong backend chạy `sh ./mvnw -B -ntp clean verify` và `sh ./mvnw -B -ntp checkstyle:check` bằng Git Bash, hoặc thay `sh ./mvnw` bằng `.\mvnw.cmd` trong PowerShell. Không cần MySQL cho bộ test này.
2. Để chạy ứng dụng, dùng database dev **đã có schema phù hợp và được phép dùng**. Khởi động có thể ghi role, permission và chạy worker. Nếu database trống, dừng ở mục 3. Không tự chạy cả thư mục SQL hoặc đổi Hibernate sang update.
3. Dựa trên [mẫu backend](backend/edushare/.env.example), nhập giá trị vào môi trường tiến trình hoặc cấu hình chạy riêng của IDE. Spring không tự nạp file .env. Chọn `SPRING_PROFILES_ACTIVE=dev`, cấp DB, hai khóa HS512, OTP, R2 dành riêng cho dev. Đặt origin đúng cổng frontend. Chỉ cấp biến admin mẫu nếu thực sự cần và tắt cờ sau lần tạo. Cấu hình dịch vụ ngoài theo chức năng cần thử.
4. Tại `backend/edushare` chạy `sh ./mvnw spring-boot:run` hoặc `.\mvnw.cmd spring-boot:run`. Ở terminal riêng trong `frontend`, tạo `.env.local` từ [mẫu frontend](frontend/.env.example) nếu cần override. Chạy `npm ci`, `npm run lint`, `npm run build`, `npm test` và `npm run dev`. Mở đúng origin Vite được cấp, thường là http://localhost:5173.
5. Kiểm tra hai URL sau từ máy chạy backend. Cần HTTP 200 và chỉ trường status bằng UP.

```sh
curl -fsS http://localhost:8080/edushare/actuator/health/liveness
curl -fsS http://localhost:8080/edushare/actuator/health/readiness
```

### Staging sau khi được cấp phép

Chỉ khởi động khi schema được xác minh và backup sẵn sàng. Cấp `SPRING_PROFILES_ACTIVE=staging` từ môi trường, URL JDBC dùng TLS xác thực máy chủ, tài khoản DML riêng, DB_PASSWORD, khóa ký, OTP, R2 riêng và origin HTTPS chính xác. Không truyền secret trên dòng lệnh. Không cấp biến tạo admin mẫu. Cấu hình SMTP, OAuth và dịch vụ xử lý file theo phạm vi kiểm thử, để AI tắt đến khi có quyền. Từ module backend chạy `java -jar target/edushare-0.0.1-SNAPSHOT.jar` sau verify. Bảo vệ cổng ứng dụng trong mạng riêng. Kiểm tra probe, đăng nhập và refresh, CSRF, CORS sai origin, handshake WebSocket, upload và khả năng gửi thư bằng dữ liệu thử. Chưa chạy các kiểm tra tích hợp với provider thật.

**Yêu cầu cho Giai đoạn 4.** Giữ proxy dev hiện hữu. Với bundle tĩnh cần xử lý cả `/api` và `/api/v1` về `/edushare/api/v1` đúng một lần, giữ query. Chuyển `/api/ws/messages` và `/api/ws/notifications` tới `/edushare/api/v1/ws/messages` và `/edushare/api/v1/ws/notifications` với Upgrade, Connection, Origin, cookie và timeout phù hợp. HTTPS/WSS cùng origin, giữ Secure và CSRF, tránh log header và query nhạy cảm. Giới hạn multipart hiện tại 25 MB mỗi file, 26 MB mỗi request, tính thêm phần overhead khi đặt giới hạn ở proxy. AI mặc định 20 MB riêng. Không công khai ClamAV, Gotenberg hay cổng DB.

## 8. CI và thời gian

Giữ ba job, trigger, quyền, cache và chính sách hiện có. Kiểm tra trên bản sao sạch của mã local Windows, loại file cá nhân. Vitest giới hạn 2 worker và xuất JUnit, không đổi timeout hoặc bỏ test. Chạy script tạo báo cáo của repo, không đưa log thô, dump hoặc credential vào artifact.

- Backend verify, Checkstyle và báo cáo khoảng 295 giây. Frontend lint, build, test và báo cáo khoảng 81 giây, chưa tính `npm ci`. Đây là thời gian local, chưa đo commit-to-staging.
- Chạy `.github/scripts/maven_inventory.py tree` và `bom` trong module backend với Python, tổng khoảng 33 giây khi có cache. Sau đó chạy `python .github/scripts/security_scan.py --output output/quality/phase3/trivy.json --enforce` từ gốc với Trivy trên PATH. Các lượt kiểm tra chính sách, actionlint và scan dùng cache khoảng 2–5 giây, chưa tính tải công cụ hoặc DB.
- POM riêng khớp 196/233. CycloneDX 2.9.3 khớp cây Maven và Trivy SBOM 233/233 (19 trực tiếp, 214 bắc cầu). npm khớp 279/279 (14 và 265). DB Trivy đo ngày 17/12/2026. UNKNOWN, LOW, MEDIUM, HIGH, CRITICAL đều 0 CVE trong phạm vi quét. Hai fixture HIGH vẫn được báo cáo. Chưa đánh giá image hoặc các dịch vụ ngoài. Giữ yêu cầu xoay các credential từng lộ ở Giai đoạn 2.
- Kết quả cục bộ đã lọc tại `output/quality/phase3/` gồm `summary.md`, `checkstyle.json`, `eslint.json` và `trivy.json`. Thư mục này được Git bỏ qua, chưa có artifact GitHub cho thay đổi Giai đoạn 3.
- Sau khi phê duyệt và thử migration cục bộ, thêm job MySQL độc lập chạy song song trên Ubuntu, dùng service hoặc Testcontainers với Engine hoạt động, pin phiên bản đã đối chiếu đích, chờ DB healthy, credential tạm theo job. Dùng hai schema cho dựng mới và nâng cấp giả lập, thử lặp, kiểm tra restore và JPA validate. Chặn nếu lệch schema, checksum, dữ liệu hoặc kiểm tra không chạy. Không cấp secret môi trường triển khai. H2 vẫn chạy như hiện tại.
- Đo chênh lệch từ timestamp commit đến lúc readiness staging qua, gồm chờ runner, job lâu nhất, đóng gói, triển khai và smoke test. Theo dõi từng lượt so với 900 giây. Các lượt GitHub Giai đoạn 2 chỉ là mốc tham chiếu.

## 9. Danh sách thay đổi

Đường dẫn backend dưới đây tương đối với `backend/edushare/`, gói Java tương đối với `org/example/edushare/` trong `src/main/java` hoặc `src/test/java`.

| Loại | File | Mục đích |
|---|---|---|
| Sửa | `pom.xml` | Actuator theo BOM |
| Sửa | `src/main/resources/application.yaml` | Import probe, alias prod, cấu hình Google và ClamAV |
| Tạo | `src/main/resources/application-staging.yaml`, `src/main/resources/application-production.yaml`, `src/main/resources/deployment.yaml`, `src/main/resources/probes.yaml` | Tách cấu hình dùng chung cho môi trường triển khai và probe |
| Tạo | `config/DeploymentConfig.java` | Từ chối một số cấu hình triển khai nguy hiểm trước JDBC |
| Sửa | `config/SecurityConfig.java` | Quyền probe và kiểm tra origin |
| Sửa | `config/AuthorizationDataInitializer.java`, `feature/auth/service/AuthenticationService.java`, `feature/notification/service/EmailService.java` | Giảm dữ liệu cá nhân trong log |
| Sửa | `src/test/resources/application.yaml` | Giữ H2 và dùng cùng probe |
| Tạo | Test `config/DeploymentConfigTest.java`, `config/HealthProbeTest.java` | Thêm 13 ca kiểm tra |
| Tạo và sửa | Tạo `backend/edushare/.env.example`, sửa `frontend/.env.example` tính từ gốc | Mẫu không có giá trị bí mật |
| Tài liệu ở gốc | Tạo `DEPLOYMENT_PREPARATION_REPORT.md`, cập nhật `CI_CD_IMPLEMENTATION_PLAN.md` | Tiến độ, bằng chứng và điều kiện phê duyệt |

## 10. Điều kiện nghiệm thu

- [x] Profile triển khai, cookie, CORS, guard admin, H2, health check và test quyền hoạt động trong các ca đã kiểm tra.
- [x] Build, test, lint, kiểm tra workflow và scan local đạt. Có thử MySQL riêng, khôi phục fixture, ca lỗi và hai lần khởi động JAR.
- [x] Nhận schema-only, so khớp cấu trúc và chạy Hibernate validate trên bản dựng lab MySQL 8.0.40.
- [x] Chốt B28 từ bản DDL và dữ liệu audit hiện trạng. Lịch sử hai V22/V28 chưa xác minh được. Giữ hai cột hồ sơ và FK hiện tại.
- [x] Thử dựng mới, baseline sau restore giả, kiểm tra Hibernate và chạy lặp Flyway với MySQL 8.4.11.
- [ ] Đối chiếu DDL, số hàng và dữ liệu thật trên bản restore AWS trước khi ghi mốc.
- [ ] Xác minh trên GitHub cùng SHA mới, xem Summary và artifact đã lọc. Job Migration Test đã được khai báo và kiểm thử cục bộ. Kiểm tra dịch vụ ngoài và TLS với tài nguyên thử được phép trước khi mở staging.

Chưa triển khai Dockerfile, Compose, Nginx, GHCR, máy chủ, CD, rollback ứng dụng hoặc monitoring.

## 11. Kiểm chứng với schema MySQL do chủ dự án cung cấp · 18/12/2026

Đã nhận bản schema-only `edushare_schema.sql`. Header ghi server xuất là MySQL 8.4.11. Bản xuất có 50 bảng InnoDB dùng `utf8mb4_0900_ai_ci`, 459 cột, 99 FK, 29 ràng buộc UNIQUE, 11 CHECK và 182 index tính cả PK, UNIQUE và index hỗ trợ FK. Không thấy câu lệnh INSERT, REPLACE, LOAD DATA hay bảng `flyway_schema_history` trong file này. Một file dump theo phạm vi đã chọn không đủ để kết luận lịch sử migration toàn bộ môi trường.

### Đối chiếu cấu trúc

| Phạm vi | Bằng chứng trong bản xuất | Kết luận |
|---|---|---|
| Mapping Backend | Trùng tập 50 bảng, khớp cả 55 index khai báo theo bảng, tên và thứ tự cột | DDL thực tế giữ thêm bốn FK và CHECK của AI moderation. FK refresh token dùng ON DELETE CASCADE. Mapping là đầu vào đối chiếu, không dùng để thay thế DDL thực tế |
| V22 quiz | `quizzes.hidden_at/hidden_reason/hidden_by` và `content_reports.quiz_id` đều có. Các FK tương ứng tồn tại. Index đơn `quiz_id` tên `fk_content_report_quiz`, khác tên index trong V22 | Cấu trúc chính tương ứng V22 quiz |
| V22 duyệt bài | Có ba bảng `post_review_decisions`, `post_review_events`, `post_activity_events`, FK phiên bản tài liệu đính kèm, hash snapshot và bảy cột `content_*` của AI | Cấu trúc phù hợp với V22 duyệt bài sau V28. DDL không chứng minh bước điền dữ liệu snapshot đã chạy |
| V28 | Cả 10 cột cần bỏ đều vắng. Cặp `notifications.target_type/target_id` và bảng kết quả AI có mặt | Phù hợp trạng thái cấu trúc sau V28. Chưa kiểm chứng các bước chuyển dữ liệu và không chạy lại V28 |
| Cột ngoài mapping | `profiles.github_url` và `profiles.linkedin_url` đều là VARCHAR(500), nullable. Đây là chênh lệch 459 so với 457 cột | Giữ trong ứng viên baseline để tránh mất tương thích. Chỉ cân nhắc loại bỏ bằng migration mới khi xác minh cách sử dụng và dữ liệu |
| Sai khác với V24 | Bản xuất có `notifications.actor_id` nhưng chỉ có FK của người nhận. FK `fk_notification_actor` trong V24 không hiện diện | Cần xác nhận đây là thiết kế được chấp nhận hay schema lệch. Trước khi bổ sung FK, kiểm tra dữ liệu mồ côi và hành vi xóa tài khoản. Không tự thêm ở bước chốt cấu trúc |

### Kiểm thử DDL trên instance độc lập

Bản dump chứa 50 lệnh `DROP TABLE IF EXISTS` và có giá trị bộ đếm tăng tự động. Chương trình lab chỉ lấy từng định nghĩa CREATE TABLE, bỏ bộ đếm tại thời điểm xuất, dời khóa ngoại thành ALTER ADD sau khi tạo đủ bảng để giữ kiểm tra FK bật. Bỏ mọi DROP và lệnh bao ngoài của dump. Nạp vào database mới trên MySQL 8.0.40 tạm, xác minh PID, port loopback và datadir trước khi chạy. Không dùng dữ liệu thật hay kết nối instance nguồn.

- Tạo thành công 50 bảng, 459 cột, 99 FK, 11 CHECK và 182 index. So phần khai báo cột, index, FK và CHECK trong SHOW CREATE TABLE với bản xuất sau khi bỏ thứ tự khai báo. Không có khác biệt ở cả 50 bảng.
- Maven Wrapper biên dịch mã hiện tại và dựng classpath thành công. Backend profile `staging` khởi động trên DDL dựng lại bằng tài khoản chỉ có quyền dữ liệu. Hibernate `validate` đạt, hai probe trả HTTP 200 và UP, route `/actuator/env` bị chặn, số user bằng 0 và số đối tượng schema ổn định sau khởi động. Đã dừng instance thử.
- MySQL 8.0.40 là phiên bản lab của lượt này. Phần dựng DDL và truy vấn đã lặp lại trên MySQL 8.4.11 ở mục 12. Hibernate validate trên 8.4 là việc cần làm cùng bài kiểm thử Flyway. Chưa có kết quả Flyway migrate hai lần trên DDL này, cũng chưa đối chiếu dữ liệu phiên bản trước và sau backfill trên database hiện hữu.

### Phần cần xác nhận để chốt B28

Bản xuất là ứng viên cho `B28__verified_schema.sql` cấp database mới. Giữ hai cột hồ sơ bổ sung và các ràng buộc, index thực tế đến khi có quyết định khác. Dựng baseline trong location mới như mục 3 sau khi duyệt. Với schema đã có dữ liệu, chỉ cân nhắc lệnh `baseline` tại phiên bản 28 khi đã xác nhận lịch sử, so khớp DDL, kiểm tra dữ liệu và thử khôi phục. Baseline migration cho DB mới và lệnh baseline cho DB hiện hữu là hai thao tác riêng. [Tài liệu baseline migration](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/baseline-migrations) · [Tài liệu lệnh baseline](https://documentation.red-gate.com/flyway/reference/commands/baseline).

Bộ truy vấn tổng hợp đã kiểm thử và hướng dẫn đối chiếu dữ liệu nguồn nằm ở mục 12 bên dưới.

## 12. Xác minh dữ liệu Aiven trước khi chốt B28

Nguồn chuẩn dự kiến là schema EduShare trên Aiven. Giữ `profiles.github_url` và `profiles.linkedin_url` cùng dữ liệu hiện có. Duy trì cấu trúc hiện tại của `notifications.actor_id` trong ứng viên B28. Việc bổ sung FK cần dựa trên số lượng actor mồ côi và quy tắc xử lý thông báo khi xóa tài khoản. Nếu thêm sau, dùng migration riêng. Quyết định về dữ liệu hiện hữu cần kết quả kiểm tra bên dưới.

### 12.1. Chạy truy vấn chỉ đọc trên Aiven

1. Mở **kết nối mới** trỏ tới đúng schema EduShare trong MySQL Workbench. Dùng tài khoản có quyền đọc đã được cấp và cấu hình TLS với CA của Aiven. Kiểm tra đúng môi trường trước khi chạy. Nên chọn lúc ít tải vì các phép đếm có thể đọc cả bảng.
2. Mở và chạy toàn bộ [aiven_b28_read_only_audit.sql](docs/database/aiven_b28_read_only_audit.sql). File đặt chế độ `READ ONLY` và `REPEATABLE READ` cho transaction này, lấy số đếm từ một snapshot InnoDB rồi kết thúc bằng `ROLLBACK`. Dòng truy vấn lịch sử ở cuối là chú thích để dùng riêng khi xác nhận có bảng tương ứng. Nếu có lỗi quyền hoặc bảng/cột, lưu mã lỗi và kết thúc phiên. [Cú pháp transaction MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/commit.html).
3. Gửi các dòng `metric / total`, phiên bản, thông số MySQL ở đầu và kết quả metadata hai nhóm actor FK và cột V28. Một result grid trống ở hai nhóm là kết quả cần ghi nhận. Nếu `flyway_history_tables = 1`, chạy truy vấn metadata riêng ở cuối file. Nếu phát hiện Liquibase, gửi tên file, phiên bản và trạng thái đã lọc nếu được phép. Chỉ gửi kết quả tổng hợp, bỏ endpoint, thông tin cá nhân, mật khẩu và dữ liệu từng dòng. Số đếm bảng lịch sử và đối tượng hệ thống phụ thuộc phạm vi metadata tài khoản được xem. Nếu không thể xác nhận lịch sử, ghi **không rõ lịch sử**.
4. Chạy lại cùng bộ truy vấn trên bản restore thử tại AWS và đối chiếu với snapshot từ nguồn. Với các nhóm vừa ghi dữ liệu sau lần đếm đầu, lấy lại số liệu trong cửa sổ tạm dừng ghi cho lần chuyển cuối.

| Nhóm kết quả | Cách đánh giá |
|---|---|
| V22 quiz | Tách thiếu FK quiz, ID target khác ID quiz và báo cáo loại khác có quiz_id. Kiểm tra riêng quiz HIDDEN không có mốc thời gian. Giá trị dương cần xác định có phải dữ liệu cũ hợp lệ |
| V22 duyệt bài | Kiểm tra snapshot thiếu, hash sai định dạng, phiên bản gắn nhầm tài liệu và activity event trỏ sai bài. Phiên bản đính kèm có thể khác latest một cách hợp lệ. Kiểm tra số hàng trong ba bảng review/activity và các trường nội dung AI. Số bảng trống hoặc giá trị NULL riêng lẻ chưa đủ để kết luận backfill lỗi |
| V28 thông báo | Xem `actor_blank` và `actor_without_user` trước khi đề xuất FK. Kiểm tra cặp target, target theo loại và liên kết bạn bè. Target không còn tồn tại có thể phản ánh bản ghi đã xóa theo nghiệp vụ. Làm rõ quy tắc giữ lịch sử trước khi chọn hành vi FK |
| V28 AI | Kiểm tra kết quả trùng theo cặp report/version, tham chiếu thiếu và trạng thái/cờ/risk không hợp lệ. Không thể khôi phục `scope_json` đã bỏ hoặc chứng minh mọi hàng nguồn đã được chuyển từ số liệu hiện tại |
| Hai cột hồ sơ | So sánh số hàng hồ sơ và số giá trị khác NULL riêng cho từng cột. Với lần chuyển cuối, đối chiếu thêm tổng số hàng từng bảng và kiểm tra các giá trị hồ sơ trên bản restore một cách riêng tư |

**Khi thiếu lịch sử** dùng cấu trúc Aiven, các truy vấn toàn vẹn và bản restore được đối chiếu để đánh giá hiện trạng. Ghi phần lịch sử là chưa biết, ghi rõ những kết quả không thể suy ngược và xử lý sai lệch còn lại trước khi công nhận DDL chuẩn. Không chạy lại hai V22 hoặc V28 để thử trên dữ liệu đang vận hành.

### 12.2. Chuyển dữ liệu từ Aiven sang AWS

Ưu tiên xác nhận **ngày Aiven dừng dịch vụ** và lấy bản sao đầy đủ có thể khôi phục sớm. Việc giữ bản sao không phụ thuộc vào lúc hoàn thành Flyway. Nếu chọn Amazon RDS for MySQL, dùng **MySQL 8.4** và ưu tiên thử với **8.4.11** hoặc minor 8.4 có sẵn ở region đích. Đối chiếu charset, collation, SQL mode, timezone và quy tắc tên bảng. [Phiên bản RDS for MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/MySQL.Concepts.VersionMgmt.html).

- Dùng `mysqldump` cho bản sao logic gồm cấu trúc và dữ liệu. Với các bảng InnoDB, dùng `--single-transaction --quick --no-tablespaces --set-gtid-purged=OFF --hex-blob`. Chọn tài khoản và phạm vi hợp lệ, dùng TLS xác thực máy chủ, lưu file ngoài repo ở nơi có phân quyền và mã hóa, kiểm tra mã thoát và băm file sau khi xuất. Kiểm kê view, trigger, routine và event bằng tài khoản có quyền thấy chúng rồi bảo toàn đối tượng cần dùng khi restore. Ưu tiên test restore sớm vì quyền và DEFINER có thể khác trên RDS. [mysqldump MySQL 8.4](https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html) · [Nhập dữ liệu vào RDS MySQL](https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/mysql-importing-data-external-database.html).
- Restore lên **schema AWS thử nghiệm mới**, đối chiếu DDL, số hàng từng bảng, truy vấn ở mục 12.1 và kiểm tra hai cột hồ sơ. Xác minh ứng dụng bằng quyền và kết nối thử trước khi chuyển luồng. Giữ bản backup, checksum và kết quả kiểm tra trong nơi lưu trữ đã cấp quyền. Việc restore cần được thử trước ngày Aiven ngừng cung cấp.
- Với lần chuyển cuối, lên cửa sổ dừng các luồng ghi ứng dụng và worker, tránh DDL đồng thời với export, lấy bản cuối và chạy lại đối chiếu trên AWS. Chuyển cấu hình kết nối sau khi dữ liệu và ứng dụng đạt. Bản sao logic sẽ mang schema và dữ liệu sang AWS. Khi đã restore xong và xác nhận trạng thái, mới quyết định việc ghi mốc Flyway thủ công cho schema có dữ liệu theo mục 3.

### 12.3. Kiểm chứng đã thực hiện và bước tích hợp

- Lab **MySQL 8.4.11** dùng gói ZIP Oracle có SHA-256 đối chiếu, tiến trình riêng trên loopback, datadir ngẫu nhiên và cổng đã xác minh. Tạo lại **50 bảng, 459 cột, 99 FK, 11 CHECK, 182 index** từ DDL trích lọc của bản xuất. `SHOW CREATE TABLE` khớp phần định nghĩa của 50 bảng sau khi chuẩn hóa thứ tự khai báo.
- Bộ SQL chạy thành công bằng tài khoản chỉ có `SELECT` trên schema lab. Đối chiếu **44 chỉ số** trên schema trống và **20 chỉ số** có giá trị dự kiến trên dữ liệu tổng hợp, gồm actor mồ côi, snapshot thiếu hoặc sai và kết quả AI trùng. Số đối tượng và số hàng kiểm tra giữ nguyên sau khi chạy. Đây là phép thử truy vấn trên dữ liệu tổng hợp. Kết quả Hibernate validate ở mục 11 thuộc lab 8.0.40.
- **Cập nhật.** Đã nhận kết quả audit, xây dựng B28, tích hợp Flyway và thêm Migration Test. Xem mục 13.
- Khi xác minh đầy đủ, xây `B28__verified_schema.sql` vào location migration đã duyệt. Giữ nguyên SQL lịch sử. Ưu tiên tạo bảng trước rồi thêm các FK tham chiếu, bỏ DROP/lệnh quản trị và bộ đếm tạm từ dump, kiểm tra schema tương đương và giữ hai cột hồ sơ. Dùng Flyway theo BOM, giữ `baseline-on-migrate=false` và `clean-disabled=true`. Thử hai đường trên MySQL 8.4 độc lập. Dựng sạch bằng B28 rồi migrate lần hai, và restore schema tương đương có dữ liệu giả rồi baseline thủ công ở 28, validate và migrate. Xác nhận lần hai có 0 migration mới, object, history và dữ liệu ổn định, Hibernate validate và readiness qua.
- Sau khi hai đường local đạt, thêm job Migration Test độc lập chạy song song trong CI bằng MySQL 8.4, dữ liệu tổng hợp, credential theo job và health check của DB. Dùng báo cáo chỉ chứa tên ca, trạng thái, thời lượng và số đếm đã lọc. Chặn migration, schema parity, tính lặp hoặc Hibernate validate thất bại. [Service containers trên GitHub Actions](https://docs.github.com/en/actions/tutorials/use-containerized-services/use-docker-service-containers).

## 13. B28, Flyway và Migration Test

### 13.1. Kết quả audit Aiven

Đã phân tích đủ 44 dòng số đếm trong `aiven_audit_results.txt`. Kết quả này cùng bản schema-only của MySQL 8.4.11 đủ để xác định **B28 cho database mới**, đồng thời dùng làm mốc đối chiếu sau khi restore. File kết quả là dữ liệu vận hành cục bộ và được Git bỏ qua.

| Phạm vi | Kết quả quan sát và giới hạn |
|---|---|
| Đối tượng và lịch sử | 50 bảng, 0 view, trigger, routine, event và 0 bảng lịch sử Flyway/Liquibase trong phạm vi truy vấn. Không có metadata phiên bản, timezone, collation phiên hoặc các result grid chi tiết của metadata trong file số đếm. Phiên bản MySQL 8.4.11 và cấu trúc actor FK dựa trên schema-only |
| V22 quiz | 9 quiz, 0 quiz HIDDEN, 1 báo cáo QUIZ. Không có báo cáo thiếu liên kết, lệch ID hay gắn quiz sai loại. Ca đếm metadata của quiz HIDDEN không có dữ liệu nguồn để kết luận |
| V22 review | 14 tệp đính kèm, không thiếu phiên bản/hash, không sai định dạng hoặc lệch tài liệu. Có 4 quyết định, 5 sự kiện review và 2 sự kiện hoạt động, không có event trỏ sai bài. Chỉ 1/17 báo cáo AI loại POST có `content_status`, không có JSON nội dung lỗi trong các trường đã kiểm tra. Giữ nguyên 16 giá trị còn trống. Không suy ra lý do thiếu hoặc lịch sử backfill từ số đếm |
| V28 notifications | 63 thông báo. 55 actor NULL, 8 actor có user, 0 actor trống hoặc mồ côi. Không có cặp target thiếu, loại không biết, target mất hoặc lệch liên kết bạn bè trong phạm vi kiểm tra. Chưa thêm FK actor vì cần xác định hành vi lưu lịch sử khi xóa user |
| V28 kết quả AI | 61 hàng. Không có cặp report/version trùng, tham chiếu thiếu hoặc trạng thái/cờ/risk ngoài danh sách. `scope_json` đã vắng trong DDL xuất, nên không đối chiếu được từng hàng JSON nguồn đã bị bỏ |
| Hồ sơ | 11 hàng. Số giá trị khác NULL của cả `github_url` và `linkedin_url` đều là 0 tại snapshot audit. Giữ nguyên cả hai cột nullable trong B28 và đường chuyển dữ liệu |

**Kết luận lịch sử.** DDL có các thay đổi cấu trúc chính của hai V22 và trạng thái cấu trúc sau V28. Hiện trạng dữ liệu không vi phạm các kiểm tra được chạy. Lịch sử thực thi và kết quả từng backfill chưa xác minh được. Quyết định dùng mốc 28 dựa trên cấu trúc và tính toàn vẹn quan sát được. Không chạy lại V22/V28 trên dữ liệu hiện hữu.

### 13.2. File và hành vi đã triển khai

| File | Thay đổi |
|---|---|
| [B28__verified_schema.sql](backend/edushare/src/main/resources/db/verified/B28__verified_schema.sql) | Giữ 50 định nghĩa bảng và thêm 99 FK sau bước tạo bảng, để FK vòng vẫn được xác minh. Giữ kiểu, index, CHECK, charset, collation, cascade và hai cột hồ sơ từ DDL đã xuất. Bỏ bộ đếm tăng tự động tại thời điểm xuất ở script dựng mới. Không chứa DROP, dữ liệu hoặc lệnh ghi mốc schema hiện hữu |
| `backend/edushare/pom.xml` | Spring Boot Flyway starter và module MySQL theo BOM. Flyway 12.4.0 |
| `backend/edushare/src/main/resources/application.yaml`, `backend/edushare/src/test/resources/application.yaml`, `backend/edushare/.env.example` | Flyway mặc định tắt. H2 giữ cấu hình test, khi chạy migration MySQL chỉ đọc location `classpath:db/verified`. Hỗ trợ ba biến môi trường bên dưới |
| `FlywayMigrationConfig.java` | Kiểm tra URL trùng DataSource ứng dụng, tài khoản migration riêng, location được duyệt, validate bật, auto-baseline tắt, clean tắt trước khi tạo DataSource |
| `FlywayMigrationConfigTest.java`, `MySqlMigrationIT.java`, `src/test/resources/db/migration-test/V29__migration_test_probe.sql` | Kiểm tra cấu hình, hai đường baseline, migration tương lai và khả năng chạy lặp. V29 thử nghiệm chỉ có trong classpath test |
| `.github/workflows/ci.yml`, `.github/scripts/ci_reports.py` | Job Migration Test chạy song song trên runner Ubuntu với MySQL 8.4.11 và port loopback ngẫu nhiên, tài khoản DB thử theo run, timeout 15 phút. Dùng phần xuất Surefire đã lọc cho job riêng không đòi JaCoCo |
| `.gitignore`, hai báo cáo Markdown | Bỏ qua kết quả audit nguồn, cập nhật điều kiện chuyển AWS, số liệu thử và tiến độ |

`DB_MIGRATIONS_ENABLED` mặc định `false`. Khi chủ động chạy migration cùng Spring Boot, cấp `DB_MIGRATOR_USERNAME` và `DB_MIGRATOR_PASSWORD` qua môi trường bảo mật. Dùng tài khoản khác với `DB_USERNAME` và cấp quyền DDL/DML tối thiểu cần cho các script cụ thể trên đúng schema. Cùng `DB_URL` với ứng dụng. Không cấp quyền tạo người dùng hay quản trị toàn instance cho migrator. Tài khoản runtime giữ quyền dữ liệu, Hibernate ở `validate` trên staging và production. 28 file lịch sử giữ nguyên. [Tích hợp Flyway với Spring Boot](https://docs.spring.io/spring-boot/4.1/how-to/data-initialization.html).

### 13.3. Kết quả kiểm thử

- **MySQL 8.4.11 độc lập, 2/2 integration test đạt**. Tạo hai schema bằng tài khoản tạm trên loopback. Database mới được Spring Boot khởi tạo bằng B28, Hibernate validate và readiness 200. Kiểm tra 50 bảng, 459 cột, 99 FK, 11 CHECK, 182 index trước V29.
- **Database đã có dữ liệu tổng hợp**. Flyway từ chối migrate trước khi có lịch sử. Ghi mốc 28 thủ công qua API Flyway, validate đạt và migrate chạy 0 migration. Sau đó Spring Boot khởi động và readiness 200. Dữ liệu thử của người dùng, profile với cả hai URL và notification giữ nguyên.
- **Migration tiếp theo và chạy lặp**. Sau mỗi đường, nạp V29 thử nghiệm, ghi đúng một lần. Lần hai chạy 0, validate thành công, lịch sử ổn định và không có bản ghi V29 trùng. Hai lượt local mất lần lượt khoảng 61 và 65 giây. Lượt cuối tạo được Surefire đã lọc với 2/2 đạt. GitHub runner chưa được đo.
- **Hồi quy** Maven clean verify đạt 267/267, 0 bỏ qua, trong 1 phút 52 giây. Checkstyle 436 file, 0 lỗi, 0 cảnh báo. JaCoCo dòng 70,38%, nhánh 48,56%, lệnh 69,55%, phương thức 67,88%, lớp 91,22%. Frontend npm ci và build đạt, Vitest 181/181, ESLint 154 file, 0 lỗi, 0 cảnh báo.
- **Quality Gate** actionlint 1.7.12 và 8 kiểm thử script CI đạt. Trivy 0.77.0 enforce đạt, 0 CVE, 2 fixture đã rà soát và 0 nghi vấn secret mới. CycloneDX và Trivy đối chiếu đủ 237/237 Maven và 279/279 npm. Kiểm tra DDL B28 khớp từng bảng với bản xuất sau khi bỏ bộ đếm và chuẩn hóa thứ tự khai báo. Không gửi file audit gốc vào artifact. Báo cáo local đã lọc nằm ở `output/quality/phase3-flyway/`, được Git bỏ qua.

### 13.4. Thứ tự chuyển sang AWS

1. Giữ bản sao logic đầy đủ Aiven ngoài repo, bảo vệ file, xác minh checksum và thử phục hồi trước khi dịch vụ dừng. Trong cửa sổ chuyển cuối, tạm dừng các luồng ghi để lấy snapshot và số đếm nhất quán. Chọn RDS MySQL 8.4, ưu tiên minor đã thử hoặc phiên bản khả dụng sau khi kiểm tra tương thích.
2. Restore **schema và dữ liệu** lên AWS đích mới với migration ứng dụng tắt. So DDL với B28, đối chiếu số hàng từng bảng và các kết quả audit ở nguồn. Xác minh hai cột URL và actor vẫn được giữ. Kiểm tra account, quyền, TLS, collation và hành vi ứng dụng. Nếu thấy bảng lịch sử bất ngờ hoặc dữ liệu lệch, dừng trước khi ghi mốc.
3. Trên schema AWS đã đối chiếu, khi đã phê duyệt và xác nhận chưa có lịch sử Flyway, dùng Flyway CLI cùng phiên bản đã kiểm thử. Cấp `FLYWAY_URL`, `FLYWAY_USER` và `FLYWAY_PASSWORD` cho đúng đích AWS qua môi trường đã bảo vệ. Từ thư mục gốc repo, chạy lần lượt sau khi `info` xác nhận đúng đích. Việc ghi mốc tạo bảng lịch sử tại AWS. Chỉ thực hiện sau khi có bản sao phục hồi được.

```sh
flyway -locations=filesystem:backend/edushare/src/main/resources/db/verified -baselineOnMigrate=false -cleanDisabled=true info
flyway -locations=filesystem:backend/edushare/src/main/resources/db/verified -baselineVersion=28 -baselineOnMigrate=false -cleanDisabled=true baseline
flyway -locations=filesystem:backend/edushare/src/main/resources/db/verified -baselineOnMigrate=false -cleanDisabled=true validate
```

4. Với các bản cập nhật sau, đưa migration mới từ V29 vào `db/verified`, chạy CI và dùng chế độ migration đã phê duyệt trên AWS trước hoặc khi mở phiên bản ứng dụng tương thích. Database trống dùng B28 qua `migrate`. Database AWS đã restore dùng mốc thủ công ở bước 3. [Lệnh baseline của Flyway](https://documentation.red-gate.com/flyway/reference/commands/baseline) · [Baseline migration](https://documentation.red-gate.com/flyway/flyway-concepts/migrations/baseline-migrations).

Aiven thật chưa bị tác động. Chưa dump, restore hay ghi mốc trên AWS trong phiên này. Để đóng nghiệm thu Giai đoạn 3, xem cả bốn job GitHub trên cùng SHA, xác minh summary/artifact Migration Test và hoàn tất đối chiếu ở bản restore AWS. Việc công nhận mốc dữ liệu AWS chỉ dựa trên kết quả của bản restore thực tế.

## Phụ lục · Kiểm kê mapping

Nguồn tạo là file SQL có CREATE TABLE trong repo. “Thiếu” nghĩa là thiếu lệnh tạo trong 28 file. Dấu gạch ngang biểu thị không có khai báo tương ứng trong DDL tham chiếu. Cột index chỉ liệt kê index khai báo riêng, không lặp lại PK, UNIQUE và index hỗ trợ FK do MySQL tự tạo.

| Bảng | Nguồn tạo | Số cột | PK | FK | UNIQUE | Index | CHECK |
|---|---|---:|---|---|---|---|---|
| `ai_moderation_document_results` | V16 | 14 | `id` | — | — | — | — |
| `ai_moderation_reports` | V16 | 34 | `id` | — | `dedupe_key` | — | — |
| `chat_message_deletions` | V27 | 4 | `id` | `message_id → chat_messages.id` · `user_id → users.id` | `message_id, user_id` | `idx_chat_msg_deletion_user_msg(user_id, message_id)` | — |
| `chat_messages` | V26 | 12 | `id` | `conversation_id → conversations.id` · `sender_id → users.id` · `shared_document_id → documents.id` · `shared_quiz_id → quizzes.id` | — | `idx_chat_messages_conv_created(conversation_id, created_at)` | — |
| `content_reports` | V20 | 21 | `id` | `comment_id → document_discussion_comments.id` · `document_id → documents.id` · `document_version_id → document_versions.id` · `post_id → posts.id` · `post_comment_id → post_comments.id` · `post_version_id → post_versions.id` · `quiz_id → quizzes.id` · `reporter_id → users.id` · `reviewed_by → users.id` | — | `idx_content_report_status_created(status, created_at)` · `idx_content_report_target_status(target_type, target_id, status)` · `idx_content_report_reporter_target(reporter_id, target_type, target_id, status)` · `idx_content_report_reason(reason)` | — |
| `conversation_participants` | V26 | 11 | `id` | `conversation_id → conversations.id` · `user_id → users.id` | `conversation_id, user_id` | `idx_conv_part_user_status_hidden(user_id, request_status, hidden_at)` | — |
| `conversations` | V26 | 8 | `id` | — | `pair_key` | `idx_conversations_last_message_at(last_message_at)` | — |
| `document_discussion_comments` | Thiếu | 10 | `id` | `user_id → users.id` · `document_id → documents.id` · `hidden_by → users.id` · `parent_id → document_discussion_comments.id` | — | `idx_discussion_document(document_id)` · `idx_discussion_parent(parent_id)` · `idx_discussion_document_hidden(document_id, hidden)` | — |
| `document_discussion_likes` | Thiếu | 3 | `id` | `comment_id → document_discussion_comments.id` · `user_id → users.id` | `comment_id, user_id` | — | — |
| `document_interactions` | Thiếu | 6 | `id` | `document_id → documents.id` · `user_id → users.id` | `document_id, user_id` | `IDXakqx6k9jffrqjsc53339wsvku(user_id, favorited_at)` | `rating between 0 and 5` |
| `document_moderations` | Thiếu | 7 | `id` | `document_id → documents.id` · `moderator_id → users.id` · `version_id → document_versions.id` | — | `idx_document_moderation_document(document_id)` | — |
| `document_versions` | V8 | 27 | `id` | `document_id → documents.id` · `reviewed_by → users.id` · `subject_id → subjects.id` | `document_id, version_number` | `idx_document_version_subject(subject_id)` · `idx_document_version_status_submitted(status, review_submitted_at)` · `idx_document_version_scan(scan_status)` · `idx_document_version_auto_moderation(auto_moderation_pending, status, scan_status)` | `version_number >= 1` |
| `documents` | Thiếu | 11 | `id` | `latest_version_id → document_versions.id` · `published_version_id → document_versions.id` · `uploader_id → users.id` | — | `idx_document_uploader(uploader_id)` · `idx_document_status(status)` | `download_count >= 0 and view_count >= 0 and average_rating >= 0 and average_rating <= 5` |
| `email_verifications` | Thiếu | 11 | `id` | `user_id → users.id` | — | — | — |
| `faculties` | Thiếu | 5 | `id` | — | `code` | — | — |
| `friendships` | V24 | 8 | `id` | `addressee_id → users.id` · `requester_id → users.id` | `pair_key` | `idx_friendships_requester_status(requester_id, status)` · `idx_friendships_addressee_status(addressee_id, status)` | — |
| `invalidated_tokens` | V4 | 3 | `id` | — | — | `idx_invalidated_token_expiry(expiry_time)` | — |
| `major_subjects` | Thiếu | 2 | `major_id, subject_id` | `subject_id → subjects.id` · `major_id → majors.id` | — | — | — |
| `majors` | Thiếu | 6 | `id` | `faculty_id → faculties.id` | `code` | — | — |
| `notifications` | V5 | 10 | `id` | `recipient_id → users.id` | — | `idx_notification_recipient_created(recipient_id, created_at)` · `idx_notification_recipient_read(recipient_id, is_read)` | — |
| `permission` | Thiếu | 3 | `id` | — | `name` | — | — |
| `post_activity_events` | V22 | 9 | `id` | `actor_id → users.id` · `post_id → posts.id` · `post_version_id → post_versions.id` | — | `idx_post_activity_post_time(post_id, created_at)` | — |
| `post_comment_likes` | V25 | 4 | `id` | `comment_id → post_comments.id` · `user_id → users.id` | `comment_id, user_id` | `idx_post_comment_likes_comment(comment_id)` | — |
| `post_comments` | V25 | 14 | `id` | `user_id → users.id` · `hidden_by → users.id` · `parent_id → post_comments.id` · `post_id → posts.id` | — | `idx_post_comments_post_parent_created(post_id, parent_id, created_at)` · `idx_post_comments_parent(parent_id)` | — |
| `post_image_uploads` | V13 | 8 | `id` | `owner_id → users.id` | — | `idx_post_image_upload_owner_status(owner_id, status)` · `idx_post_image_upload_expires(expires_at)` | — |
| `post_moderations` | V14 | 7 | `id` | `moderator_id → users.id` · `post_id → posts.id` · `version_id → post_versions.id` | — | `idx_post_moderation_post(post_id)` · `idx_post_moderation_action_created(action, created_at)` | — |
| `post_reactions` | V25 | 4 | `id` | `post_id → posts.id` · `user_id → users.id` | `post_id, user_id` | `idx_post_reactions_post(post_id)` | — |
| `post_review_decisions` | V22 | 10 | `id` | `post_version_id → post_versions.id` · `reviewer_id → users.id` | `post_version_id, target_key` | — | — |
| `post_review_events` | V22 | 8 | `id` | `post_version_id → post_versions.id` · `reviewer_id → users.id` | — | `idx_post_review_event_version_time(post_version_id, created_at)` | — |
| `post_saves` | V25 | 4 | `id` | `post_id → posts.id` · `user_id → users.id` | `post_id, user_id` | `idx_post_saves_user_created(user_id, created_at)` | — |
| `post_version_documents` | V11 | 7 | `id` | `document_id → documents.id` · `document_version_id → document_versions.id` · `post_version_id → post_versions.id` | `post_version_id, document_id` · `post_version_id, display_order` | `idx_post_version_document_document(document_id)` | `display_order >= 0` |
| `post_version_images` | V11 | 4 | `id` | `post_version_id → post_versions.id` | `post_version_id, display_order` | — | `display_order >= 0` |
| `post_versions` | V11 | 12 | `id` | `post_id → posts.id` · `reviewed_by → users.id` | `post_id, version_number` | `idx_post_version_status_submitted(status, review_submitted_at)` | `version_number >= 1` |
| `posts` | V11 | 15 | `id` | `author_id → users.id` · `latest_version_id → post_versions.id` · `published_version_id → post_versions.id` | — | `idx_post_author(author_id)` · `idx_post_status_published_at(status, published_at)` | `reaction_count >= 0 and comment_count >= 0 and share_count >= 0 and save_count >= 0 and view_count >= 0` |
| `profiles` | Thiếu | 16 | `id` | `major_id → majors.id` · `user_id → users.id` | `user_id` | — | — |
| `quiz_attempt_answers` | V21 | 15 | `id` | `attempt_id → quiz_attempts.id` | `attempt_id, question_id` | `idx_quiz_attempt_answer_attempt(attempt_id)` | — |
| `quiz_attempts` | V21 | 16 | `id` | `quiz_id → quizzes.id` · `user_id → users.id` | — | `idx_quiz_attempt_user_started(user_id, started_at)` · `idx_quiz_attempt_user_quiz_started(user_id, quiz_id, started_at)` · `idx_quiz_attempt_quiz_status(quiz_id, status)` | — |
| `quiz_image_uploads` | V21 | 8 | `id` | `owner_id → users.id` | — | `idx_quiz_image_upload_owner_status(owner_id, status)` · `idx_quiz_image_upload_expires(expires_at)` | — |
| `quiz_options` | V21 | 5 | `id` | `question_id → quiz_questions.id` | — | `idx_quiz_option_question_order(question_id, order_index)` | `order_index >= 0` |
| `quiz_questions` | V21 | 11 | `id` | `image_upload_id → quiz_image_uploads.id` · `quiz_id → quizzes.id` | — | `idx_quiz_question_quiz_order(quiz_id, order_index)` · `idx_quiz_question_image(image_upload_id)` | `order_index >= 0 and points >= 1` |
| `quizzes` | V21 | 21 | `id` | `creator_id → users.id` · `hidden_by → users.id` · `source_document_id → documents.id` · `subject_id → subjects.id` | — | `idx_quiz_status_visibility_published(status, visibility, published_at)` · `idx_quiz_subject_status(subject_id, status, visibility)` · `idx_quiz_document_status(source_document_id, status, visibility)` · `idx_quiz_creator_status_updated(creator_id, status, updated_at)` | `question_count >= 0 and attempt_count >= 0` |
| `refresh_tokens` | V17 | 6 | `id` | `user_id → users.id` | `token_hash` | — | — |
| `role` | Thiếu | 5 | `id` | — | `name` | — | — |
| `role_permissions` | Thiếu | 2 | `role_id, permissions_id` | `permissions_id → permission.id` · `role_id → role.id` | — | — | — |
| `subject_follows` | V6 | 4 | `id` | `subject_id → subjects.id ON DELETE CASCADE` · `user_id → users.id ON DELETE CASCADE` | `subject_id, user_id` | `IDXhss60db15ii309poeg5wc41oq(user_id)` | — |
| `subjects` | Thiếu | 9 | `id` | `faculty_id → faculties.id` | `code` | — | — |
| `user_auth_providers` | V3 | 5 | `id` | `user_id → users.id` | `provider, provider_id` · `user_id, provider` | — | — |
| `user_blocks` | V24 | 4 | `id` | `blocked_id → users.id` · `blocker_id → users.id` | `blocker_id, blocked_id` | `idx_user_blocks_blocker(blocker_id)` · `idx_user_blocks_blocked(blocked_id)` | — |
| `users` | Thiếu | 6 | `id` | — | `email` | — | — |
| `users_roles` | Thiếu | 2 | `user_id, roles_id` | `roles_id → role.id` · `user_id → users.id` | — | — | — |
