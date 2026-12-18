# EduShare — Kiểm soát chất lượng và bảo mật

**17/12/2026 · Giai đoạn 2 · `chore/ci-quality-security` · nền `e80e815`**

**Các kiểm tra cục bộ đã đạt. Chưa nghiệm thu trên GitHub Actions.** Tổng cộng 427 test ứng dụng đạt. Cần thay credential đã từng commit và kiểm chứng ba job, Summary và artifact trên Ubuntu. Số test không đo tỷ lệ build thành công của TC2.6.

## 1. Kết quả trước và sau

Cột đầu dùng báo cáo ngày 16/12, sau bản vá `ws` 8.23.2. Cột sau đo ngày 17/12 trên bản sao sạch từ các file Git và thay đổi trong workspace, không mang theo `.env`, `node_modules` hay cache build của người dùng. Windows x64, Java 21.0.8, Git Bash, Maven Wrapper 3.9.16, Node.js 22.21.1 và npm 10.9.4. Không dùng offline hoặc kết nối staging.

| Phép kiểm | 16/12 | 17/12 |
|---|---|---|
| Backend, `clean verify` | 235/235 | 246/246 đạt, 0 bỏ qua, verify 4 phút 28 giây |
| JaCoCo dòng / nhánh | 69,74% / 47,85% | 70,23% / 48,06% |
| JaCoCo chỉ thị / phương thức / lớp | 69,00% / 67,14% / 90,60% | 69,31% / 67,72% / 91,17% |
| Checkstyle | 19 lỗi trên 429 file | 0 lỗi, 0 cảnh báo trên 430 file |
| Frontend, cài sạch / build | Đạt | `npm ci` cài 222 gói, Vite 8.3.7 build đạt |
| Vitest | 180/180 | 181/181 đạt, 0 bỏ qua |
| ESLint | 23 lỗi, 13 cảnh báo | 0 lỗi, 0 cảnh báo trên 154 file |
| Trivy Maven, CRITICAL / HIGH / MEDIUM / LOW / UNKNOWN | 4 / 11 / 4 / 0 / 0 | 0 / 0 / 0 / 0 / 0 |
| Trivy npm, cùng thứ tự | 0 / 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 / 0 sau bản vá Vite |
| Mật khẩu ghi sẵn cần xử lý / fixture được duyệt | 2 / 3 | 0 / 2 |
| Cặp Maven đúng tên và phiên bản | POM 187/188 compile/runtime không optional | POM 186/187, SBOM 223/223 toàn cây |
| Cặp npm trong lockfile | 272/272 | 279/279 |
| Trivy enforce | Mã 1 | Mã 0, `below-threshold` |
| Cú pháp GitHub Actions | Đạt | actionlint 1.7.12 mã 0 |

**Các lần chạy lại.** Lần đầu sửa Hooks có tên biến trùng ở AdminPostReviewPage làm build lỗi, đã tách tên trạng thái polling và hiển thị. Sau khi sửa, chạy Vitest đồng thời Maven có 12 timeout và 2 lỗi truy vấn giao diện. Khi chạy riêng với `--maxWorkers=2`, cùng 181 test và ngưỡng 5 giây đều đạt. Không đổi timeout, assertion hoặc cấu hình test CI. Vite còn cảnh báo chunk trên 500 kB. Một lượt Maven thử tùy chọn cục bộ `-XX:TieredStopAtLevel=1` gặp `Out of space in CodeCache for adapters` khiến 2 test Quiz trả HTTP 500. Bộ lọc báo đúng 244/246 và mã 1. Đã bỏ tùy chọn, chạy lại toàn bộ với JVM mặc định.

## 2. Credential và khởi động local

