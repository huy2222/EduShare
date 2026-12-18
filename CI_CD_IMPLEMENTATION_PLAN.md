# EduShare — Kế hoạch triển khai CI/CD theo TC2.6 mức 5

> **Cập nhật 18/12/2026 · Đã xác minh 7 job dev và kéo image GHCR theo digest. Giai đoạn 5.1 đã thử độc lập trên Docker Linux.** Đích hiện tại dùng MySQL container trên cùng EC2. Xem [hướng dẫn EC2](docs/EC2_SETUP.md), [báo cáo Docker](DOCKERIZATION_REPORT.md) và mục 14. Thông tin trước đây về RDS và checklist các giai đoạn trước là lịch sử. Chưa phục hồi dữ liệu thật hay triển khai CD.

**Đánh giá ngày 15/12/2026** trên nhánh `chore/setup-ci-cd`, commit `c0c7da7`. Ref `origin/dev` trong bản sao Git cục bộ cũng trỏ tới commit này. Các đường dẫn bên dưới tính từ gốc repo, trừ khi ghi rõ thư mục làm việc.

## 1. Kết luận và quyết định đề xuất

**Có thể bắt đầu CI kiểm tra pull request ngay sau khi chốt cách gọi Maven Wrapper, phiên bản Node và phạm vi kiểm tra. Chưa nên tự động triển khai lên VPS.** Bản sao sạch build thành công và qua 415 lượt test. Hai trở ngại lớn nhất khi triển khai là chưa có quy trình dựng schema MySQL từ đầu và ứng dụng có thể tự tạo tài khoản quản trị mẫu nếu không chọn profile.

| Quyết định | Căn cứ | Điều kiện chuyển bước |
|---|---|---|
| Ưu tiên CI cho cả hai thư mục | Build và test đã chạy được, không cần cấp secret staging | Hai job độc lập chạy lại được trên Linux, có báo cáo test và JaCoCo |
| Bổ sung phân tích tĩnh và quét trước khi phát hành | Thiếu lint, thiếu bước kiểm tra dependency và image | Có quy tắc chặn rõ ràng, kiểm thử được trường hợp lỗi |
| Tạm chặn CD đến khi kiểm chứng MySQL và profile | Hibernate mặc định `validate`, bộ SQL thiếu schema gốc, hai file `V22`, initializer chạy với `default` | Dựng mới và nâng cấp DB thử thành công, xác nhận ứng dụng không tạo tài khoản quản trị mẫu, có bản sao lưu phục hồi được |
| Bắt đầu thu bằng chứng từ lần chạy đầu | Không có workflow trong snapshot, chưa có dữ liệu vận hành để tính TC2.6 | Lưu kết quả theo SHA, thời điểm, digest và môi trường cho từng lần chạy |

**Phạm vi.** Đã kiểm kê toàn bộ đường dẫn Git, đọc cấu hình, đối chiếu các điểm khởi động, tích hợp, kiểm thử và SQL với mã sử dụng. Đã chạy thử trên bản xuất Git của commit, không mang theo `.env`, `target`, `dist` hay `node_modules` có sẵn. Không thay đổi mã nguồn, dependency khai báo, lockfile hoặc cấu hình triển khai. Không truy cập dashboard GitHub, GHCR, VPS hay DB thật. Không kết luận trạng thái dịch vụ, quyền, secret hoặc lịch sử chạy bên ngoài repo từ việc thiếu file trong Git.

### 1.1. Bằng chứng thực nghiệm

Môi trường Windows x64, OpenJDK 21.0.8, Maven 3.9.16, Node.js 22.21.1, npm 10.9.4. Dùng cache cục bộ ngoại tuyến. Các lệnh trong bảng chạy tại từng thư mục trong bản sao tạm.

| Thư mục | Lệnh đã chạy | Kết quả |
|---|---|---|
| `backend/edushare` | `.\mvnw.cmd -o -B -ntp clean verify` | BUILD SUCCESS, 2 phút 36 giây. Biên dịch 371 file Java chính và 58 file test. Surefire báo 235 test, 0 lỗi, 0 thất bại, 0 bỏ qua. Spring Boot đóng gói JAR và JaCoCo xuất báo cáo |
| `frontend` | `npm ci --offline --no-audit --no-fund` | Cài sạch 113 gói theo lockfile trong khoảng 12 giây. Chưa kiểm tra lỗ hổng |
| `frontend` | `npm run build` | Vite tạo `dist/`, báo 402 ms. Một chunk JS 850,25 kB sau minify vượt ngưỡng cảnh báo 500 kB, lệnh vẫn thành công |
| `frontend` | `npm test` | Vitest báo 38/38 file, 180/180 test đạt trong 26,26 giây |

JaCoCo 0.8.14, số liệu tổng từ `target/site/jacoco/jacoco.xml` của lần chạy trên.

| Chỉ số | Đã phủ / tổng | Tỷ lệ |
|---|---:|---:|
| Dòng | 5.982 / 8.577 | 69,74% |
| Nhánh | 2.103 / 4.395 | 47,85% |
| Chỉ thị bytecode | 30.521 / 44.231 | 69,00% |
| Phương thức | 1.083 / 1.613 | 67,14% |

Chưa chạy trên runner Linux, chưa tải dependency với cache trống, chưa khởi động JAR với MySQL, chưa chạy Docker, Trivy hay deploy. Số đo này chỉ xác nhận bộ build/test cục bộ. Không cộng các thời gian này để suy ra độ trễ commit → staging, cũng không dùng tỷ lệ test đạt để thay cho tỷ lệ build thành công.

**Ghi chú môi trường cục bộ.** Lần thử đầu bị chặn chuyển thư mục, khiến `npm ci` làm trống `frontend/node_modules` trong workspace trước khi lỗi truy cập cache. Đã khôi phục các gói từ bản cài sạch theo chính lockfile của commit, đối chiếu 3.365 file gói trùng khớp với bản cài đó, xác nhận `npm ls --depth=0` và Vite hoạt động. Không có bản chụp các file cache hay tùy chỉnh thủ công trong `node_modules` trước lần thử.

## 2. Cấu trúc và công nghệ thực tế

Git theo dõi 700 file, gồm `.gitignore` ở gốc, 480 file backend và 219 file frontend. `output/` đã có sẵn ngoài Git. Không có POM hay `package.json` điều phối ở gốc.

```text
backend/edushare/
  .gitattributes, .gitignore, .mvn/wrapper/maven-wrapper.properties, mvnw, mvnw.cmd, pom.xml
  src/main/java/org/example/edushare/
    EdushareApplication.java
    common/                 exception, response
    config/                 security, JWT, WebSocket, ClamAV, khởi tạo dữ liệu
    feature/                12 nhóm chức năng bên dưới
    infrastructure/storage/ R2Config, R2StorageService
  src/main/resources/
    application.yaml, application-dev.yaml
    ai-moderation/          5 file chính sách, prompt và schema
    db/migration/           28 file SQL
  src/test/java/org/example/edushare/
    EdushareApplicationTests.java, feature/
  src/test/resources/
    application.yaml, db/entity-cleanup-legacy.sql, ai-moderation/manual/
frontend/
  .env.example, index.html, package.json, package-lock.json
  vite.config.js, vite.config.test.js, .figma/, taooday.txt
  src/
    main.jsx, App.jsx, App.test.jsx
    assets/ (16), components/ (54), hooks/ (4), pages/ (60)
    services/ (28), styles/ (34), test/ (1)
```

**Backend.** Một ứng dụng Spring Boot. Các lớp được tổ chức theo tính năng, có controller, service, repository, entity, DTO và các worker, provider hoặc handler tùy nhóm. Số file Java kiểm kê theo thư mục, không phải số test case.

| Nhóm | Chính | Test | Nhóm | Chính | Test |
|---|---:|---:|---|---:|---:|
| academic | 15 | 2 | Admin (quản trị) | 17 | 4 |
| aimoderation | 34 | 12 | auth | 62 | 13 |
| chat | 23 | 1 | document | 48 | 9 |
| notification | 8 | 3 | post | 60 | 8 |
| quiz | 42 | 1 | report | 16 | 1 |
| social | 14 | 1 | user | 14 | 2 |
| Điểm vào, common, config, infrastructure | 18 | 1 | **Tổng** | **371** | **58** |

**Frontend.** React SPA dùng JSX, CSS và BrowserRouter. `src/main.jsx` khởi tạo Google OAuth và router, `src/App.jsx` khai báo route. `src/services/apiClient.js` xử lý HTTP, CSRF, cookie và refresh phiên. `chatApi.js` và `notificationApi.js` mở WebSocket. Test nằm cạnh mã chức năng và ở gốc frontend. `.figma/visual-qa.cjs` tham chiếu Playwright bằng đường dẫn tuyệt đối trên máy Windows, không có script npm gọi nó.

### 2.1. Phiên bản và nguồn xác nhận

