# EduShare · Giai đoạn 4 · Docker hóa ứng dụng

> **Cập nhật 5.1** · [Hướng dẫn EC2 và kết quả thử](docs/EC2_SETUP.md) · [Các phát hiện Trivy](docs/ec2-image-findings.csv). Đích hiện tại dùng MySQL 8.4 trên cùng EC2. Các số đo và checklist Giai đoạn 4 bên dưới là mốc trước khi xác minh GHCR.

**18/12/2026 · Đã chạy độc lập trên máy phát triển. Chờ GitHub Actions và GHCR.** Nhánh `chore/dockerize-application`, nền `e14835d`. Các thay đổi chưa commit. SHA dùng trong thử nghiệm chỉ là nhãn mô phỏng của bản nền. Không dùng các tag thử làm bản phát hành.

## 1. Phạm vi và kiến trúc

| File | Thay đổi |
|---|---|
| `backend/edushare/Dockerfile`, `backend/edushare/.dockerignore` | Mới. Build bằng Temurin JDK 21 và Maven Wrapper, tách lớp Spring Boot, chạy JRE 21 dưới UID/GID 10001. Heap tối đa 65% giới hạn RAM. Healthcheck dùng readiness. |
| `frontend/Dockerfile`, `frontend/.dockerignore` | Mới. Node 22.21.1, kiểm tra npm 10.9.4, `npm ci`, Vite build với `VITE_API_BASE_URL=/api`. Nginx 1.30.9 Alpine chạy bằng user nginx trên cổng 8080. |
| `frontend/nginx/nginx.conf`, `frontend/nginx/http.conf`, `frontend/nginx/https.conf` | Mới. SPA, proxy REST và WebSocket, tách giao thức local và sau TLS. |
| `compose.yaml`, `compose.local.yaml`, `compose.deploy.yaml` | Mới. Cấu hình chung, bản build với MySQL local và bản dùng image đã quét với MySQL bên ngoài. Chọn đúng **một** file bổ sung. |
| `docker/mysql/init-app.sh`, `.gitattributes` | Mới. Khởi tạo tài khoản ứng dụng khi tạo volume rỗng. Giữ LF cho script và Maven Wrapper. |
| `.env.example`, `.gitignore` | Mẫu Compose mới ở gốc. Bổ sung quy tắc bỏ qua file môi trường, backup và dump ở gốc. |
| `.github/workflows/ci.yml` | Mở rộng trigger và thêm 3 job sau 4 job bắt buộc. |
| `DOCKERIZATION_REPORT.md`, `CI_CD_IMPLEMENTATION_PLAN.md` | Báo cáo mới và cập nhật tiến độ. |

Không sửa logic Java/React, POM, lockfile, test, B28 hoặc cấu hình Flyway hiện tại. Các Dockerfile khóa base image bằng digest, sắp xếp dependency trước source, dùng cache BuildKit cho Maven/npm. Context chỉ lấy các đầu vào build cần thiết. Runtime không copy thư mục làm việc, file .env, bộ test, kho dependency build hay dump. Chỉ đặt migration đã duyệt trong `db/verified`. Khi thêm tài nguyên mới cần rà soát danh sách cho phép của `.dockerignore`.

```text
Trình duyệt → HTTP local hoặc HTTPS qua lớp kết thúc TLS riêng
            → 127.0.0.1:8088 → frontend:8080 (Nginx, SPA)
                                 │ web nội bộ
                                 └─ backend:8080 (Spring Boot)
                                      ├─ database nội bộ → mysql:3306 → mysql_data (local)
                                      ├─ hoặc MySQL bên ngoài qua TLS (deploy)
                                      └─ services nội bộ → clamav:3310 và gotenberg:3000
```