- Xóa mật khẩu dự phòng và khối cấu hình cũ trong `application.yaml`. Khi chạy ứng dụng, truyền **DB_PASSWORD** từ môi trường của tiến trình. Kiểm tra `DB_URL`, `DB_USERNAME` (mặc định MySQL local cổng 3307, schema `edushare`). Giữ `JPA_DDL_AUTO=validate` với schema đã chuẩn bị. Không dùng DB staging cho test.
- Khai báo biến trong cấu hình Run riêng của IDE hoặc nạp từ kho bí mật vào tiến trình trước khi chạy `sh ./mvnw spring-boot:run` ở `backend/edushare`. Spring không tự nạp file `.env` trong cấu hình này. Các placeholder khác cần giá trị gồm `JWT_SECRET_KEY`, `GOOGLE_LINK_TOKEN_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`. Nên dùng khóa riêng cho `OTP_HMAC_SECRET`. Xem mục 4 của kế hoạch về SMTP và dịch vụ tùy chọn. Không đưa khóa vào Vite, tham số dòng lệnh, tài nguyên đóng gói hay file mẫu.
- Chạy dev với `SPRING_PROFILES_ACTIVE=dev`. Tạo quản trị mẫu mặc định tắt. Chỉ khi thật sự cần, cấp `DEV_ADMIN_EMAIL`, `DEV_ADMIN_PASSWORD` và đặt `DEV_ADMIN_ENABLED=true`. Bật mà thiếu email hoặc mật khẩu làm khởi động thất bại. Tắt cờ và gỡ credential tạo mẫu sau khi dùng. Không ghi đè tài khoản cũ. Cơ chế `APP_ADMIN_EMAIL` cấp quyền cho tài khoản có sẵn hoạt động độc lập, cần rà soát riêng.
- `@Profile` yêu cầu dev và loại staging, prod, production kể cả khi trộn với dev. Không bật dev hay cờ trên các môi trường đó. Test kiểm tra profile, khởi tạo một lần và mã hóa. Dùng dữ liệu sinh lúc chạy cho mật khẩu test quản trị, bỏ ngoại lệ cũ.
- Đã kiểm tra `git check-ignore` với đường dẫn thật của module Maven, cấu hình local, target, dotenv Backend và Frontend. Giữ file mẫu. Gitignore không bảo vệ file đã được theo dõi hoặc tài nguyên được Maven đóng gói.
- **Phải thay credential đã lộ**. Tìm theo mẫu trong lịch sử Git cục bộ thấy initializer ở `1e361ee`, cấu hình DB ở `6470745`, `1e361ee`, `1a4fb8f`. Cả hai còn trong mã nền. Thay mật khẩu DB và quản trị tại mọi nơi từng dùng hoặc tái sử dụng, kiểm tra tài khoản, quyền và phiên cũ, rà soát nhánh, tag, fork, log và artifact. Không tự viết lại lịch sử, không xác nhận đã xoay khóa. Đây là truy vấn có mục tiêu, chưa phải quét mọi commit.

## 3. Dependency và căn cứ bản vá

Trivy 0.77.0, DB ngày 17/12 lúc 01:08 UTC. DB cũ ngày 16/12 lúc 01:11 UTC. Không suy ra mọi chênh lệch đều do sửa code. 19 phát hiện Maven ban đầu ứng với 12 CVE phân biệt. Mức dưới đây theo Trivy, khả năng khai thác thực tế còn phụ thuộc cấu hình.