| Thành phần | Hiện trạng |
|---|---|
| Java, Maven | `backend/edushare/pom.xml` đặt Java 21. `.mvn/wrapper/maven-wrapper.properties` dùng Wrapper 3.3.4, `only-script`, tải Maven 3.9.16. Dùng JDK 21 và Wrapper cho CI |
| Backend | `org.example:edushare:0.0.1-SNAPSHOT`, Spring Boot 4.1.1. JAR chứa Spring MVC và WebSocket 7.0.9, Security 7.1.1, Spring Data JPA 4.1.1, Hibernate 7.4.5.Final. Có OAuth2 Resource Server, validation, mail |
| Dữ liệu | JAR dùng MySQL Connector/J 9.7.0. Không tìm thấy phiên bản máy chủ MySQL được ghim. H2 2.4.240 chỉ dùng test |
| Thư viện | POM khai báo MapStruct 1.6.3, Lombok–MapStruct binding 0.2.0, AWS SDK BOM 2.32.0 và S3, PDFBox 3.0.8, Google API Client 2.9.1, Google GenAI 2.7.0. Classpath test có Lombok 1.18.46 |
| Node và npm | Không có `engines`, `packageManager` hay `.nvmrc` của dự án. `package-lock.json` dùng lockfileVersion 3. Đề xuất ghim ban đầu Node 22.21.1 và npm 10.9.4 theo lần xác minh, có lịch nâng bản vá |
| Frontend | `edushare-frontend@0.0.0`. Lockfile chốt React và React DOM 19.3.1, React Router DOM 7.18.5, `@react-oauth/google` 0.12.2, Vite 8.3.5, `@vitejs/plugin-react` 6.1.2 |
| Test | Surefire 3.5.6, JUnit Jupiter Engine 6.0.3, Mockito 5.23.0, AssertJ 3.27.7, JaCoCo 0.8.14. Frontend có Vitest 5.0.5, jsdom 27.4.0, Testing Library React 16.3.3 và jest-dom 6.9.1 |

Vitest trong lockfile yêu cầu `^22.12.0 || ^24.0.0 || >=26.0.0`. Vite và plugin React cho phép `^20.19.0 || >=22.12.0`. Node 20 có thể đáp ứng Vite nhưng nằm ngoài yêu cầu của Vitest. `package.json` dùng `latest` cho React, React DOM, Vite và plugin React. Giữ lockfile, dùng `npm ci` và review riêng các thay đổi dependency.

## 3. Build, phân tích tĩnh và kiểm thử

| Hạng mục | Backend | Frontend |
|---|---|---|
| Build | Compiler plugin cấu hình annotation processors Lombok và MapStruct cho compile và testCompile. Spring Boot repackage tạo `target/edushare-0.0.1-SNAPSHOT.jar` | Scripts hiện có là `dev`, `build`, `test`, `preview`. `vite build` tạo `dist/` |
| Lint / phân tích tĩnh | Chưa thấy cấu hình thực thi Checkstyle, SpotBugs, PMD hay tương đương | Không có script `lint`, cấu hình ESLint hoặc dependency ESLint trực tiếp |
| Unit | Có test nghiệp vụ và mock, 22 file dùng `@ExtendWith(Mockito...)`. Ví dụ `DocumentServiceTest`, `RefreshTokenServiceTest` và `RiskEvaluatorTest` | Test service với mock fetch, component và trang với React Testing Library. `src/test/setup.js` nạp jest-dom và cleanup sau mỗi test |
| Tích hợp | 10 file `@SpringBootTest`, 9 file `@DataJpaTest`, có MockMvc và `@MockitoBean`. Nhiều test chỉ định H2 riêng. Surefire chạy chung các lớp `*IntegrationTest` và unit, chưa có bộ Failsafe tách riêng | Vitest chạy jsdom. Có kiểm tra luồng UI và proxy, gồm 21 file trang, 8 component, 7 service, App và Vite config. Chưa thấy bộ E2E chạy trình duyệt kết nối backend thật trong scripts |
| Coverage | `prepare-agent` và `report` ở vòng đời Maven, report tại `verify`. Surefire dùng `@{argLine}` cùng javaagent Mockito từ Maven local repository. Chưa có `jacoco:check` | Chưa cấu hình provider, script hay ngưỡng coverage. Chưa có số đo, không coi là 0% |

`EdushareApplicationTests` chỉ kiểm tra tham chiếu lớp khởi động. Bằng chứng khởi tạo Spring context đến từ các test khác, ví dụ `ChatControllerIntegrationTest` và `QuizControllerIntegrationTest`. `src/test/resources/application.yaml` dùng H2 in-memory `MODE=MySQL`, `create-drop` và cấu hình riêng cho mail, JWT, Google, OTP, R2, ClamAV. Không thấy test chạy trực tiếp chuỗi SQL trên MySQL. Bộ 6 PDF và `cases.json` trong `ai-moderation/manual/` được README mô tả là đánh giá thủ công.

**Hệ quả cho CI.** Giữ `verify` để sinh JaCoCo. Không ghi đè `argLine` hoặc bỏ test để làm xanh build. Lưu báo cáo Surefire và JaCoCo theo danh sách đường dẫn sau khi kiểm tra nội dung nhạy cảm. Chỉ đo coverage frontend nếu quyết định bổ sung provider phù hợp. TC2.6 do đề bài cung cấp không đặt ngưỡng coverage.

## 4. Cấu hình môi trường và dịch vụ

### 4.1. Backend

`backend/edushare/src/main/resources/application.yaml` có 65 tên biến khác nhau trong biểu thức placeholder. Bảng chỉ liệt kê tên và hành vi. Không đưa thông tin đăng nhập, khóa, email hay định danh tài khoản vào báo cáo.

| Nhóm | Tên biến trong YAML | Hành vi và việc cần kiểm tra |
|---|---|---|
| MySQL | `DB_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JPA_DDL_AUTO` | Mặc định dùng MySQL localhost cổng 3307, schema `edushare`, có thông tin đăng nhập dự phòng và một khối cấu hình mẫu trong chú thích. Hibernate `validate`, JDBC dùng UTC, Open Session in View tắt. Cấp cấu hình riêng cho staging |
| JWT và phân quyền | `JWT_SECRET_KEY`, `JWT_ACCESS_DURATION_SECONDS`, `JWT_ISSUER`, `APP_ADMIN_EMAIL`, `TOKEN_REVOCATION_CLEANUP_CRON` | Khóa JWT không có mặc định. `JwtService` và `CustomJwtDecoder` dùng HS512. `AuthorizationDataInitializer` có thể gán quyền quản trị cho tài khoản khớp email được cấu hình |
| Cookie, CORS | `AUTH_COOKIE_NAME`, `AUTH_COOKIE_SECURE`, `AUTH_COOKIE_SAME_SITE`, `AUTH_COOKIE_PATH`, `CORS_ALLOWED_ORIGINS` | Mặc định Secure, SameSite Lax, origin cục bộ. `SecurityConfig` cho phép credentials và từ chối wildcard. `application-dev.yaml` tắt Secure với cả hai cookie |
| Phiên refresh | `REFRESH_TOKEN_LIFETIME`, `REFRESH_TOKEN_RETENTION`, `REFRESH_TOKEN_CLEANUP_CRON`, `REFRESH_COOKIE_NAME`, `REFRESH_COOKIE_PATH`, `REFRESH_COOKIE_DOMAIN`, `REFRESH_COOKIE_SAME_SITE`, `REFRESH_COOKIE_SECURE` | Kiểm tra HTTPS, path và domain khi đi qua proxy. Cả hai cookie service đều từ chối SameSite None khi Secure tắt |
| Google | `GOOGLE_LINK_TOKEN_SECRET`, `GOOGLE_LINK_TOKEN_EXPIRATION_MINUTES` | Không có mặc định cho khóa liên kết. `LinkTokenService` kiểm tra ít nhất 64 byte UTF-8 khi dùng. `app.google.client-id` đang ghi trực tiếp trong YAML, chưa có placeholder `GOOGLE_CLIENT_ID`. Đối chiếu với client ID frontend và origin staging |
| OTP | `OTP_LENGTH`, `OTP_EXPIRATION_MINUTES`, `OTP_MAX_ATTEMPTS`, `OTP_RESEND_COOLDOWN_SECONDS`, `OTP_MAX_RESENDS`, `OTP_HMAC_SECRET` | HMAC có thể dùng lại khóa JWT theo YAML. `OtpProperties` yêu cầu tối thiểu 32 ký tự. Đề xuất tách khóa riêng |
| SMTP | `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | Mặc định SMTP Gmail cổng 587, auth và STARTTLS. `EmailService` gửi OTP xác minh và đặt lại mật khẩu. Dùng hộp thư thử được kiểm soát nếu cần test tích hợp |
| Cloudflare R2 | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Cả bốn không có mặc định. `R2Config` tạo S3 client, `R2StorageService` lấy bucket. Dùng bucket staging tách riêng |
| ClamAV | `CLAMAV_HOST`, `CLAMAV_PORT`, `CLAMAV_TIMEOUT_MILLISECONDS` | `VirusScanService` kết nối dịch vụ quét file, mặc định localhost cổng 3310. Đây là quét tài liệu tải lên. TC2.6 còn cần quét code, dependency và image trong pipeline |
| Worker quét | `DOCUMENT_SCAN_POLL_DELAY_MILLISECONDS`, `DOCUMENT_SCAN_RETRY_DELAY_MILLISECONDS`, `DOCUMENT_SCAN_STALE_AFTER_MILLISECONDS` | `DocumentScanWorker` lấy việc, thử lại và xử lý trạng thái quét bị treo |
| Preview | `GOTENBERG_URL`, `DOCUMENT_PREVIEW_TIMEOUT_SECONDS`, `DOCUMENT_PREVIEW_RETRY_DELAY_MILLISECONDS`, `DOCUMENT_PREVIEW_POLL_DELAY_MILLISECONDS` | Mặc định Gotenberg localhost cổng 3000. `DocumentPreviewWorker` xử lý tài liệu Office đã quét sạch. Theo dõi hàng đợi và lỗi chuyển đổi |
| AI, nhà cung cấp | `AI_MODERATION_ENABLED`, `AI_EXTERNAL_TRANSFER_ALLOWED`, `AI_PROVIDER`, `AI_MODEL`, `AI_FALLBACK_MODELS`, `AI_MAX_MODELS_PER_ANALYSIS`, `AI_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Hai cờ đầu mặc định tắt. Khóa chung có thể ghi đè khóa riêng. `ProviderRegistry` và provider kiểm tra việc cho phép chuyển dữ liệu, model, giới hạn và khóa khi bật. Giữ tắt ở CI thông thường |
| Giới hạn AI | `AI_TIMEOUT`, `AI_MAX_RETRIES`, `AI_MAX_FILE_SIZE_MB`, `AI_MAX_PDF_PAGES`, `AI_MAX_OUTPUT_TOKENS`, `AI_MAX_CONCURRENT_JOBS`, `AI_POLL_DELAY_MILLISECONDS` | Theo dõi retry, giới hạn đồng thời và thời gian xử lý nếu kích hoạt |