Chỉ frontend publish trên loopback. Mạng `edge` phục vụ cổng này. Backend có `outbound` cho DB ngoài và tích hợp dịch vụ. ClamAV có `signatures` để cập nhật mẫu. Gotenberg chỉ ở mạng nội bộ. Tất cả dùng `unless-stopped`. Backend chờ MySQL local, ClamAV và Gotenberg healthy. Frontend chờ backend ready. Healthcheck không tự khởi động lại tiến trình còn sống khi bị đánh dấu unhealthy.

Nginx giữ query, chuẩn hóa cả `/api/x` và `/api/v1/x` thành `/edushare/api/v1/x` đúng một lần. Phân giải lại DNS backend qua Docker. Có HTTP/1.1 Upgrade, timeout đọc WebSocket 3600 giây, không ghi access log. SPA trả `index.html` cho route ứng dụng, asset thiếu trả 404. Giới hạn 26 MiB/request khớp Spring multipart với tối đa 25 MiB/file. CORS, xác thực cookie và CSRF do backend kiểm soát.

## 2. Chạy local và cấu hình

Từ gốc repo, Docker Linux containers, Compose v2 có `--wait`, BuildKit. Dùng project và volume riêng. Không dùng chung biến shell với môi trường thật vì biến shell có thể ghi đè env-file.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

Điền giá trị riêng trong file được bảo vệ. Dùng mật khẩu ngẫu nhiên độc lập, ví dụ sinh 32 byte ngẫu nhiên rồi mã hóa hex cho từng khóa. Không in khóa, `docker inspect` đầy đủ hoặc `docker compose config` đã nội suy lên log. Môi trường container vẫn đọc được bởi người quản trị Docker.

| Biến | Cách dùng |
|---|---|
| `WEB_PORT` | Local mặc định 8088. Truy cập `http://localhost:8088`. Dùng cùng hostname trong cả phiên đăng nhập. |
| `MYSQL_ROOT_PASSWORD`, `DB_PASSWORD`, `DB_MIGRATOR_PASSWORD` | Ba giá trị khác nhau. Local cần cả ba kể cả khi migration tắt. `DB_PASSWORD` local chỉ dùng chữ, số, dấu gạch dưới và gạch ngang. Root chỉ cấp cho MySQL. |
| `DB_MIGRATIONS_ENABLED` | Compose mặc định false. Mẫu local chọn true để tạo B28 trên DB trống. Đặt false trước khi restore. |
| `JWT_SECRET_KEY`, `GOOGLE_LINK_TOKEN_SECRET`, `OTP_HMAC_SECRET` | Bắt buộc và độc lập. Hai khóa HS512 mỗi khóa ít nhất 64 byte UTF-8. |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` | Bắt buộc khi tạo cấu hình. Có thể dùng chuỗi giả, khác rỗng, cho thử nghiệm không gọi R2. Muốn thử upload phải có bucket thử được phép. |
| `GOOGLE_CLIENT_ID` | Client ID công khai nếu dùng OAuth. Local truyền vào Vite lúc build. Trên GitHub đặt repository variable `VITE_GOOGLE_CLIENT_ID` khớp backend. Đổi ID cần build lại frontend. Không truyền secret vào Vite. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` | Cấu hình SMTP khi thử luồng email. Mặc định Gmail cổng 587, địa chỉ gửi theo username nếu bỏ trống. |
| `AI_MODERATION_ENABLED`, `AI_EXTERNAL_TRANSFER_ALLOWED`, `AI_PROVIDER`, `AI_MODEL`, `OPENAI_API_KEY`, `GEMINI_API_KEY` | Hai cờ mặc định false. Chỉ cấp khóa của nhà cung cấp đã chọn khi được phép. |
| `BACKEND_IMAGE`, `FRONTEND_IMAGE` | Local bỏ trống để dùng tag local. Deploy bắt buộc cung cấp cả hai, chọn `ghcr.io/<owner>/<repo>-backend@sha256:<digest>` và tương tự cho frontend. Compose kiểm tra có giá trị, người vận hành phải xác minh digest. |
| `DEPLOY_PROFILE`, `DB_URL`, `DB_USERNAME`, `DB_MIGRATOR_USERNAME`, `CORS_ALLOWED_ORIGINS` | Deploy dùng staging mặc định hoặc production, JDBC MySQL với `sslMode=VERIFY_IDENTITY` và CA tin cậy, user DML, user migration riêng nếu bật, danh sách origin HTTPS chính xác gồm port nếu có. Không đặt password trong URL. |