| Nguồn trong cây Maven hoặc npm | CVE và bản vá đối chiếu | Quyết định |
|---|---|---|
| starter-web → starter-tomcat → starter-tomcat-runtime → tomcat-embed-core 11.0.24 | [Apache Tomcat](https://tomcat.apache.org/security-11.html) ghi nhận CVE-2026-65182, CVE-2026-65637, CVE-2026-65905, CVE-2026-68525 ở 11.0.25. Bản sửa strict SNI còn được hoàn thiện trong 11.0.30 cho CVE-2026-94232 | Nâng parent Spring Boot 4.1.1 → 4.1.3. [BOM 4.1.3](https://repo.maven.apache.org/maven2/org/springframework/boot/spring-boot-dependencies/4.1.3/spring-boot-dependencies-4.1.3.pom) quản lý Tomcat 11.0.27 nên dùng thuộc tính `tomcat.version` 11.0.30 đồng bộ cả họ. Xem lại override khi BOM bắt kịp |
| google-genai 2.7.0 → com.fasterxml.jackson.core:jackson-databind → jackson-core 2.21.5. starter-web → starter-jackson → spring-boot-jackson → tools.jackson.core:jackson-databind → jackson-core 3.1.5 | CVE-2026-68497, CVE-2026-19032, CVE-2026-83557 tại [2.21.6](https://github.com/FasterXML/jackson/wiki/Jackson-Release-2.21.6) và [3.1.6](https://github.com/FasterXML/jackson/wiki/Jackson-Release-3.1.6). CVE-2026-89407, CVE-2026-89425, CVE-2026-91776, CVE-2026-91777 tại [2.21.7](https://github.com/FasterXML/jackson/wiki/Jackson-Release-2.21.7) và [3.1.7](https://github.com/FasterXML/jackson/wiki/Jackson-Release-3.1.7) | Để Spring Boot quản lý 2.21.8 và 3.1.8 song song. Giữ nguyên hai major do SDK và Spring sử dụng |
| google-api-client 2.9.1 → guava 33.1.0-jre, cũng được Google HTTP, OAuth và GenAI kéo vào | [Google Guava 33.7.2](https://github.com/google/guava/releases/tag/v33.7.2) vá CVE-2026-102554 | Import Guava BOM 33.7.2-jre. Trivy gợi ý nhánh Android, ứng dụng dùng JRE. Cây giảm một dependency bắc cầu `checker-qual` |
| vite 8.3.5 trực tiếp, devDependency | [CVE-2026-140097](https://github.com/vitejs/vite/security/advisories/GHSA-p4f5-76q4-ffq7) ảnh hưởng dev server mở ra mạng, bản vá 8.3.7 | DB mới báo CRITICAL. Ghim Vite 8.3.7, lockfile có Rolldown 1.2.19, binding tương ứng, PostCSS và dependency cần thiết. Không chạy nâng cấp hàng loạt. Nếu từng mở dev server ra mạng, rà soát truy cập và bí mật môi trường |

**Kiểm tra theo nhóm.** Sau Spring Boot và Tomcat, 243/243 test Backend đạt, Trivy filesystem còn Guava HIGH và Vite CRITICAL. Sau Guava, 243/243 test Backend và Checkstyle đạt, Trivy chỉ còn Vite CRITICAL. Sau Vite, quét filesystem không còn phát hiện thư viện. Hai lần đầu trả mã 1 đúng ngưỡng. Kết quả cuối có thêm quét SBOM. Bản vá `ws` 8.23.2 cho [CVE-2026-140009](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) của bước trước vẫn được giữ.

## 4. Sửa lint và kiểm thử hồi quy

**Backend.** Đã bỏ 17 `UnusedImports` và 2 `RedundantImport` trên 11 file, giữ nguyên logic tại các vị trí này. [Checkstyle](backend/edushare/config/checkstyle.xml) 14.5.0 qua plugin 3.6.0 vẫn kiểm tra cả main và test, loại build và mã sinh. Không đặt ngưỡng miễn lỗi, không format hàng loạt.

**Frontend.** [ESLint Flat Config](frontend/eslint.config.js) giữ `no-undef`, `no-unused-vars`, quy tắc JS khuyến nghị và hai quy tắc Hooks. Đã xử lý 19 lỗi biến, hàm, props và import không dùng. Giữ lệnh tải dữ liệu, giữ file đính kèm và loại trường UI `collapsed` trên bản sao. Cờ đăng ký `verified` luôn false và không có nơi gọi setter nên đã bỏ phần rẽ nhánh chết. Mock Feed chỉ còn một khai báo mỗi hàm, các assertion được giữ.

- `AdminAccess` trả về trước khi cập nhật state. Nút nhóm nhận danh sách đang hiển thị. Khi chưa chọn đủ thì thêm quyền khả dụng trong nhóm, khi đã đủ thì bỏ các quyền đó. Giữ quyền ngoài bộ lọc và nhóm khác, không chọn quyền bị khóa. Test mới tái hiện lỗi trước sửa (1 thất bại, 7 đạt) và kiểm tra cả hai chiều sau sửa.
- `AiModerationPanel` dùng `/\P{ASCII}/u` nhận mọi ký tự ngoài ASCII như trước. Test kiểm tra nhãn tiếng Việt chưa ánh xạ, mã ASCII lạ và nhãn đã biết.

| Nơi có cảnh báo exhaustive-deps | Số | Cách xử lý |
|---|---:|---|
| AdminPostReviewPage | 5 | Cố định refresh theo id, dùng trạng thái đã tải và id tài liệu khi gọi AI, tách điều kiện preview, dùng trạng thái AI vô hướng cho polling và bỏ biểu thức tính trong mảng dependency. Giữ chu kỳ 5 giây và thu hồi URL nếu request về muộn |
| PostComments | 1 | Effect Event dùng callback hiện tại khi mở post. Không tải lại chỉ vì callback cập nhật số đếm đổi identity |
| PostComposerModal và QuizPlayPage | 2 | Chụp đúng Set URL và Map timer của lần chạy effect để dọn khi đóng hoặc đổi bài |
| ReportModal | 1 | Thêm danh sách lý do ổn định theo loại báo cáo |
| AdminDocumentsPage | 1 | Poll theo id và điều kiện tài liệu cần tạo preview, tránh khởi động lại khi thay toàn bộ object |
| AdminReportsPage | 1 | Chỉ lấy preview khi có id tài liệu đủ điều kiện, thu hồi URL khi đổi |
| FeedPage | 1 | Tạo mảng dự phòng bên trong useMemo |
| ProfilePages | 1 | Đưa loader chỉ dùng một lần vào effect theo id, giữ cleanup ngăn ghi kết quả cũ |

Đã bỏ chỉ thị tắt `exhaustive-deps` có sẵn trong `useLibraryData`. Effect Event đọc loader mới nhất, key và số lần thử lại quyết định khi nào tải. Không hạ cấp quy tắc.

**Phạm vi xác minh.** Kiểm tra xác thực và cookie, refresh token và persistence, upload tài liệu, validator JSON và provider kiểm duyệt qua các suite có sẵn. Thêm ba test handler WebSocket cho kết nối ẩn danh, chọn người nhận, ngắt kết nối và round-trip JSON có tiếng Việt và thời gian. Dùng session giả, chưa đo handshake mạng thực qua Tomcat. Chưa gọi nhà cung cấp AI thật, R2, SMTP hoặc staging. Smoke test end-to-end vẫn cần môi trường cách ly.

## 5. Độ bao phủ và Quality Gate

- Chạy [Maven dependency:tree](https://maven.apache.org/plugins/maven-dependency-plugin/tree-mojo.html) và [CycloneDX Maven Plugin 2.9.3](https://github.com/CycloneDX/cyclonedx-maven-plugin) với `includeTestScope=true`, JSON 1.6. Khai báo pluginManagement để tránh tự chạy `makeAggregateBom` trong generate-resources theo parent. Chỉ job Security Scan gọi makeBom. Đã kiểm tra JAR cuối. Không có SBOM trong META-INF/sbom. BOOT-INF/lib chứa Tomcat Core, EL và WebSocket 11.0.30, Core và Databind của cả hai nhánh Jackson đã vá, Guava 33.7.2-jre và Kotlin stdlib-common 1.9.10.
- Quét [filesystem](https://trivy.dev/docs/latest/target/filesystem/) cho secret và thư viện, gồm dependency npm phát triển. Bỏ target sinh tự động và quét riêng [CycloneDX JSON](https://trivy.dev/docs/latest/target/sbom/). POM khớp 186/187 cặp compile/runtime không optional. `org.jetbrains.kotlin:kotlin-stdlib-common` vẫn bị suy ra 2.3.21 so với 1.9.10 thực tế. **Không dùng POM làm bằng chứng duy nhất**.
- Cây có 18 trực tiếp, 205 bắc cầu, gồm 35 scope test và 1 optional. So tập (groupId:artifactId, version) giữa tree, components và gói Trivy đọc từ SBOM, trừ module gốc. Gán độ sâu từ tree. Không lấy tổng số thay cho so tập. npm khớp 14 trực tiếp và 265 bắc cầu, gồm gói đa nền tảng nên khác số gói cài trên Windows.
- Gom theo (mã lỗ hổng, tên gói, phiên bản), giữ danh sách nguồn và mức cao nhất. Đối chứng riêng dùng POM `e80e815` với lockfile đã vá và cùng DB 17/12. Cây cũ khớp SBOM 224/224. Cả 19 phát hiện Maven đều có hai nguồn và chỉ tính một lần, 15 vượt ngưỡng, mã 1. Không có ngoại lệ CVE. Phiên bản khác nhau tính riêng. Không bảo đảm bao phủ classifier, plugin build, annotation processor, JDK, dependency nạp động, mã nhúng, mã trong lịch sử Git hoặc lỗ hổng chưa có advisory. Chưa quét binary JAR bằng Trivy. Không triển khai quét image.
- [Cấu hình secret](.github/trivy-secret.yaml) giữ rule mặc định và hai mẫu riêng cho encoder Java và password fallback. Bỏ allow rule examples, tests, markdown vì `org/example` có thể bị bỏ qua. Hai kết quả HIGH về **fixture** gồm `AuthenticationServiceProviderTest.java:78` (đăng ký giả lập) và `EmailVerificationServiceTest.java:276` (đặt lại mật khẩu giả lập). Chỉ duyệt đúng rule, đường dẫn, dòng và SHA-256 toàn file chuẩn hóa LF. Nếu file đổi phải duyệt lại. Không lưu giá trị, dòng code, stderr hoặc JSON Trivy thô.
- Build, test và lint bắt buộc trả mã khác 0 làm job lỗi. Trivy mã 1 khi enforce gặp HIGH/CRITICAL hoặc nghi vấn secret ngoài fixture ở bất kỳ mức nào. Mã 2 khi lỗi công cụ, schema hay thiếu inventory. Mã 0 khi dưới ngưỡng và đủ dữ liệu. Không có `continue-on-error`. Nếu tạo SBOM bằng Maven lỗi, step này chặn job ngay trước khi chạy Trivy.
- Bốn test Python kiểm tra biên severity, khử trùng không hạ severity, che dữ liệu và chặn secret mức thấp, thiếu hoặc sai inventory. Quét riêng một chuỗi ngẫu nhiên không phải credential truyền vào encoder Java trong bản sao tạm. Trivy chặn với mã 1, chuỗi không xuất hiện trong JSON hoặc Summary. Đã chạy CLI khi không có Trivy trên PATH, mã 2 và JSON `scanner-error`. Đưa JUnit của lần Vitest thất bại qua bộ lọc vẫn trả mã 1, giữ 181 testcase cùng các cờ lỗi, không giữ nội dung lỗi hoặc stdout/stderr.
- Đã đọc lại 59 XML Surefire và 1 XML Vitest sau lọc (246 và 181 testcase), JSON lint và Security Scan. Có JaCoCo XML, CSV và index HTML. Mẫu exclude loại 284 trang Java có mã nguồn. Summary khớp tổng testcase và coverage. Chưa tải artifact thực tế từ GitHub. Không upload SBOM gốc, dependency-tree, XML thô, trang JaCoCo `*.java.html`, JSON ESLint thô hay log test. Các JSON đã lọc và `summary.md` trên máy đặt tại `output/quality/`, bỏ qua trong Git.

## 6. File thay đổi

Danh sách theo nhóm so với nền Git, gồm cấu hình Giai đoạn 2 đã có trong workspace từ lần trước. Đường dẫn Java tính từ `backend/edushare/src/{main,test}/java/org/example/edushare/`.

| Nhóm | File |
|---|---|
| CI và tài liệu | `.github/workflows/ci.yml`, `.github/scripts/security_scan.py`, `.github/scripts/test_security_scan.py`, `.github/scripts/lint_report.py`, `.github/trivy-secret.yaml`, `.gitignore`, `CODE_QUALITY_SECURITY_REPORT.md`, `CI_CD_IMPLEMENTATION_PLAN.md` |
| Backend | `backend/edushare/pom.xml`, `config/checkstyle.xml` và `src/main/resources/application.yaml`, `application-dev.yaml` trong module |
| Java chính | `config/DevelopmentAdminInitializer.java`, `config/SecurityConfig.java`, `feature/aimoderation/service/ModerationAdminService.java`, `feature/auth/dto/request/LoginRequest.java`, `feature/document/service/{DocumentModerationService,DocumentService}.java`, `feature/quiz/service/QuizAttemptService.java`, `feature/report/dto/response/AdminReportListItemResponse.java`, `feature/user/service/UserService.java` |
| Java test | `feature/WebSocketHandlerTest.java` mới, `feature/admin/{AdminInitializerProfileTest,AdminServiceTest}.java`, `feature/aimoderation/service/{ModerationJsonValidatorTest,ModerationProcessingServiceTest}.java`, `feature/auth/controller/AuthenticationCookieSecurityTest.java` |
| Frontend | `frontend/{package.json,package-lock.json,eslint.config.js}`, `frontend/src/hooks/useLibraryData.js` |
| frontend/src/components, đuôi .jsx | AccountLinkModal, AdminAccess, AdminAccess.test, AiModerationPanel, AiModerationPanel.test, BrandMark, Divider, FormField, PostComments, PostComposerModal, ReportModal |
| frontend/src/pages, đuôi .jsx | AdminDocumentsPage, AdminPostReviewPage, AdminReportsPage, FeedPage, FeedPage.test, HomePage, LoginPage, LoginPage.test, PasswordRecoveryPages, PasswordRecoveryPages.test, ProfilePages, QuizPlayPage, RegisterPage, UploadPage, UploadPage.test |

## 7. Tái kiểm tra và nghiệm thu

Trong checkout sạch, dùng Java 21, Node 22.21.1, npm 10.9.4, Python 3 và Trivy 0.77.0 trên PATH. Chạy từ gốc bằng Bash.

```bash
set -euo pipefail
(cd backend/edushare && sh ./mvnw -B -ntp clean verify && sh ./mvnw -B -ntp checkstyle:check)
(cd backend/edushare && sh ./mvnw -B -ntp dependency:tree -DoutputType=json -DoutputFile=target/dependency-tree.json org.cyclonedx:cyclonedx-maven-plugin:2.9.3:makeBom)
python3 -B .github/scripts/test_security_scan.py
python3 .github/scripts/security_scan.py --output output/quality/trivy.json --enforce
(cd frontend && npm ci && npm run build && npm test && npm run lint)
actionlint .github/workflows/ci.yml
```

1. Sau khi chủ dự án tự kiểm tra và push, vào **Actions → EduShare CI**, chọn đúng SHA của `chore/ci-quality-security`. Kiểm tra riêng PR đến dev/main. Push kiểm tra đầu nhánh và PR kiểm tra merge ref. Concurrency hủy lượt cũ cùng sự kiện và ref.
2. Đối chiếu ba job Ubuntu, Java, Node, npm, cache, thời lượng và SHA-256 của Trivy. Xác nhận đủ test, Summary JaCoCo và lint, số gói và mức độ trong Security Scan. DB mới có thể phát sinh kết quả khác.
3. Tải `backend-reports-<attempt>`, `frontend-reports-<attempt>`, `security-reports-<attempt>` trong 14 ngày. Kiểm tra XML đã lọc, JaCoCo, JSON lint và trivy.json. Với lần lỗi có kiểm soát, xác nhận job thất bại, vẫn có báo cáo nếu bước đã sinh file. Hủy hoặc hết timeout có thể ngăn upload.
4. Chỉ nghiệm thu khi ba job trên cùng phiên bản đạt, không bỏ test, không lỗi lint, không có kết quả vượt ngưỡng, inventory khớp, đã xác minh cơ chế chặn và artifact an toàn, đã xử lý credential cũ. Ghi URL, SHA, thời gian, kết quả thực. Chưa suy ra tỷ lệ build hay đạt toàn bộ TC2.6 từ kết quả cục bộ.