Ngoài danh sách YAML, `ClamAVConfig` đọc `clamav.core-pool-size`, `clamav.max-pool-size` và `clamav.queue-capacity` qua `@Value` có mặc định. `EdushareApplication` bật scheduling. Worker có thể hoạt động ngay sau khi context khởi tạo. `AcademicDataInitializer`, `ManagedPermissionInitializer` và `AuthorizationDataInitializer` chạy lúc khởi động, cần kiểm tra quyền và dữ liệu thực tế sau migration.

**Ranh giới cấu hình.** Sáu biến không có giá trị dự phòng trong YAML chính là `JWT_SECRET_KEY`, `GOOGLE_LINK_TOKEN_SECRET` và bốn biến R2. Kiểm tra chúng trước khi chạy ứng dụng với cấu hình chính. Không suy ra rằng mọi biến đều được kiểm tra ngay lúc khởi động. Maven compile và bộ test H2 vừa chạy không cần secret staging.

### 4.2. Frontend và reverse proxy

- `frontend/.env` tồn tại cục bộ, được Git bỏ qua. `.env.example` có `VITE_GOOGLE_CLIENT_ID`, `VITE_API_BASE_URL`, `VITE_API_PROXY_TARGET`. `src/main.jsx` còn đọc `VITE_ENABLE_STRICT_MODE`, chưa có trong mẫu. Thiếu Google client ID vẫn build được vì mã dùng chuỗi rỗng dự phòng. Cần thử đăng nhập riêng.
- Giá trị `VITE_*` được mã client sử dụng phải được xem là công khai. Cấp URL và client ID công khai khi build bản phát hành. Không đặt secret vào bundle. Chỉ thay biến trên container Nginx sau khi build sẽ không thay giá trị đã biên dịch vào JS.
- Vite dev proxy hỗ trợ WebSocket, mặc định chuyển tới localhost cổng 8080. `vite.config.js` và `vite.config.test.js` xử lý cả `/api/...` lẫn `/api/v1/...` thành `/edushare/api/v1/...` đúng một lần. Backend lắng nghe cổng 8080 với context `/edushare`. `PostImageUrls` còn tạo đường dẫn bắt đầu bằng `/api/`. Đề xuất giữ `VITE_API_BASE_URL=/api` cùng origin và tái hiện quy tắc này ở Nginx.
- `WebSocketConfig` đăng ký `/api/v1/ws/messages` và `/api/v1/ws/notifications` dưới context backend. Proxy phải hỗ trợ Upgrade, Connection và WSS cho cả hai tuyến từ trình duyệt. Chuyển đúng Host, scheme, cookie, header CSRF và origin. Dùng HTTPS, đưa origin staging cụ thể vào danh sách CORS.
- Dành fallback `index.html` cho route BrowserRouter như `/subjects`. Không để API lỗi trả HTML của SPA. Giới hạn upload Spring là 25 MB mỗi file và 26 MB mỗi request. Cấu hình proxy tương thích, thử cả file sát ngưỡng và quá ngưỡng.

### 4.3. Khả năng dựng MySQL và nâng cấp schema

1. `db/migration/` có 28 file từ V2 đến V28, tương ứng 27 số phiên bản. Không thấy V1 hoặc script dựng đầy đủ schema rỗng. `V2__refactor_email_verifications.sql` bắt đầu bằng `ALTER TABLE email_verifications`, đòi hỏi bảng có sẵn.
2. `V22__add_quiz_report_and_hidden_fields.sql` và `V22__post_review_sessions.sql` cùng số phiên bản. Đây là xung đột nếu dùng công cụ đòi phiên bản duy nhất. Chưa có bằng chứng lỗi Flyway hiện tại vì POM và JAR không có Flyway/Liquibase, cũng chưa thấy runner SQL riêng trong Git.
3. `V28__normalize_entity_storage.sql` ghi MySQL 8.0.16+, dùng JSON_TABLE, kiểm tra dữ liệu cũ, yêu cầu dừng instance cũ và có thao tác xóa cột. V12 cũng xóa cột. `src/test/resources/db/entity-cleanup-legacy.sql` là fixture cho dữ liệu cũ, không đủ dựng hệ thống. H2 `create-drop` không xác minh các bước này.
4. **Trước CD**, đối chiếu schema và lịch sử SQL thực đã áp dụng cho từng môi trường. Chọn một phiên bản MySQL cụ thể phù hợp, chốt công cụ hoặc script có sổ theo dõi phiên bản và checksum. Tạo baseline đã kiểm chứng cho DB mới, lập đường nâng cấp riêng cho DB cũ. Xử lý cả hai thay đổi V22 theo lịch sử thực, không tự đổi số migration đã chạy hoặc chạy lại toàn bộ SQL trên DB sống.
5. Thử trên hai DB dùng một lần, một trống và một đại diện phiên bản cũ với dữ liệu tổng hợp. Yêu cầu schema cuối qua `validate`, khởi động ứng dụng, đọc dữ liệu và kiểm tra lần chạy lại không áp dụng trùng. Thử phục hồi từ backup trước thay đổi phá hủy. Giữ `validate` cho staging, tránh dùng `update` hoặc `create-drop` để bỏ qua vấn đề.

## 5. Rủi ro theo thời điểm

| Ưu tiên | Dấu hiệu đã thấy | Hậu quả có thể xảy ra và cách xử lý đề xuất |
|---|---|---|
| Trước CI | Maven ở `backend/edushare`, npm ở `frontend` | Đặt đúng working directory của từng job và đường dẫn cache, artifact từ gốc repo |
| Trước CI | Git lưu `mvnw` ở mode `100644`, EOL là LF theo `.gitattributes` | Trên Linux gọi `sh ./mvnw` để không phụ thuộc bit thực thi. Có thể sửa mode Git trong thay đổi riêng sau này. Runner mới phải truy cập được Maven distribution, repository và npm registry |
| Trước CI | Không ghim Node trong project, không có script lint | Dùng phiên bản đã kiểm chứng, `npm ci` đầy đủ devDependencies. Không gọi `npm run lint` trước khi tạo và chạy thử script |
| Trước CI | `apiClient.auth.test.js` kiểm tra URL `/api/...`. Test Spring dùng H2 `create-drop` | Không đưa URL staging vào test frontend. Không cho job test thừa hưởng `SPRING_DATASOURCE_*`, khóa thật hay quyền truy cập DB dùng chung. Tách hẳn test MySQL sau này |
| Theo dõi CI | `EmailVerificationConcurrencyTest` chờ 5 và 10 giây, nhiều Spring context và worker theo lịch | Theo dõi test chập chờn trên runner hạn chế CPU/RAM, lưu log đã lọc, điều tra nguyên nhân trước khi thay timeout. Chưa thấy thất bại trong lần đo |
| Trước đóng gói | Có cả `.jar` và `.jar.original`, `.env` cục bộ, `target/`, `dist/`, `.figma/` | Chọn đúng Boot JAR đã test và `dist/` phát hành. Chỉ copy artifact cần thiết vào image, giới hạn build context, không dùng `COPY . .` tùy tiện |
| Chặn staging | `config/DevelopmentAdminInitializer.java` có tài khoản và mật khẩu mẫu viết trực tiếp, chạy với `default` và `dev`. `AdminInitializerProfileTest` xác nhận hành vi | Đặt rõ `SPRING_PROFILES_ACTIVE=staging`, không kèm `dev` hoặc `default`. Đây là lựa chọn đề xuất, chưa có `application-staging.yaml`. Kiểm tra profile hiệu lực và tài khoản cũ. Việc đổi profile không xóa user đã tạo. Rà soát riêng việc loại bỏ thông tin ghi sẵn và thay khóa/mật khẩu nếu từng sử dụng |
| Chặn staging | DB trống, SQL chưa có quy trình, cấu hình nhiều dịch vụ trỏ localhost | Hoàn thành mục 4.3. Trong Compose dùng DNS dịch vụ và cổng nội bộ thực tế, chờ MySQL sẵn sàng. Xác minh R2, SMTP, ClamAV, Gotenberg theo luồng sử dụng |
| Chặn staging | Chưa có Nginx, origin mặc định là local, cookie Secure | Kiểm thử HTTPS, refresh, CSRF, tải ảnh, tải file, route sâu và hai WebSocket qua domain staging trước khi công nhận deploy |