Compose tự đặt `SPRING_PROFILES_ACTIVE`, `SERVER_FORWARD_HEADERS_STRATEGY=framework`, `JPA_DDL_AUTO=validate`, `DEV_ADMIN_ENABLED=false`, `CLAMAV_HOST`, `CLAMAV_PORT`, `GOTENBERG_URL`. Local còn đặt URL DB, hai tên user và origin localhost/127.0.0.1. Không có tài khoản mẫu mặc định.

```powershell
$local = @('compose','--env-file','.env','-p','edushare-local','-f','compose.yaml','-f','compose.local.yaml')
docker @local config --quiet
docker @local up -d --build --wait --wait-timeout 420
docker @local ps
docker @local exec -T frontend nginx -t
docker @local exec -T backend wget -qO- http://127.0.0.1:8080/edushare/actuator/health/liveness
docker @local exec -T backend wget -qO- http://127.0.0.1:8080/edushare/actuator/health/readiness
docker @local exec -T clamav clamdcheck.sh
docker @local exec -T gotenberg curl -fsS http://127.0.0.1:3000/health
curl.exe -fsS http://localhost:8088/api/academic/faculties
```

Dừng tạm bằng `docker @local stop`, chạy lại bằng `docker @local up -d --wait --wait-timeout 420`. Dùng `docker @local down` để bỏ container và mạng của project, giữ volume. Luôn giữ đúng tên project khi mở lại. Không thêm tùy chọn xóa volume. Đổi password trong .env không đổi user đã tạo trên volume cũ.

**Cấu hình triển khai** dùng file bảo vệ riêng, không sao chép cờ bật migration local. Kiểm tra bằng `docker compose --env-file .env.deploy -f compose.yaml -f compose.deploy.yaml config --quiet`. Phải có lớp TLS tin cậy phía trước loopback, giữ nguyên Host và Upgrade, cho phép kích thước upload và timeout tương ứng, chặn HTTP trực tiếp. Bản deploy gắn `https.conf` để đặt scheme HTTPS cố định, không tin scheme do client gửi. Chưa cấu hình máy chủ ngoài hay chứng chỉ thật.
## 3. MySQL và phục hồi

- Local dùng `mysql:8.4.11`. Entrypoint tạo database `edushare`, user `edushare_migrator` có quyền schema và gọi script tạo `edushare_app` với SELECT/INSERT/UPDATE/DELETE. Healthcheck đăng nhập bằng user ứng dụng và chạy `SELECT 1`. User DML không dùng để chạy Flyway.
- DB rỗng với migration bật chạy B28 từ `classpath:db/verified`. Giữ `baseline-on-migrate=false`, `clean-disabled=true`, `validate-on-migrate=true` và Hibernate validate. Không sửa lại B28 sau khi áp dụng. Migration kế tiếp bắt đầu từ V29.
- Phục hồi cần project **mới**, volume rỗng, file môi trường khác với `DB_MIGRATIONS_ENABLED=false`, chỉ khởi động MySQL. Kiểm tra checksum bản sao lưu, schema đích, quyền, collation và nội dung SQL trước khi nhập. Chỉ dùng dump tin cậy của một schema, không chứa lệnh quản trị, đổi schema, xóa dữ liệu hoặc thay user. Bảo quản ngoài repo. Ví dụ dưới đây dành cho Bash, với file SQL thuần và đường dẫn riêng đã chuẩn bị.

