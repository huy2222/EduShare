# EduShare · 5.3 · CD staging

**18/12/2026 · Đã triển khai trong mã và thử cô lập trên nhánh `chore/setup-cd`. Chưa chạy CD thật.** Theo chủ dự án, máy Ubuntu đang chạy 5 dịch vụ, dữ liệu Aiven đã được phục hồi, Flyway có mốc 28 thủ công và [website](https://edusharehcmute.space) dùng Nginx và Cloudflare Full (strict). Lần triển khai thủ công này không tính vào chỉ tiêu CD.

## 1. Trước lần merge đầu tiên

1. Kiểm tra diff và danh sách file chưa được Git theo dõi. Cần đưa vào cùng thay đổi `.github/workflows/ci.yml`, `.gitattributes` (LF cho Bash), **`compose.ec2.yaml`**, `scripts/send-staging.sh`, `scripts/deploy-staging.sh`, `scripts/staging.py`, `scripts/test_deploy.py` và tài liệu `docs/STAGING_CD.md`, `docs/EC2_SETUP.md`, `CI_CD_IMPLEMENTATION_PLAN.md`. File Compose EC2 có sẵn ở máy phát triển nhưng chưa vào Git khi bắt đầu công việc. Rà soát riêng các file còn lại của 5.1. Không thêm `.env.ec2`, khóa SSH, chứng chỉ, dump hay thư mục `.deploy` vào Git.
2. Giới hạn Environment `staging` cho nhánh `dev`, bảo vệ nhánh và yêu cầu review workflow, script triển khai, SQL và Compose. Người sửa các file này có thể chạy lệnh với quyền Docker trên host khi code được merge. Nếu đặt required reviewers cho Environment, GitHub sẽ đợi phê duyệt trước khi cấp secret.
3. Đối chiếu cấu hình sau ở **Settings → Environments → staging**. Không cần AWS key hay token GHCR trên EC2. Hai package đang public.

| Loại | Tên | Yêu cầu |
|---|---|---|
| Secret | `EC2_SSH_KEY` | Khóa riêng chuyên dụng dùng được ở chế độ batch, public key tương ứng đã cấp cho ubuntu |
| Variable | `EC2_HOST` | DNS hoặc IPv4 kết nối trực tiếp EC2, không chứa scheme, user hoặc port |
| Variable | `EC2_SSH_HOST_KEY` | Khóa host Ed25519 dạng `ssh-ed25519 AAAA…`, kiểm chứng qua kênh quản trị tin cậy. Đây là khóa máy chủ, khác khóa người dùng |
| Variable | `EC2_USER`, `EC2_PORT` | `ubuntu`, `22` |
| Variable | `DEPLOY_PATH` | `/opt/edushare` |
| Variable | `STAGING_URL` | `https://edusharehcmute.space` |

4. Kiểm tra trước trên Ubuntu trong phiên quản trị của bạn. Các lệnh này chỉ đọc. Dùng khối này khi chưa có CD thành công.

```bash
cd /opt/edushare
test -r .env.ec2 && test -w . && stat -c '%a %U' .env.ec2
command -v bash python3 flock gzip sha256sum tar timeout
docker compose version
df -h . "$(docker info --format '{{.DockerRootDir}}')"
unset BACKEND_IMAGE FRONTEND_IMAGE
dc=(docker compose -p edushare-ec2 --env-file /opt/edushare/.env.ec2 -f compose.yaml -f compose.ec2.yaml)
"${dc[@]}" --profile maintenance config --quiet
"${dc[@]}" config --images
"${dc[@]}" ps
for service in backend frontend; do
  docker inspect --format '{{.Config.Image}} {{index .Config.Labels "org.opencontainers.image.revision"}}' \
    "$("${dc[@]}" ps -q "$service")"
done
```

Giữ `.env.ec2` quyền 600 cho tài khoản vận hành, đúng biến `MYSQL_VOLUME`, migrator và DML. Yêu cầu Bash, Python 3, Docker Compose v2 hỗ trợ nhiều `--env-file`, `config --format json`, `up --wait`. Cần quyền đọc cấu hình cũ và quyền Docker. Giữ nguyên file init MySQL, đường dẫn SQL, mount cấu hình HTTPS của frontend và cả hai Compose thủ công tại gốc. Nếu image thực tế đã đổi so với cấu hình cũ, đối chiếu và cập nhật **cấu hình thủ công cho khớp bản đang chạy** trước khi bật CD. Đừng chạy lại trình khởi tạo. Đảm bảo có backup riêng đã thử khôi phục và chọn thời điểm ít người dùng.

5. Tạo PR vào `dev`. Kiểm tra 6 job kiểm tra/build/scan đạt, Publish và Deploy phải được bỏ qua. **Merge vào dev sẽ có thể thay container đang phục vụ người dùng và áp dụng SQL mới.** Chỉ merge khi sẵn sàng. Nếu có migration, cần đảm bảo backend là nguồn ghi duy nhất hoặc tạm dừng toàn bộ nguồn ghi khác trước đó.

## 2. Quy trình trên mỗi commit

- `ci.yml` giữ các gate cũ, thêm lint và test script vào Security Scan. Docker Build chờ Backend, Frontend, Security Scan và Migration Test. Trivy tiếp tục chặn HIGH/CRITICAL của hai image. Publish kiểm tra SHA-256 của tar đã quét rồi lấy digest manifest từ `docker push` cho tag SHA và đối chiếu `RepoDigests`. Không dùng mã băm tar làm digest registry.
- Chỉ push `dev` sau 7 job thành công mới vào Deploy. PR, nhánh khác, tag và dispatch không deploy. Runner kiểm tra HEAD của dev trước khi mở SSH. Deploy chỉ có `contents: read`, Publish giữ `packages: write`. [Concurrency của GitHub](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) không hủy run dev đang chạy vì push mới. Run chờ có thể được thay bằng run mới hơn. Timeout job 25 phút, bước SSH 22 phút.
- `send-staging.sh` kiểm tra đầu vào, tạo khóa tạm với umask 077, dùng `StrictHostKeyChecking=yes` và known_hosts ghim riêng, dọn khóa khi thoát. `git archive` đọc đúng SHA đã publish. Chỉ chuyển hai Compose, `docker/mysql/init-app.sh`, `frontend/nginx/https.conf`, `backend/edushare/src/main/resources/db/verified/` và hai file thực thi `deploy-staging.sh`, `staging.py` trong `scripts/`. Không chuyển secret, source ứng dụng, certificate hoặc cấu hình Nginx Ubuntu.
- `deploy-staging.sh` dùng `flock` trên EC2. Mỗi lần có thư mục riêng `/opt/edushare/.deploy/releases/<sha>-<run>-<attempt>/`. Giữ nguyên `.env.ec2` và tạo `images.env` riêng bằng đổi tên file tạm. Biến image được ghi dưới dạng `ghcr.io/huy2222/edushare-{backend,frontend}@sha256:…`. Hai digest mặc định của Compose chỉ dành cho cấu hình thủ công 5.1.
- `staging.py` đọc JSON Compose và Docker trong bộ nhớ, kiểm tra 5 container healthy, đúng image, volume external hiện gắn tại `/var/lib/mysql`, loopback 8088, Flyway tách biệt, tài khoản DML và Hibernate validate. Thay đổi cấu hình MySQL, ClamAV, Gotenberg hoặc network giữa hai bộ Compose sẽ chặn CD để bảo trì riêng. Pull cả hai image và xác minh digest lẫn label revision trước khi tác động. Dự phòng ít nhất 20% và 3 GiB trên đĩa Docker và thư mục triển khai. Kiểm tra lại sau pull và backup.
- Ghi `previous.txt` trước thay đổi, đặt cờ `.deploy/in-progress`. Sau kiểm tra schema, chỉ [khởi động/cập nhật bằng Compose](https://docs.docker.com/reference/cli/docker/compose/up/) hai service `backend frontend` với `--no-deps --no-build --pull never --wait`. Có gián đoạn ngắn khi thay container. Trên host RAM 4 GB cần theo dõi OOM của ClamAV và Flyway ngay trong lần chạy đầu.
- Kiểm tra 5 service healthy, hai image trùng bản yêu cầu, liveness/readiness trong backend trả JSON `status=UP`. Kiểm tra `/` và `/api/academic/faculties` trên `http://127.0.0.1:8088` và HTTPS công khai. SPA cần tên EduShare, root React và JS bundle. API cần JSON mã 1000 và danh sách đúng cấu trúc. Tối đa 5 lần mỗi lượt, nghỉ 5 giây giữa các lần, mỗi lượt thử giới hạn 35 giây. Lặp sau 120 giây và yêu cầu giữ nguyên ID cùng bộ đếm restart. Chỉ khi đạt mới chuyển symlink `.deploy/current` nguyên tử sang release mới.
- Chuyển hướng, 401/403 hay HTML đăng nhập Cloudflare đều không được xem là thành công. `origin-*` và `https-*` giúp phân biệt lớp lỗi. Nếu Access chặn, cần thiết kế cách xác thực riêng cho smoke test trước khi tiếp tục. Không tắt Access. Phép thử HTTPS phát từ EC2, chưa chứng minh khả năng truy cập từ mọi mạng.

## 3. Dữ liệu và xử lý lỗi

Flyway CLI chạy bằng profile maintenance và `edushare_migrator`. Backend giữ `DB_MIGRATIONS_ENABLED=false` và `JPA_DDL_AUTO=validate`. CD không baseline, clean, repair, restore hoặc tạo lại volume. Chỉ chấp nhận mốc 28 đã tồn tại và migration version nguyên tăng dần. Nếu thêm loại migration khác, cần cập nhật parser và kiểm thử trước.

| Trạng thái | Hành vi |
|---|---|
| Info hoặc validate không đạt | Dừng trước khi thay ứng dụng. Đối chiếu checksum, lịch sử và đúng bộ SQL. |
| Không có pending | Không dừng backend để backup, không chạy migrate. |
| Có pending | Validate chỉ cho phép [versioned:pending](https://documentation.red-gate.com/flyway/reference/configuration/flyway-namespace/flyway-ignore-migration-patterns-setting) ở bước trước migrate. Dừng backend, chạy [mysqldump](https://dev.mysql.com/doc/refman/8.4/en/mysqldump.html) trong MySQL với single transaction, routines, events và triggers, nén gzip có giới hạn dung lượng, kiểm tra toàn vẹn, dòng kết thúc và SHA-256. Chỉ sau đó mới migrate, validate và kiểm tra version đích. |
| Backup lỗi hoặc ứng dụng mới lỗi khi schema chưa đổi | Chỉ khôi phục cặp ứng dụng cũ nếu info vẫn khớp và validate đạt. Kiểm tra lại ứng dụng cũ. Job vẫn thất bại kể cả khi `rollback=restored`. |
| Đã bắt đầu migrate mà lỗi, schema đổi hoặc không xác minh được | Chặn rollback tự động. Khi migrate lỗi, backend có thể vẫn dừng. Nếu bản mới lỗi sau migrate, có thể đang chạy một phần. Giữ cờ chặn deployment kế tiếp. |
| SSH trả 255 | Kiểm tra EC2 đang running, địa chỉ, port 22, security group, host key và public key đăng nhập. Kết nối bị đứt cũng có thể xảy ra sau khi thay container. Kiểm tra lịch sử, cờ và trạng thái thực trước khi rerun. |

**Khi có cờ `in-progress` hoặc `recovery=required`**, ngừng các thay đổi tiếp theo, kiểm tra `flock` và run còn hoạt động, đọc ID trong cờ, `previous.txt`, `images.env` và lịch sử. Đối chiếu container thực với cả hai release. Dùng bộ Compose và thư mục SQL của lần gặp lỗi để kiểm tra Flyway info/validate. Kiểm tra riêng dữ liệu nếu có DDL chưa hoàn tất. Ưu tiên sửa tiến về trước khi schema đã đổi. Chỉ khôi phục từ bản sao theo quyết định riêng sau khi thử trên MySQL độc lập và đánh giá mất dữ liệu. Đồng bộ lại mốc release với ứng dụng đã xác minh và chỉ gỡ cờ thủ công khi đã bảo đảm an toàn. Cờ không tự hết hạn.

Bản dump cục bộ `.deploy/backups/<id>.sql.gz` chứa dữ liệu nhạy cảm. Giữ quyền riêng, ổ đĩa mã hóa và bản sao tách máy theo chính sách vận hành. Không upload lên Actions. Kiểm tra gzip và checksum chưa chứng minh restore thành công. Theo dõi dung lượng release, bản dump, file `.partial` và image cũ, giữ các bản cần cho recovery. CD không tự dọn dữ liệu.

## 4. Sau CD và nghiệm thu

Sau lần CD đầu tiên, sử dụng release hiện hành cho lệnh quản trị thông thường. Tránh vô tình áp lại hai digest mặc định ở gốc. Nếu có cờ sự cố, `current` có thể trỏ bản thành công gần nhất khác với container đang chạy.

```bash
cd /opt/edushare
unset BACKEND_IMAGE FRONTEND_IMAGE
release=$(readlink -e .deploy/current)
test -n "$release" && test -r "$release/images.env" || exit 1
dc=(docker compose -p edushare-ec2 --env-file /opt/edushare/.env.ec2 --env-file "$release/images.env"
    -f "$release/compose.yaml" -f "$release/compose.ec2.yaml")
"${dc[@]}" ps
"${dc[@]}" config --images
ls -lt .deploy/history
```

1. Trên GitHub kiểm tra đúng 8 job và đối chiếu hai tham chiếu Publish với `deployment.json` trong artifact `staging-<run>-<attempt>` (90 ngày), Job Summary và `.deploy/history/<run>-<attempt>.json`. Nếu SSH chưa đến máy hoặc bị ngắt có thể chỉ có báo cáo dự phòng trên runner. Không đưa log đầy đủ hay `docker compose config` có secret vào ticket.
2. Xác nhận `result=success`, `health=stable`, `phase=complete`, `recovery=none`. Kiểm tra volume gắn đúng tên, dữ liệu còn nguyên, backend không tự migrate, MySQL/ClamAV/Gotenberg không bị thay. Kiểm tra HTTPS qua trình duyệt. Chỉ tính push dev tự động thành công có `counted=true`, đối chiếu Run ID thật và khử trùng theo SHA. Không tính thủ công, rollback hoặc lần chạy lại của SHA đã thành công.
3. `committed` lấy thời gian committer trong Git. `started` từ runner, `ready` từ EC2 sau cửa sổ ổn định. Dùng UTC, đồng bộ đồng hồ. `commit_to_ready_seconds` gồm thời gian đợi, CI, publish và kiểm tra hai phút. Báo riêng lần vượt 900 giây, thời gian âm sẽ để trống. Mục tiêu 10 lần khác SHA trải theo tiến độ. Tính tỷ lệ build trên tập run thực đã chọn nhất quán, nêu rõ kỳ đo, tử số và mẫu số, phân biệt run bị hủy và lỗi CD. Chưa có số liệu nghiệm thu mới.

## 5. Kết quả cục bộ và giới hạn

- `bash -n`, ShellCheck 0.11.0, actionlint 1.7.12 đạt. Chạy lại trên Ubuntu bằng `for f in scripts/*-staging.sh; do bash -n "$f" || exit 1; done`, `shellcheck scripts/*-staging.sh`, `actionlint .github/workflows/ci.yml` và `python3 -B scripts/test_deploy.py` (cần jq và ssh-keygen).
- 13/13 test đạt trong Linux cách ly mạng. Mô phỏng Docker, phản hồi HTTP, SSH và thời gian chờ. Có trường hợp khóa bận, stale run, digest sai, hết chỗ, sai revision, validate/backup/migrate lỗi, Access, restart, rollback, chạy lại cùng SHA và dọn khóa tạm.
- 11/11 kiểm thử hồi quy script CI trong `.github/scripts/` đạt trên máy phát triển. `git diff --check` không phát hiện lỗi khoảng trắng ở các file đã được theo dõi.
- Docker Compose 2.40.3 xử lý được cấu hình thủ công và release. Đã chạy preflight bằng JSON từ Compose thật với biến giả và mô phỏng container. Thay tên volume đã bị chặn.
- Flyway CLI 12.11.0 trên H2 trong RAM với SQL mẫu xác minh dạng JSON mốc thủ công 28, B28 bị bỏ qua đúng trạng thái, V29 pending rồi success. MySQL 8.4.13 riêng trong RAM đã chạy được lệnh dump bằng tài khoản schema trên bảng thử. Chưa chạy toàn bộ chuỗi trên EC2, chưa xác minh backup dữ liệu thật, rollback thật, GHCR, SSH hoặc endpoint thật. Chưa chạy lại toàn bộ test ứng dụng và Trivy trong phiên này.
- Các phát hiện HIGH/CRITICAL từ [báo cáo 5.1](EC2_SETUP.md) còn theo dõi riêng gồm MySQL 38/2, ClamAV 3/0, Gotenberg 96/1, Flyway CLI 60/2. Chưa quét lại để xác nhận hiện trạng. Không thay chính sách chặn. Nếu gate hiện có lỗi, dừng ở job đó.
- SSH mở `0.0.0.0/0` vẫn có rủi ro. Giữ xác thực bằng khóa, rà soát quyền và giới hạn nguồn khi có giải pháp phù hợp. IAM OIDC/SSM, Google OAuth thiếu client ID và monitoring nâng cao nằm ngoài phạm vi này.