`.gitignore` gốc có quy tắc `backend/src/main/resources/application-local.*` và `application-secret.*` lệch cấp so với `backend/edushare/src/...`. Kiểm tra `git check-ignore` cho file giả định `backend/edushare/src/main/resources/application-secret.yaml` không khớp. `backend/edushare/.gitignore` có bỏ qua `target/`. Đề xuất sửa quy tắc trước khi tạo file cấu hình cục bộ mới. Không đặt secret thật trong resources vì có thể bị đóng gói vào JAR.

## 6. Đối chiếu TC2.6 mức 5

Đã xác minh Docker, Compose, Nginx và workflow phát hành image lên GHCR ở mục 14. Chưa triển khai CD, rollback hoặc giám sát sau triển khai.

| Yêu cầu do đề bài cung cấp | Hiện trạng | Bằng chứng cần có để kết luận đạt |
|---|---|---|
| Pipeline ≥ 6 chặng | **Đang triển khai.** Build, lint, test, quét và đóng gói có cấu hình. Hai image ứng dụng đạt gate tại local. Chưa tự động triển khai | Một lần chạy tự động trên cùng SHA thể hiện đầy đủ các chặng ở mục 7, điều kiện chặn và kết quả |
| Build thành công ≥ 90% | **Chưa đo được.** Một bản build cục bộ thành công chưa đủ | Bảng tổng hợp các lượt build theo thời gian, số thành công, thất bại, hủy và liên kết run |
| ≥ 10 lần triển khai tự động phân bố theo tiến độ | **Chưa có bằng chứng xác minh** | Ít nhất 10 lần staging thành công gắn với các thay đổi thực ở nhiều mốc, lưu SHA, digest, ngày giờ và smoke test |
| Commit → staging ≤ 15 phút | **Chưa đo được** | Mốc commit và mốc staging đúng bản đã sẵn sàng, thời lượng từng lần, số lần vượt 900 giây |
| Secret do nền tảng quản lý | **Một phần.** Publish dùng GITHUB_TOKEN. Biến runtime tách khỏi image. Chưa xác minh quản lý secret môi trường thật | Cấu hình Environment, danh sách tên biến đã che giá trị, quyền job và bằng chứng CI không nhận secret deploy |
| Đánh phiên bản | **Một phần.** Đã kiểm tra tag SHA và cặp digest GHCR trong lab. Tag release và bản vận hành còn chờ | Truy vết được commit → run → cặp image theo digest → bản đang chạy và bản trước |
| Rollback | **Chưa có cơ chế trong repo** | Diễn tập quay lại bản đã kiểm chứng, xác nhận dữ liệu và dịch vụ sau phục hồi |
| Giám sát sau triển khai | **Chưa có cơ chế trong repo** | Lịch sử kiểm tra định kỳ, cảnh báo thử, log sự cố và kết quả xử lý theo phiên bản |

**Kết luận đánh giá.** Chưa đủ bằng chứng công nhận mức 5. Không quy đổi thành điểm số hoặc mức thấp hơn khi chưa có thang mô tả các mức đó.

## 7. Pipeline mục tiêu và cơ chế vận hành đề xuất

Dùng GitHub Actions ở gốc monorepo. Đề xuất PR vào `dev` và `main` chạy các kiểm tra, push vào `dev` sau khi tích hợp chạy tiếp đến staging. Hai ref có trong bản Git cục bộ, cần xác nhận quy ước nhánh trước khi bật trigger. Chưa đề xuất tự động triển khai production.

| Chặng | Công việc và điều kiện đạt | Đầu ra |
|---|---|---|
| 1. Build | Chạy song song `sh ./mvnw -B -ntp clean compile` và `npm ci` rồi `npm run build`. Ghi SHA, công cụ, thời gian | Kết quả compiler và `dist/` đúng cấu hình công khai của bản phát hành |
| 2. Phân tích tĩnh | Đề xuất ESLint cho JS/JSX và một bộ kiểm tra Java như Checkstyle. Chọn quy tắc có ích, chạy thử và xử lý lỗi trước khi đặt làm điều kiện bắt buộc | Báo cáo theo file, lỗi chặn được merge hoặc phát hành |
| 3. Test và đóng gói ứng dụng | Giữ cùng workspace backend, chạy `sh ./mvnw -B -ntp verify` sau compile. Frontend chạy `npm test` với cấu hình test riêng. Thêm kiểm tra MySQL dùng một lần sau khi giải quyết baseline | Surefire, JaCoCo, kết quả Vitest, Boot JAR. Không build lại từ một commit khác |
| 4. Quét mã, secret và thư viện | Dùng Trivy quét filesystem, lockfile, JAR đã đóng gói và cấu hình hạ tầng. Đối chiếu báo cáo thực có package Maven bắc cầu và npm. Kiểm tra cả khi máy quét lỗi hoặc DB lỗ hổng không tải được | Báo cáo đã che dữ liệu. Đề xuất chặn secret xác thực và lỗi HIGH/CRITICAL chưa được xử lý hoặc miễn trừ có hạn, có người phụ trách |
| 5. Docker và GHCR | Đóng gói JAR trên Java 21 runtime và `dist/` trên Nginx. Trivy quét riêng cả hai image trước khi cho phát hành. Chỉ push từ nhánh tin cậy sau khi các kiểm tra đạt | Hai image gắn `sha-<commit>`, lưu digest chính xác của từng image và checksum artifact |
| 6. Tự động triển khai | Job dùng GitHub Environment `staging`, tuần tự hóa theo môi trường, kiểm tra phiên bản, backup và migration khi cần. VPS kéo đúng cặp digest và chạy Docker Compose, chờ sẵn sàng có timeout | Nhật ký triển khai, SHA, cặp digest cũ/mới và phiên bản schema |
| 7. Xác minh và giám sát | Kiểm tra phiên bản, HTTP, dữ liệu và tuyến proxy. Ghi kết quả staging, cảnh báo và kích hoạt quy trình phục hồi khi lỗi | Thời điểm sẵn sàng, độ trễ, kết quả smoke test và rollback nếu có |

Chặng có thể là step có tên rõ ràng trong các job song song. Dùng cùng workspace cho compile và verify, không chạy `clean` giữa hai bước. Giữ thứ tự phụ thuộc tại điểm phát hành, không bỏ qua kiểm tra thất bại. Nếu tách job, truyền artifact đã kiểm tra theo đúng run và SHA. Workflow PR không cấp quyền push hoặc deploy.

### 7.1. Secret và quyền

- Dùng GitHub Environment `staging` giới hạn nhánh. Dự kiến dùng Environment Secrets cho khóa SSH, thông tin đăng nhập DB, khóa ký JWT, liên kết Google, OTP, R2 và SMTP. Chỉ thêm khóa AI nếu bật tính năng. Dùng Variables cho domain, origin, cổng, client ID công khai và cờ tính năng. Không tạo bất kỳ secret nào trong đợt đánh giá.
- CI chỉ cần quyền đọc mã. Chỉ cấp `packages: write` cho job phát hành tin cậy dùng `GITHUB_TOKEN`. Với GHCR riêng tư, cấu hình VPS có quyền đọc package tối thiểu. Xác minh host key SSH bằng nguồn tin cậy, giới hạn tài khoản deploy.
- Truyền bí mật lúc chạy qua kênh bảo mật. Nếu cần file môi trường trên VPS, giới hạn quyền đọc, đặt ngoài Git và quản lý vòng đời. Không in `env`, cấu hình Compose đã nội suy, token hay dữ liệu nhạy cảm trong log, artifact, ảnh minh chứng, Docker build args hoặc layer.
- Rà soát riêng các giá trị ghi trực tiếp trong YAML chính và initializer. Nếu từng được dùng ở môi trường chia sẻ thì thay thông tin đăng nhập và kiểm tra lịch sử sử dụng. Không công bố lại giá trị trong báo cáo hoặc ticket.

### 7.2. Staging, rollback và giám sát

**Kiến trúc đề xuất.** Một VPS chạy Docker Compose. Nginx phục vụ SPA, kết thúc TLS và proxy HTTP/WebSocket tới backend. MySQL có volume riêng và backup ngoài volume. Chỉ công khai cổng web cần thiết. Đặt MySQL, ClamAV và Gotenberg trong mạng nội bộ nếu tự host, hoặc trỏ tới dịch vụ sẵn có đã xác minh. Đo RAM, đĩa và CPU của VPS trước khi chọn cách bố trí. R2, SMTP, Google và tùy chọn AI dùng cấu hình staging.

**Xác minh bản phát hành.** Lưu một bản ghi cho mỗi lần triển khai gồm SHA, run ID, thời gian UTC, digest của backend và frontend, revision cấu hình và phiên bản schema. Đối chiếu image đang chạy trên VPS với bản ghi trước khi đánh dấu thành công. Tag phiên bản như `vX.Y.Z` chỉ bổ sung khi dự án phát hành chính thức. Không dùng riêng `latest` làm mốc rollback.

**Smoke test tối thiểu sau deploy.**