```bash
set -e
restore=(docker compose --env-file /private/restore.env -p edushare-restore -f compose.yaml -f compose.local.yaml)
"${restore[@]}" up -d --wait mysql
tables=$("${restore[@]}" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -N -B -u "$MYSQL_USER" edushare -e "SHOW TABLES"')
test -z "$tables"
"${restore[@]}" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" mysql -u "$MYSQL_USER" edushare' < /private/verified.sql
```

Sau khi nhập, đối chiếu DDL, số hàng từng bảng và audit V22/V28 với snapshot nguồn, kể cả hai URL hồ sơ và actor. Nếu đã có lịch sử Flyway, kiểm tra version, checksum và validate. Nếu thiếu lịch sử, chỉ ghi mốc 28 thủ công sau khi xác minh và được phê duyệt theo [mục 13.4](DEPLOYMENT_PREPARATION_REPORT.md#134-thứ-tự-chuyển-sang-aws). Kiểm tra kết nối từ mạng được phép. Dừng khi có sai lệch. Chỉ mở backend sau khi hoàn tất đối chiếu. Không áp dụng lệnh local trực tiếp cho Aiven hoặc AWS. Volume không thay cho backup độc lập.

## 4. GitHub Actions

1. **Docker Build** chờ Backend CI, Frontend CI, Security Scan và Migration Test cùng đạt. Buildx build lại từ source cùng SHA, linux/amd64, cache GitHub riêng cho mỗi image. Hai tar cùng artifact `runtime-images-<attempt>` giữ một ngày. Job đóng gói không thay thế bước chạy test trên source.
2. **Image Scan** tải đúng artifact ID, kiểm tra checksum bộ cài Trivy 0.77.0, tính SHA-256 mỗi tar, chạy `trivy image --input ... --scanners vuln --severity HIGH,CRITICAL --exit-code 10`. Mã 10 chặn vì phát hiện, lỗi công cụ cũng chặn. Thử cả hai image, ghi summary và lưu JSON đã lọc nếu có trong `image-findings-<attempt>` 14 ngày. Gate quét image này bổ sung cho Security Scan source, secret và SBOM.
3. **Publish to GHCR** chỉ chạy sau cả hai job trên, khi push lên `dev`, `main` hoặc tag `vX.Y.Z` có thể kèm hậu tố prerelease từ commit thuộc lịch sử dev/main. Không publish PR, push nhánh thử hay chạy thủ công. Chỉ job này có `packages: write`. Xác minh lại hai SHA-256 trước khi đăng nhập bằng `GITHUB_TOKEN`, load và gắn tag vào đúng image, không build lại. Tên `ghcr.io/<owner>/<repo>-backend` và `-frontend`, tag `sha-<SHA đầy đủ>` và tag release nếu có. Lưu digest registry trong summary. SHA-256 của tar và digest manifest là hai thông tin khác nhau. Xem [hướng dẫn GHCR](https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images).

Bảo vệ nhánh, tag và workflow trên GitHub. Kiểm tra quyền tạo package của tổ chức và liên kết repository nếu package đã tồn tại. Nếu archive hết hạn, chạy lại cả workflow. Bản build mới có thể nhận bản vá Alpine mới nên cần dùng digest từ đúng lần chạy. Tránh đưa secret, dump hoặc dữ liệu vào Git, build args và artifact.

## 5. Kết quả thực tế

Docker Desktop Linux amd64, Docker CLI 29.1.2, Compose v2.40.3-desktop.1. Engine báo 16 CPU, khoảng 9,53 GiB. Dữ liệu và khóa thử sinh riêng. Không dùng DB thật.

| Chỉ số | Backend | Frontend |
|---|---:|---:|
| Build đầu, trước vá Alpine | 221,61 s | 43,99 s |
| Build sau vá, có cache | 20,87 s | 2,65 s |
| Buildx xuất tar giống CI, có cache | 8,40 s | 3,08 s |
| `docker image inspect .Size` | 175.110.192 B (167,00 MiB) | 29.780.035 B (28,40 MiB) |
| `docker system df -v` tổng gồm lớp chung | 508 MB | 105 MB |
| Trivy HIGH / CRITICAL trước vá | 19 / 0 (9 CVE) | 9 / 0 (3 CVE) |
| Trivy HIGH / CRITICAL sau vá | 0 / 0 | 0 / 0 |
| Thời gian quét lại, DB có cache | 8,56 s | 0,42 s |

Các số kích thước theo image store cục bộ, chưa đo dung lượng tải từ GHCR. Dữ liệu Trivy ngày 18/12/2026 01:19:06 UTC. Mỗi phát hiện tính theo gói/CVE. Đã nâng có chọn lọc `busybox`, `busybox-binsh`, `ssl_client` lên 1.37.0-r35 trên cả hai runtime. Backend còn nâng `libssl3`, `libcrypto3`, `openssl` lên 3.5.10-r0 và `sqlite-libs` lên 3.54.1-r1. Không thêm ngoại lệ. Cả hai tar Buildx cũng đạt gate, xác minh SHA-256 và load thành công tại máy local. Chưa thử vòng truyền artifact thực trên GitHub.

| Hạng mục | Kết quả quan sát |
|---|---|
| Compose và Nginx | `config --quiet` local và deploy với biến giả, `nginx -t` đạt. Năm container healthy. Backend liveness và readiness HTTP 200, UP. |
| Flyway và MySQL | 8.4.11, 50 bảng ứng dụng và một bảng lịch sử. Một bản ghi `28 SQL_BASELINE` thành công. Sau khi tạo lại container MySQL với ID khác, cùng volume giữ 1 user giả, 1 refresh token và mốc 28. Backend và frontend lên lại. |
| Phục hồi thử | Sau lần đăng nhập tiếp theo, dump giả được truyền vào MySQL 8.4.11 cách ly trên tmpfs. Khớp 51 bảng, 1 user, 2 token và một mốc 28. Không suy rộng sang dữ liệu Aiven. |
| SPA, API | `/` và `/library/edu/test` cùng HTML 200, asset thiếu 404. Hai cách gọi `/api/academic/faculties?probe=1` và `/api/v1/academic/faculties?probe=1` cùng JSON 200. Header Content-Length lớn hơn 26 MiB một byte bị từ chối 413 trước khi gửi body. |
| Auth, CORS, CSRF | Dùng tài khoản giả bật riêng trong lab dev. Origin hợp lệ cho phép credentials, origin sai 403. Notifications chưa login 401, POST thiếu CSRF 401, login có CSRF 200, notifications sau login 200. |
| TLS và WebSocket | Thử profile staging trên DB lab, tắt migration và admin, proxy TLS tạm với chứng chỉ thử. Secure trên XSRF-TOKEN, access_token và refresh_token. Cả WS và WSS trả 101, kiểm tra Sec-WebSocket-Accept cho messages và notifications ở cả hai tiền tố API. Mới thử handshake. |
| ClamAV | `clamdcheck.sh` trả PONG, quét stream văn bản giả sạch. |
| Backend hồi quy | Maven verify 5 phút 08 giây, 267/267, không bỏ qua. JaCoCo dòng 70,38%, nhánh 48,58%. Checkstyle 436 file sạch. MySqlMigrationIT riêng 2/2 trên MySQL 8.4.11, 37,7 giây. |
| Frontend hồi quy | npm ci, build đạt. Vitest 181/181, không bỏ qua. ESLint 154 file sạch. |
| CI và source | actionlint 1.7.12 và 8 test Python đạt. Trivy enforce không có CVE, 2 fixture đã rà soát, 0 nghi vấn mới. Đối chiếu Maven 237/237 và npm 279/279. |

**Quét riêng dịch vụ phụ trợ.** Đây là image bên thứ ba mà Compose kéo về, không thuộc hai image ứng dụng build/publish. Kết quả trực tiếp từ Trivy 0.77.0, giới hạn HIGH/CRITICAL, không khẳng định đường khai thác thực tế.

| Image | HIGH | CRITICAL | ID khác nhau | Nhận xét |
|---|---:|---:|---:|---|
| `mysql:8.4.11` | 133 | 2 | 103 | Hai mục CRITICAL ở certifi và Go stdlib, CVE-2026-144304 và CVE-2025-68121. Chỉ dùng cho local. |
| `clamav/clamav:1.4.7` | 3 | 0 | 1 | CVE-2026-124747 ở nhóm BusyBox, Trivy nêu 1.38.0-r12. |
| Gotenberg 8.25.0 đã loại | 4.602 | 308 | 2.420 | Chromium và chromium-common chiếm phần lớn phát hiện. |
| Gotenberg 9.15.0 đầy đủ, chỉ thử quét | 113 | 1 | 53 | Có thành phần ngoài nhu cầu của EduShare. |
| `gotenberg/gotenberg:9.15.0-libreoffice` đã chọn theo digest | 96 | 1 | 44 | libxml2 CVE-2026-6653 chưa có FixedVersion trong lần quét. Hai mục HIGH của x/net có bản vá 0.64.0. |

Đây là lần đầu dự án khai báo Gotenberg trong Compose. `DocumentPreviewService` chỉ gọi `/forms/libreoffice/convert`. [Biến thể LibreOffice](https://gotenberg.dev/docs/about) loại Chromium. Đã thử cả stack lần nữa sau thay đổi, cả 5 healthy, `/health` báo LibreOffice up, DOCX và RTF giả với header Gotenberg-Output-Filename đều trả dữ liệu bắt đầu bằng `%PDF-`. Lần quét biến thể đầu gặp khóa cache Trivy khi có hai tiến trình, chạy lại tuần tự thành công về mặt công cụ và trả mã 10 do có phát hiện. Các thử nghiệm TLS, lưu volume và restore trước đó dùng stack với Gotenberg 8.25.0.

**Rủi ro còn mở.** Chưa chấp nhận ngoại lệ cho dịch vụ phụ trợ. Giữ các dịch vụ trong mạng riêng. Trước khi vận hành với dữ liệu thật, rà soát phiên bản được hỗ trợ, lấy image đã vá, quét lại và thử tương thích, ưu tiên libxml2 khi xử lý tệp tải lên. Chờ bản vá phù hợp nếu chưa có cách xử lý an toàn. Quét dịch vụ phụ trợ hiện là bước kiểm tra cục bộ, không nằm trong gate hai image ứng dụng. Không xem kết quả của hai image ứng dụng là chứng nhận an toàn cho cả hệ thống.

## 6. Tài nguyên

| Dịch vụ | Giới hạn CPU | Giới hạn RAM | Một lần đo sau khi stack cuối healthy |
|---|---:|---:|---:|
| Backend | 2 | 2 GiB | 797,6 MiB |
| Frontend | 0,5 | 192 MiB | 13,48 MiB |
| MySQL local | 1,5 | 1,5 GiB | 445,6 MiB |
| ClamAV | 2 | 4 GiB | 1,012 GiB |
| Gotenberg | 1,5 | 1,5 GiB | 94,18 MiB |

Tổng giới hạn local 7,5 vCPU và 9,19 GiB. Với DB ngoài còn 6 vCPU và 7,69 GiB. Đề xuất thử 4–8 vCPU, 12–16 GiB RAM, SSD từ 40 GiB cộng dữ liệu, backup và dự phòng. Đây là ước lượng ban đầu, chưa đo tải đồng thời. Đo lại CPU, RAM, OOM, đĩa và độ trễ khi [ClamAV nạp lại chữ ký](https://docs.clamav.net/manual/Installing/Docker.html), chuyển nhiều tài liệu lớn và nhiều phiên WebSocket.

## 7. Nghiệm thu còn lại

- [x] Build, kiểm tra runtime non-root, Compose, readiness/liveness, MySQL, Flyway, tái tạo container, restore giả, Nginx, HTTP/HTTPS, WS/WSS, ClamAV và Gotenberg tại local. Đã dừng project lab, giữ volume `edu4-e14835d-lab_mysql_data` với dữ liệu tổng hợp. Cấu hình lab tạm ở `%TEMP%\edushare-phase4-e14835d\lab.env` ngoài repo, không dùng cho triển khai.
- [x] Hồi quy, lint, kiểm tra bảo mật source và hai image ứng dụng đạt ở local. Không có commit, push, merge, CD, SSH hay thao tác trên Aiven/AWS.
- [ ] Sau khi chủ dự án duyệt, kiểm tra tab Actions của PR vào dev. Cần 4 job cũ, Docker Build và Image Scan đạt cùng SHA. Xem summary, hai JSON và artifact tar. Publish phải bị bỏ qua trên PR và nhánh thử. Xác minh gate chặn khi có HIGH/CRITICAL hoặc lỗi công cụ.
- [ ] Sau khi merge được phê duyệt, xác minh Publish trên push dev/main, đối chiếu hai tag SHA và hai digest trong GHCR. Kéo lại đúng cặp digest trên máy độc lập và chạy smoke test. Kiểm tra tag release ở lần phát hành được phép. Chưa có số liệu thời gian runner hay quyền GHCR thực tế.
- [ ] Xử lý rủi ro image phụ trợ trước khi dùng dữ liệu thật. Chưa kiểm thử upload qua R2, nội dung Office phức tạp, gửi nhận tin WebSocket sau handshake, SMTP, OAuth, AI, TLS tên miền thật hay DB ngoài. Không suy ra hệ thống đã sẵn sàng vận hành hoặc đã đạt toàn bộ TC2.6.

## 8. Giai đoạn 5.1 · EC2 độc lập với MySQL bằng Docker

- [Run dev 50252816436](https://github.com/huy2222/EduShare/actions/runs/50252816436) có cả 7 job thành công. Đã kéo và chạy hai image GHCR linux/amd64 theo digest của cùng commit `7c4d2ab`. Chưa kiểm tra luồng tag release.
- Thêm `compose.ec2.yaml`, `.env.ec2.example`, ngoại lệ cho mẫu trong `.gitignore`, truy vấn `docs/database/b28_row_counts.sql`, [hướng dẫn Ubuntu](docs/EC2_SETUP.md) và [CSV Trivy](docs/ec2-image-findings.csv). Cập nhật báo cáo này và kế hoạch CI/CD. Dùng chung `compose.yaml`. Local và deploy ngoài vẫn qua config.
- Cả năm dịch vụ healthy khi dùng chung 2 CPU trong lab, tổng trần RAM 3.328 MiB. ClamAV chạm 1.536 MiB, chưa có OOM kill. Có rủi ro khi quét file lớn và chuyển đổi tài liệu đồng thời. Chưa áp giới hạn RAM tổng của host 4 GB hay kiểm chứng dung lượng ổ EC2.
- Restore dữ liệu giả 8.4.11 → 8.4.13, audit, DDL, byte UTF-8 và 50 số đếm đạt. CLI chạy riêng, baseline thủ công, validate và chạy lặp đạt. Container MySQL thay mới vẫn giữ dữ liệu trên volume external. Backend staging chỉ giữ quyền DML, migration tự động tắt.
- Quét lại HIGH/CRITICAL trên MySQL 38/2, ClamAV 3/0, Gotenberg 96/1 và Flyway CLI 60/2. Còn chặn nghiệm thu bảo mật. Chưa thao tác AWS, Aiven hay CD.