1. Yêu cầu `/` và route sâu `/subjects` qua HTTPS, xác nhận HTML và asset chính tải được.
2. Gọi `GET /api/academic/faculties` qua Nginx và kiểm tra đường dẫn có `/api/v1/`. Upstream dự kiến là `/edushare/api/v1/academic/faculties`. Kiểm tra HTTP 200, JSON có `code` thành công và `result` dạng danh sách. `SecurityConfig` cho phép GET này, `AcademicCatalogService.getFaculties()` đọc repository. Đây là phép thử sẵn có cho proxy, ứng dụng và DB.
3. Kiểm tra CSRF và luồng xác thực bằng tài khoản thử riêng, không ghi cookie. Kiểm tra WebSocket có xác thực cho chat và thông báo. Kiểm tra upload → quét → preview với file tổng hợp theo lịch hoặc khi thay đổi phần tài liệu. Không gửi dữ liệu thật tới nhà cung cấp AI.
4. Đề xuất kiểm tra HTTP mỗi phút, báo động sau ba lỗi liên tiếp. Theo dõi tỷ lệ 5xx, độ trễ, restart, tài nguyên VPS, dung lượng DB và trạng thái xử lý tài liệu. Dùng bộ kiểm tra bên ngoài VPS để nhận biết mất máy chủ. Lưu thời điểm, phiên bản và kết quả cảnh báo đã thử. Có thể bổ sung readiness chuyên dụng sau khi xác định nhu cầu.

**Khi bản mới lỗi.** Dừng phát hành tiếp theo và lưu log đã lọc. Nếu schema tương thích ngược, dùng bản ghi tốt gần nhất để kéo lại cả hai image theo digest và cấu hình tương ứng, chạy lại Compose và smoke test. Ghi lần phát hành lỗi dù phục hồi thành công. Nếu schema đã thay đổi phá hủy, chặn rollback tự động, dừng ghi khi cần và đánh giá sửa tiến hoặc phục hồi theo kế hoạch đã diễn tập. Xác nhận rủi ro mất dữ liệu trước khi khôi phục DB. Không tự động xóa volume hay chạy lại SQL cũ. Diễn tập trên staging trước khi phụ thuộc vào cơ chế này.

### 7.3. Cách đo và lưu bằng chứng mức 5

| Chỉ số | Quy ước đề xuất, thống nhất trước lần chạy đầu |
|---|---|
| Build ≥ 90% | Đơn vị là một lần chạy build bắt buộc cho cả repo. Thành công khi cả hai phần build đạt. Tỷ lệ = 100 × số lượt đạt / tổng lượt đã kết thúc có chạy build. Giữ các lượt thất bại ban đầu khi chạy lại, công khai lượt hủy và lý do, không tính job bị bỏ qua là đạt. Báo thêm tỷ lệ thành công toàn workflow để thấy lỗi test, scan và deploy |
| Ít nhất 10 deploy | Đếm tự động khi staging thực sự chạy SHA mới và qua smoke test. Không tính chạy lại cùng bản, deploy thủ công hoặc rollback. Đề xuất 5 mốc phát triển liên tiếp sau khi mở CD, mỗi mốc ≥ 2 thay đổi hữu ích. Lưu dòng thời gian và URL từng run, tránh dồn vào cuối kỳ |
| ≤ 15 phút | Tính `ready_at_utc − committed_at_utc` cho SHA được deploy. Lấy committer timestamp của commit tích hợp trên nhánh staging và thời điểm xác nhận đúng bản, qua smoke test. Lưu cả push, queue, start, finish, lỗi và retry. Không đặt lại mốc khi rerun. Kiểm tra từng lượt ≤ 900 giây, báo cả giá trị lớn nhất và số lần vượt |
| Bằng chứng | Lưu theo run và SHA gồm trạng thái từng chặng, log đã lọc, test, coverage, scan, digest, phiên bản schema, thời gian và kết quả kiểm tra sau deploy. Tổng hợp theo tuần, lưu đủ đến khi chấm. Bổ sung một diễn tập rollback và một cảnh báo thử có thời gian và kết quả |

**Ngân sách thử nghiệm cho 15 phút**, chưa phải số đo trên Actions. Dành 2 phút từ commit đến khi sẵn sàng build, 5 phút cho build/lint/test chạy song song giữa hai phần, 4 phút cho scan, đóng gói và push, 3 phút cho pull, triển khai và xác minh, 1 phút dự phòng. Cache Maven theo POM và Wrapper, cache npm theo lockfile. Đo cả cache nóng và lạnh. Cảnh báo sớm khi tiến gần 900 giây. Nếu vượt, truy nguyên thời gian chờ, tải dependency, quét và pull image trước khi tối ưu.

## 8. Cấu trúc file và lộ trình

Các file đánh dấu đã tạo thuộc Giai đoạn 1 và 2. Các đường dẫn còn lại là đề xuất cho những giai đoạn sau.

```text
.github/scripts/ci_reports.py    # Đã tạo, lọc JUnit XML và ghi Job Summary
.github/scripts/lint_report.py   # Đã tạo, tổng hợp Checkstyle và ESLint
.github/scripts/security_scan.py # Đã tạo, chạy Trivy, lọc dữ liệu và áp dụng ngưỡng
.github/trivy-secret.yaml        # Đã tạo, bổ sung quy tắc quét secret
.github/workflows/
  ci.yml                         # Đã tạo, build, test, lint và quét trên push, PR và chạy thủ công
  staging.yml                    # điều phối CI, quét, GHCR và deploy cho cùng SHA
  rollback.yml                   # phục hồi có kiểm soát từ bản ghi đã xác minh
backend/edushare/
  Dockerfile
  .dockerignore
  config/checkstyle.xml          # Đã tạo cho Java chính và test
frontend/
  .nvmrc
  eslint.config.js               # Đã tạo cho JS, JSX, test và công cụ
  Dockerfile
  .dockerignore
  nginx/default.conf             # SPA, API, WebSocket, giới hạn upload
deploy/
  compose.staging.yml
  .env.staging.example           # chỉ tên biến và placeholder công khai
  db/README.md                   # baseline, lịch sử áp dụng, xử lý V22 và phục hồi
  scripts/
    deploy.sh
    smoke-test.sh
    rollback.sh
docs/ci-cd/
  runbook.md                     # vận hành, phân quyền, cảnh báo và xử lý sự cố
  tc2.6-evidence.md              # chỉ mục minh chứng đã lọc theo mốc
```

Khi tách workflow, có thể cho `staging.yml` gọi lại `ci.yml` dưới dạng workflow tái sử dụng. Chọn duy nhất một điểm kích hoạt cho push vào `dev` để tránh chạy CI hai lần. Giữ SQL hiện có tại `backend/edushare/src/main/resources/db/migration/` trong khi điều tra lịch sử, tránh sao chép thành hai nguồn migration.

| Giai đoạn | Việc thực hiện | Điều kiện hoàn tất |
|---|---|---|
| 0. Chuẩn bị | Chốt checklist mục 9, lưu số đo gốc, xác định phạm vi workflow đầu | Có lệnh chạy rõ ràng và danh sách điều kiện chặn |
| 1. CI đầu tiên | **Đã hoàn thành theo chủ dự án.** Build/test hai module thành công trên GitHub và nhánh CI đã merge vào dev | Lưu thêm URL và minh chứng vận hành khi có |
| 2. Kiểm soát chất lượng | **Đã hoàn thành theo chủ dự án.** Ba job đạt trên push và PR ở `a9ddf05` | Giữ Quality Gate và theo dõi việc thay credential từng lộ |
| 3. Chuẩn bị triển khai | **Đang thực hiện.** Profile, probe, cấu hình và MySQL thử nghiệm đã kiểm chứng cục bộ | Chốt schema, xác minh cả hai V22, dựng mới, nâng cấp, chạy lặp, phục hồi và xác minh CI theo mục 12 |
| 4. Đóng gói | Tạo image từ artifact đã kiểm tra, quét image, đưa lên GHCR, chạy thử Compose và Nginx trong môi trường tách biệt | Pull theo digest được, không phụ thuộc file cá nhân, qua thử nghiệm DB, profile, HTTPS và proxy |
| 5. Mở staging sớm | Cấu hình Environment, tự động deploy từ nhánh tin cậy, lưu bản tốt trước, smoke test, cảnh báo, thử rollback | Một thay đổi thực đi từ commit đến staging có đủ bằng chứng. Thử phục hồi đã thành công |
| 6. Duy trì đến khi chấm | Phân bố các lần deploy theo 5 mốc dự kiến, rà soát số liệu hằng tuần và xử lý lần vượt ngưỡng | ≥ 10 lần tự động thành công phân bố theo tiến độ, build ≥ 90%, kiểm tra từng lần ≤ 15 phút và đủ minh chứng vận hành |

## 9. Checklist trước GitHub Actions workflow đầu tiên

### Đã xác minh trong lần đánh giá này

- [x] Xác định hai thư mục làm việc, phiên bản công cụ, Wrapper, lockfile, lệnh build/test và đường dẫn artifact.
- [x] Kiểm tra bản xuất Git không kèm `.env` cá nhân. Ghi số liệu gốc cho test và coverage backend.
- [x] Xác định giới hạn của H2, proxy Vite, placeholder runtime và các cấu hình còn thiếu.

### Trạng thái chuẩn bị ngày 16/12/2026

- [x] Cấu hình các nhánh push, PR và chạy thủ công, dùng runner Ubuntu và quyền `contents: read`.
- [x] Chọn JDK 21, Maven 3.9.16 qua Wrapper với `sh ./mvnw`, Node 22.21.1 và npm 10.9.4. Đặt khóa cache theo từng module và chạy không có cờ offline.
- [x] Khai báo hai job độc lập trong cùng workflow. Giữ nguyên toàn bộ test và cấu hình build hiện có.
- [x] Không truyền secret thật, URL DB dùng chung hoặc biến `VITE_API_BASE_URL` của staging. Đã kiểm tra các file báo cáo dự kiến tải lên ở máy cục bộ.
- [ ] Xác nhận repo cho phép chạy Actions, kiểm tra log, cache và artifact trên Ubuntu. Xác định người xử lý khi build lỗi.
- [ ] Chốt cách đếm run, cách xử lý retry, thời gian lưu bằng chứng và quy tắc chống merge khi kiểm tra thất bại. Chỉ bật kiểm tra bắt buộc sau khi tên job đã ổn định và chạy thử trên Linux.

| Job đầu tiên | Thư mục | Lệnh dự kiến | Dấu hiệu đạt |
|---|---|---|---|
| Backend | `backend/edushare` | `sh ./mvnw -B -ntp clean verify` | Exit 0, có test đã chạy, Surefire XML, JaCoCo XML/HTML và Boot JAR |
| Frontend | `frontend` | `npm ci` → `npm run build` → `npm test -- --reporter=junit --outputFile=vitest.xml` | Exit 0 cho cả ba lệnh, có `dist/index.html` và kết quả Vitest |

**Có thể làm sau workflow đầu tiên.** Chuẩn hóa các quy tắc lint, mở rộng coverage frontend, chạy MySQL thật, tạo Dockerfile, thiết lập GHCR và VPS, chuẩn bị secret staging, rollback và giám sát. Các việc này có thể tiến hành song song với CI cơ bản. Phải giải quyết các điều kiện chặn ở mục 5 trước khi cấp quyền triển khai tự động.

## 10. Triển khai CI cơ bản

**Mốc Giai đoạn 1.** Theo chủ dự án, build/test trên GitHub đã thành công và nhánh CI đã được merge vào `dev`. Nội dung 10.1–10.3 ghi nhận lần triển khai trước, không dùng lệnh push nhánh cũ cho Giai đoạn 2. Chưa có URL run để đối chiếu các chi tiết vận hành. Không tính kết quả cục bộ vào tỷ lệ CI.

### 10.1. Cách hoạt động

- **EduShare CI** nhận push lên `dev`, `main`, `chore/setup-ci-cd`, pull request hướng tới `dev` hoặc `main` và `workflow_dispatch`. Không lọc đường dẫn để cả hai module được kiểm tra. Hai job không phụ thuộc nhau, chạy song song khi có đủ runner Ubuntu 24.04.
- [Concurrency](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) nhóm theo workflow, loại sự kiện và ref. Run mới hủy run cũ còn chạy trong cùng nhóm. Khi nhánh có trigger push cũng đang mở PR, có thể có hai run với mục đích khác nhau. Push kiểm tra commit trên nhánh, PR kiểm tra kết quả tích hợp với nhánh đích. Chạy thủ công không hủy lượt tự động.
- Chỉ cấp `contents: read` và tắt lưu credential Git sau checkout. Không dùng `pull_request_target`, Environment staging, secret ứng dụng hay MySQL service. Dùng cấu hình H2 của test. Không có lệnh bỏ qua lỗi.
- Đã đối chiếu các bản phát hành chính thức và ghim bằng SHA đầy đủ của [checkout v7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1), [setup-java v6.3.0](https://github.com/actions/setup-java/releases/tag/v6.3.0), [setup-node v7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0) và [upload-artifact v7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2). Các action dùng runtime Node 24 của runner. Phiên bản Node cho lệnh build/test được thiết lập riêng ở job frontend.

#### Backend CI · 15 phút · `backend/edushare`

| Bước | Công việc |
|---|---|
| 1. Checkout | Lấy mã ở ref của sự kiện trên runner riêng |
| 2. Set up Java 21 and Maven cache | Cài Temurin 21. [Cache Maven](https://github.com/actions/setup-java#caching-packages-dependencies) tính khóa từ POM và `.mvn/wrapper/maven-wrapper.properties` dưới `backend/edushare` |
| 3. Build, test and verify | Chạy `sh ./mvnw -B -ntp clean verify`, gồm compile, Surefire, đóng gói JAR và JaCoCo. Bộ lọc console chỉ in các mốc Maven, số liệu test và trạng thái tổng. [Bash với pipefail](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idstepsshell) giữ mã lỗi của Maven khi lọc log |
| 4. Prepare Surefire reports | Script đọc `target/surefire-reports/TEST-*.xml`, ghi bản lọc ở `target/ci-reports/`. Job Summary thống kê test và các bộ đếm tổng của JaCoCo cho dòng, nhánh, chỉ thị, phương thức và lớp |
| 5. Upload Surefire and JaCoCo reports | Artifact `backend-reports-<lần chạy lại>` chứa XML Surefire đã lọc và báo cáo JaCoCo XML, CSV, HTML nếu có. Loại trang `*.java.html` vì có thể chứa mã nguồn và giá trị ghi trực tiếp. Liên kết tới trang mã nguồn trong HTML sẽ không mở được |

#### Frontend CI · 10 phút · `frontend`

| Bước | Công việc |
|---|---|
| 1. Checkout | Lấy mã trên runner độc lập với backend |
| 2. Set up Node.js 22.21.1 and npm cache | Cài Node đúng phiên bản, [cache npm](https://github.com/actions/setup-node#caching-global-packages-data) theo `frontend/package-lock.json`. Không cache `node_modules` |
| 3. Verify Node.js and npm versions | Kiểm tra Node 22.21.1 và npm 10.9.4 [đi kèm bản Node này](https://nodejs.org/en/download/archive/v22.21.1). Nếu lệch thì dừng trước khi cài dependency |
| 4. Install dependencies | `npm ci` cài bộ dependency từ lockfile |
| 5. Build frontend | `npm run build` tạo bản Vite trong `dist/` |
| 6. Run Vitest with JUnit output | `npm test -- --reporter=junit --outputFile=vitest.xml` truyền cờ [reporter JUnit](https://vitest.dev/guide/reporters#junit-reporter) tới `vitest run`, không thay đổi scripts hay lọc test |
| 7. Prepare Vitest report | Đọc JUnit XML, ghi bản lọc và Job Summary gồm tổng số, đạt, lỗi và bỏ qua |
| 8. Upload Vitest report | Lưu `frontend/ci-reports/vitest.xml` trong artifact `frontend-reports-<lần chạy lại>` |

**Báo cáo khi lỗi.** Hai job dùng chung `.github/scripts/ci_reports.py`, chỉ cần thư viện chuẩn Python 3 trên Ubuntu. XML xuất ra giữ tên suite, lớp, test, thời gian và trạng thái. Bỏ thuộc tính hệ thống, hostname, stdout, stderr, nội dung assertion và stack trace. Job Summary chỉ hiển thị số liệu và thông báo cố định. Giữ tên test nên tránh đưa dữ liệu nhạy cảm vào tên hoặc tham số hiển thị nếu bổ sung test.

Các bước tạo và tải báo cáo dùng [điều kiện `!cancelled()`](https://docs.github.com/en/actions/reference/workflows-and-actions/expressions#status-check-functions) khi bước verify hoặc Vitest đã chạy. Test lỗi vẫn làm job thất bại. XML thiếu, hỏng hoặc không có test nào thực thi cũng làm bước tổng hợp lỗi. Nếu Maven dừng tại test, JaCoCo có thể chưa đến pha `verify` để xuất báo cáo. Script vẫn xử lý XML Surefire đã có. Nếu lỗi trước khi tạo báo cáo, runner bị hủy hoặc hết giờ thì có thể không có artifact. Khi thiếu chi tiết do lọc log, tái hiện bằng lệnh tương ứng trên máy phát triển với dữ liệu thử.

Thời gian lưu yêu cầu là 14 ngày. Hậu tố dùng `github.run_attempt`, bắt đầu từ 1. Cần lưu bằng chứng dài hạn riêng trước khi artifact hết hạn. Timeout 15 và 10 phút giới hạn từng job, chưa chứng minh thời gian commit → staging.

### 10.2. Kiểm tra cục bộ ngày 16/12/2026

Chạy trên bản xuất Git tạm của mã ứng dụng, không có `.env` cá nhân. Dùng Windows, Git Bash cho Wrapper, OpenJDK 21.0.8, Node 22.21.1 và npm 10.9.4, không đặt cờ offline. Báo cáo của lần khảo sát trước giữ nguyên ở mục 1.1.

| Kiểm tra | Kết quả quan sát |
|---|---|
| `actionlint` 1.7.12 | Không báo lỗi workflow. Công cụ chỉ chạy từ thư mục tạm |
| Backend | `sh ./mvnw -B -ntp clean verify` thành công trong 2 phút 26 giây. 58 XML, 235/235 test đạt. JaCoCo dòng 69,74%, nhánh 47,87%, chỉ thị 69,01%, phương thức 67,14%, lớp 90,60% |
| Frontend | `npm ci`, build và Vitest JUnit đều trả về 0. 180/180 test đạt, có XML |
| Script báo cáo | Đã đọc báo cáo thật và xuất đúng số liệu vào file mô phỏng `GITHUB_STEP_SUMMARY`. Đã kiểm tra các XML lọc và đối chiếu sáu giá trị cấu hình nhạy cảm hoặc giá trị thử với tập file dự kiến tải lên, không thấy trùng. Chưa xác minh gói ZIP thực tế trên GitHub |
| Mô phỏng lỗi ngoài repo | JUnit có failure/error/skipped, XML hỏng hoặc thiếu, không test và thiếu JaCoCo đều trả mã lỗi như dự kiến. Giữ được các suite hợp lệ, loại payload giả lập. Thử lệnh lỗi qua bộ lọc Bash giữ nguyên mã thoát 42. Không sửa test ứng dụng |

**Vấn đề còn tồn tại.** `npm ci` báo một cảnh báo mức cao. Kiểm tra riêng bằng `npm audit` xác nhận `ws@8.22.0` là phụ thuộc phát triển gián tiếp của `jsdom`, thuộc [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). Lập thay đổi riêng để nâng lên bản đã vá tương thích và chạy lại test. Không chạy `npm audit fix`, không thay lockfile hay thêm bước quét vào CI Giai đoạn 1. Cảnh báo kích thước bundle vẫn còn. Chưa kiểm chứng Ubuntu, cache GitHub, artifact tải xuống hoặc cơ chế hủy run trên GitHub.

### 10.3. Hướng dẫn cũ dành cho nhánh Giai đoạn 1

Các lệnh dưới đây dành cho người quản lý repo, chưa được thực hiện tự động. Kiểm tra đang ở `chore/setup-ci-cd`. File kế hoạch đang ngoài Git nên cần thêm rõ ràng cùng hai file CI. Không đưa `output/`, file môi trường hoặc báo cáo cục bộ vào commit.

```bash
git status --short --branch
git add -- .github/workflows/ci.yml .github/scripts/ci_reports.py CI_CD_IMPLEMENTATION_PLAN.md
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "ci: run backend and frontend checks for EduShare"
git push -u origin chore/setup-ci-cd
```

1. Mở **GitHub → Actions → EduShare CI**. Chọn run theo đúng SHA vừa push, xác nhận hai job có thể chạy song song, xem phiên bản công cụ, từng bước và kết luận.
2. Mở **Summary** để so khớp số liệu test và JaCoCo với XML. Tải hai artifact, giải nén và kiểm tra không kèm log thô, file cấu hình, nguồn Java hay credential. Lưu URL run, SHA, thời gian và kết luận.
3. Khi sẵn sàng, mở PR vào `dev` và kiểm tra **Checks**. Kiểm tra lần chạy kế tiếp có sử dụng lại cache khi khóa và phạm vi nhánh phù hợp. Với hai lần cập nhật liên tiếp cùng PR, run cũ còn chạy cần được hủy.
4. Theo [hướng dẫn workflow_dispatch](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch), nút **Run workflow** trên giao diện cần workflow có trên nhánh mặc định. Trong lúc workflow chỉ ở nhánh thiết lập, dùng push để kiểm tra lần đầu.
5. Để xác minh nhánh lỗi trên GitHub, có thể dùng PR thử riêng, không merge, thêm tạm một bước `exit 1` sau khi tạo báo cáo và trước upload. Xác nhận job thất bại và artifact vẫn có. Bài thử này chỉ kiểm chứng đường xử lý lỗi của workflow. Không thay test hoặc vô hiệu hóa kiểm tra. Nếu gặp lỗi test thật, kiểm tra riêng báo cáo của lần đó.

### 10.4. Bằng chứng Giai đoạn 1

- [x] Chủ dự án xác nhận Backend CI và Frontend CI chạy thành công trên GitHub, đã merge vào `dev`. Các mục dưới đây cần minh chứng chi tiết riêng.

- [ ] GitHub chạy đúng workflow trên push và PR hợp lệ, hai job trên Ubuntu thành công cho cùng thay đổi. Kiểm tra chạy thủ công khi workflow có trên nhánh mặc định.
- [ ] Phiên bản công cụ, khóa cache theo module và thời gian chạy được xác nhận từ log. Hủy được run cũ cùng nhóm mà không hủy lượt kiểm tra PR độc lập.
- [ ] Cả hai bộ test đều thực thi đầy đủ. Summary khớp XML, hai artifact tải được, có JaCoCo cho bản build đạt, không lộ thông tin nhạy cảm. 235 và 180 là số tham chiếu của commit gốc, không phải ngưỡng cố định.
- [ ] Một lần lỗi có kiểm soát hoặc lỗi thực được ghi nhận đúng, job thất bại và vẫn tải lên các báo cáo hợp lệ đã có. Không dùng kết quả mô phỏng cục bộ thay cho minh chứng này.
- [ ] Ghi URL, SHA, ngày giờ, kết quả và thời lượng từng run vào sổ theo dõi. Chỉ đánh dấu hoàn thành sau khi đối chiếu bằng chứng trên GitHub.

## 11. Giai đoạn 2 · Kiểm soát chất lượng và quét bảo mật

Nhánh `chore/ci-quality-security` từ `e80e815`. Push nhánh này, `chore/setup-ci-cd`, `dev`, `main`, PR đến `dev` hoặc `main` và chạy thủ công. Ba job độc lập trên Ubuntu 24.04, quyền `contents: read`, cache Maven theo module và Wrapper, npm theo lockfile, DB Trivy theo ngày. Mục 1–9 là khảo sát và đề xuất tại thời điểm ban đầu. Khi thiết lập local ưu tiên hướng dẫn mới ở mục 12.

| Hạng mục | 16/12/2026 | Kiểm chứng local ngày 17/12/2026 |
|---|---|---|
| Backend CI | 235/235, 19 lỗi Checkstyle | 246/246 đạt, 0 bỏ qua, verify 4 phút 28 giây. 0 lỗi, 0 cảnh báo trên 430 file. JaCoCo dòng / nhánh 70,23% / 48,06% |
| Frontend CI | 180/180, 23 lỗi, 13 cảnh báo | 181/181 đạt, 0 bỏ qua. Build đạt. ESLint 0 lỗi, 0 cảnh báo |
| Dependency | Maven 4 CRITICAL, 11 HIGH, 4 MEDIUM | Spring Boot 4.1.3, Jackson theo BOM, Tomcat 11.0.30, Guava BOM 33.7.2-jre, Vite 8.3.7 cho CRITICAL mới. Trivy enforce mã 0, không còn phát hiện dependency trên DB đã đo |
| Secret | 2 vị trí cần thay, 3 fixture | Đã bỏ mật khẩu mẫu và fallback DB. Không còn nghi vấn ngoài 2 fixture ràng buộc theo hash, **phải xoay credential cũ** |
| Phạm vi | Chỉ quét POM và lockfile | POM lệch Kotlin. Đối chiếu cây Maven với CycloneDX và Trivy đủ 223/223 kể cả test, npm 279/279. Khử trùng theo mã, gói và phiên bản |
| Gate | Đã chặn lint và kết quả bảo mật | actionlint 1.7.12 và 4 test chính sách đạt. Đã kiểm tra đường lỗi test, vượt ngưỡng và lỗi công cụ. Kết quả GitHub bổ sung tại mục 11.1 |

**Phát triển local.** Đặt `DB_PASSWORD` riêng trong môi trường trước khi chạy Spring. Khởi tạo mẫu chỉ khi có profile dev và `DEV_ADMIN_ENABLED=true` cùng `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD`. Các profile staging, prod, production loại trừ initializer kể cả khi đi kèm dev. Tắt cờ sau khởi tạo. Cấu hình cũ trong mục 4–5 chỉ mô tả mốc khảo sát. Chi tiết biến, kiểm tra lịch sử và việc thay credential ở [mục 2 báo cáo](CODE_QUALITY_SECURITY_REPORT.md#2-credential-và-khởi-động-local).

**Bằng chứng và việc còn lại**

- [x] Bỏ 19 import, xử lý 23 lỗi ESLint và 13 cảnh báo Hooks, thêm hồi quy chọn nhóm quyền và WebSocket. Không hạ quy tắc hay thêm ngoại lệ CVE.
- [x] Tách SBOM khỏi JAR ứng dụng. Đối chiếu hai nguồn quét, kiểm tra redaction và báo cáo cục bộ. Xem [báo cáo chi tiết và danh sách file](CODE_QUALITY_SECURITY_REPORT.md) để tái chạy.
- [ ] Rà soát tài khoản, phiên, lịch sử Git và thay mọi credential từng dùng. Kiểm tra dev server nếu từng mở Vite cũ ra mạng.
- [x] Đã đối chiếu trạng thái và thời lượng ba job GitHub cùng head SHA. Xem bảng bên dưới.
- [ ] Kiểm tra riêng nội dung Summary và artifact trên GitHub, cache và bằng chứng chặn trên Ubuntu.
- [ ] Xác minh thêm handshake WebSocket, dịch vụ ngoài trong môi trường thử được phép. Theo dõi cảnh báo dung lượng chunk Vite. Chưa triển khai Docker, CD, AWS hay migration.

### 11.1. Kết quả GitHub trước Giai đoạn 3

Head `a9ddf0536604b104d18562b296dee315c29bad53`. Chủ dự án xác nhận hoàn thành Giai đoạn 2. Các số đo dưới đây là thời lượng từng job chạy song song, không phải thời gian triển khai.

| Lượt chạy | Backend CI | Frontend CI | Security Scan |
|---|---|---|---|
| [Push](https://github.com/huy2222/EduShare/actions/runs/50004519731) | Đạt 69 s | Đạt 48 s | Đạt 53 s |
| [PR #41](https://github.com/huy2222/EduShare/actions/runs/50004525820) | Đạt 75 s | Đạt 58 s | Đạt 64 s |

## 12. Giai đoạn 3 · Chuẩn hóa cấu hình và môi trường triển khai

**Kết quả kiểm thử trên máy.** Xem [báo cáo, cách chạy và danh sách biến](DEPLOYMENT_PREPARATION_REPORT.md). Những thay đổi này chưa có kết quả GitHub. Chưa triển khai lên máy chủ.

| Phạm vi | Kết quả trên bản làm việc |
|---|---|
| Profile và bảo mật | Dev tường minh, H2 test riêng, staging và production dùng chung validate, SQL init never, cookie Secure và origin HTTPS cụ thể. Không tạo admin mẫu ở hai profile triển khai |
| Actuator | GET `/edushare/actuator/health/liveness` và `/edushare/actuator/health/readiness` chỉ trả trạng thái. Khi giả lập DB lỗi, readiness 503 và liveness 200 |
| Backend | 259/259 đạt, 0 bỏ qua, verify 254 s. JaCoCo dòng 70,32%, nhánh 48,42%. Checkstyle 433 file sạch |
| Frontend | npm ci và build đạt. 181/181 đạt, 0 bỏ qua, ESLint 154 file sạch. Còn cảnh báo chunk Vite |
| Gate | actionlint và 8 test Python đạt. Trivy enforce đạt, 0 CVE, 2 fixture đã rà soát, 0 nghi vấn mới. CycloneDX và Trivy đối chiếu Maven 233/233, npm 279/279 |
| MySQL 8.0.40 biệt lập | Connector/J 26.10.0 trong JAR hiện tại. DDL từ 47 entity tạo 50 bảng, đối chiếu 55/55 index khai báo. JAR hai profile qua validate trên cùng schema. V28 qua dữ liệu giả hợp lệ, chặn xung đột, restore fixture khớp |
| Migration | Flyway 12.4.0 và B28 trong location đã duyệt. Hai đường database mới và restore giả, kiểm tra V29 và chạy lặp đạt trên MySQL 8.4.11. Lịch sử SQL Aiven chưa rõ |

**Các mốc còn thiếu trước khi chuyển sang đóng gói**

- [x] Đã nhận schema-only MySQL 8.4.11. Đối chiếu 50 bảng, 459 cột, dấu vết hai V22 và cấu trúc sau V28. Dựng lại trên MySQL 8.0.40 tạm và Backend staging qua Hibernate validate. Xem mục 11 của [báo cáo](DEPLOYMENT_PREPARATION_REPORT.md).
- [x] Phân tích đủ 44 số đếm audit Aiven. Chốt cấu trúc B28 dựa trên hiện trạng, giữ hai URL hồ sơ và trạng thái FK actor. Lịch sử chạy SQL chưa xác minh được.
- [x] Thử Flyway migrate, baseline thủ công, validate và migrate lần hai với 0 migration mới trên MySQL 8.4.11 biệt lập. Xác minh dữ liệu giả giữ nguyên.
- [x] Thêm Migration Test song song trên GitHub Actions với MySQL 8.4.11 và Surefire đã lọc.
- [ ] Xác minh tích hợp dịch vụ ngoài với cấu hình thử được phép. Giai đoạn 4 mới thực hiện đóng gói và proxy. Đo từ commit tới readiness staging khi có CD. Chưa có số liệu đáp ứng mốc 15 phút hay số lượt triển khai từ các kiểm tra trên.

### 12.1. Xác minh dữ liệu Aiven và chuyển AWS

- [x] Đã nhận audit Aiven. Đối chiếu được hai V22 và V28 ở mức cấu trúc, 14 attachment có snapshot cùng 61 kết quả AI chi tiết không có lỗi liên kết hoặc trùng cặp. 8 actor có user và 55 NULL. Giữ nguyên github_url và linkedin_url, chưa thêm FK actor. Những phần lịch sử không xác minh được ghi trong mục 13 của [báo cáo](DEPLOYMENT_PREPARATION_REPORT.md).
- [x] B28, Flyway 12.4.0 và Migration Test đã triển khai. Local 2/2 đạt trên MySQL 8.4.11, gồm B28 mới, restore giả với baseline thủ công, Hibernate validate, V29 thử và chạy lặp.
- [x] Hồi quy Backend 267/267, Frontend 181/181, lint sạch, Trivy enforce đạt, Maven 237/237, npm 279/279. Actionlint và 8 test script đạt.
- [ ] Chủ dự án giữ bản backup đầy đủ, thử restore sang MySQL 8.4 tại AWS, đối chiếu DDL và dữ liệu trước khi ghi mốc. Xác minh kết quả GitHub và artifact trên cùng SHA. Chưa chạy hoặc thay đổi database Aiven/AWS thật.

## 13. Giai đoạn 4 · Docker hóa ứng dụng

Trên nhánh `chore/dockerize-application`, nền `e14835d`. [Báo cáo Docker](DOCKERIZATION_REPORT.md) có danh sách file, cách chạy, biến môi trường, kết quả đo và điều kiện nghiệm thu.

- [x] Build multi-stage Java 21 và Node 22.21.1, hai runtime non-root. Nginx phục vụ SPA, proxy API và WebSocket. Local chạy HTTP. Bản triển khai cần lớp TLS phía trước, chỉ bind loopback và dùng MySQL ngoài.
- [x] Compose local có 5 dịch vụ healthy. Đã thử liveness, readiness, TLS giả lập, Secure Cookie, CORS, CSRF, WS/WSS handshake, ClamAV và chuyển DOCX sang PDF. MySQL 8.4.11 tạo B28, giữ dữ liệu giả khi thay container, restore giả trên MySQL độc lập. Không tự baseline DB có sẵn.
- [x] Backend 267/267, MySqlMigrationIT 2/2, Frontend 181/181, lint, actionlint và 8 test script đạt. Trivy source enforce đạt. Image backend từ 19 HIGH và frontend từ 9 HIGH về 0 HIGH/CRITICAL sau vá Alpine.
- [x] Giữ 4 job bắt buộc. Thêm Docker Build → Image Scan → Publish to GHCR. Đã thử tar, quét, checksum và load ở local.
- [ ] Xác minh PR chạy 6 job kiểm tra và bỏ qua Publish. Sau push tin cậy, kiểm tra quyền, artifact, tag và pull cả hai digest từ GHCR. Chưa có kết quả GitHub của Giai đoạn 4.
- [ ] Theo dõi và xử lý phát hiện phụ trợ trước vận hành. Trivy ghi nhận HIGH/CRITICAL lần lượt là MySQL local 133/2, ClamAV 3/0, Gotenberg LibreOffice 96/1. Chưa xác minh tích hợp ngoài và tải thật. Chưa triển khai CD.

## 14. Giai đoạn 5.1 · Chuẩn bị EC2 2 vCPU, 4 GB, đĩa 30 GB

- [x] Xác minh [7 job dev cùng SHA](https://github.com/huy2222/EduShare/actions/runs/50252816436) và hai digest GHCR. Cấu hình EC2 chạy image đã đóng gói, MySQL trong mạng nội bộ, volume external do người vận hành tạo và tài khoản DML tách riêng.
- [x] [Bộ file và quy trình Ubuntu](docs/EC2_SETUP.md) gồm restore, so DDL và dữ liệu, baseline 28 thủ công bằng Flyway CLI, validation và hướng dẫn mở dịch vụ. Đã thử độc lập với dữ liệu giả, cả 5 healthy trên hai CPU. Đã kiểm tra bảo toàn 50 số đếm qua thay container.
- [x] So sánh các bản phụ trợ với cùng DB Trivy và ghim digest. MySQL giảm 95 HIGH, Flyway CLI giảm 29 HIGH. Xem [toàn bộ phát hiện còn lại](docs/ec2-image-findings.csv).
- [ ] Xử lý HIGH/CRITICAL còn mở. Kiểm tra RAM, tải, OOM và dung lượng thực trước vận hành. ClamAV chạm trần 1.536 MiB trong lab.
- [ ] Chủ dự án xác minh backup, dữ liệu nguồn, R2, TLS và khôi phục trên EC2 khi đủ điều kiện. Chưa ghi nhận triển khai tự động hay thời gian commit đến staging.

## 15. Giai đoạn 5.2 và 5.3 · HTTPS và CD staging

- [x] Chủ dự án xác nhận EC2 đã phục hồi dữ liệu Aiven, baseline Flyway 28 và phục vụ HTTPS qua Nginx trên Ubuntu và Cloudflare Full (strict). Đây là mốc triển khai thủ công. Chưa kiểm tra lại hạ tầng thật trong phiên này.
- [x] Trên nhánh `chore/setup-cd`, nối 7 job hiện có với Deploy to Staging cho push `dev`. Sử dụng digest từ Publish, SSH ghim host key, khóa, thư mục theo SHA, Flyway CLI, backup khi cần và rollback ứng dụng có điều kiện. Xem [báo cáo và hướng dẫn 5.3](docs/STAGING_CD.md).
- [x] Local đạt Bash syntax, ShellCheck, actionlint, Compose config, 13 kiểm thử CD, 11 kiểm thử script CI và thử Flyway bằng H2 trong RAM. Lệnh dump bằng user schema hoàn tất trên MySQL 8.4.13 dùng dữ liệu giả trong RAM.
- [ ] Rà soát các file mới, bảo vệ nhánh và Environment, đối chiếu release thủ công với các container thực tế trước khi merge. Kiểm chứng Run ID, digest, SSH, trạng thái 5 service, các endpoint, thời gian ổn định, lịch sử EC2 và artifact trên GitHub.
- [ ] Đo tỷ lệ build đạt ≥90%, ít nhất 10 lần CD thành công khác SHA theo tiến độ, commit đến ready ≤900 giây. Chưa có kết quả CD thật từ thay đổi này. Theo dõi riêng rủi ro SSH công khai, CVE phụ trợ, OAuth và tài nguyên 4 GB.
