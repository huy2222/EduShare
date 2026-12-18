# EduShare · Giai đoạn 5.1 · MySQL trên cùng EC2

> Tài liệu này dành cho lần khởi tạo thủ công. Theo chủ dự án, EC2 hiện đã restore dữ liệu, baseline 28 và chạy HTTPS qua Cloudflare. **Không chạy lại các bước khởi tạo, restore hoặc baseline trên máy đó.** Sau lần CD thành công đầu tiên, dùng [lệnh vận hành theo release hiện hành](STAGING_CD.md) để tránh quay về digest mặc định của 5.1.

**18/12/2026 · Bản thử trên Docker Linux.** Đích Ubuntu amd64, 2 vCPU, RAM 4 GB, đĩa 30 GB. Chỉ mới kiểm thử độc lập với dữ liệu giả. Máy thật, dung lượng dump, mức tải, tên miền và TLS ngoài chưa được xác minh. Còn phát hiện HIGH/CRITICAL trong image phụ trợ ở mục 6. Xử lý rủi ro này trước khi cho phép người dùng truy cập.

## 1. Bộ file và cấu hình

Dùng đúng tám file sau, giữ đường dẫn tương đối dưới `/opt/edushare`. Hai image ứng dụng đã chứa mã chạy và cấu hình Nginx chính. Compose ghim trực tiếp digest của cả hai theo [run dev 50252816436](https://github.com/huy2222/EduShare/actions/runs/50252816436), SHA `7c4d2abb0cdda3d2003bda654fe793dadd0e3f05`. Nếu cặp image trên máy khác digest, lệnh pull bên dưới tải đúng bản đã thử.

```text
compose.yaml
compose.ec2.yaml
.env.ec2.example
docker/mysql/init-app.sh
frontend/nginx/https.conf
backend/edushare/src/main/resources/db/verified/B28__verified_schema.sql
docs/database/aiven_b28_read_only_audit.sql
docs/database/b28_row_counts.sql
```

Gói thử đã tạo ở `output/quality/edushare-51-8359b1a.tar` trên máy phát triển, ngoài danh sách Git theo dõi. Đổi tên thành `edushare-51.tar` khi chuyển qua kênh bảo mật sẵn có. SHA-256 của gói này là `c5177b78719e7377106333eb3577b2618682c16cff3c7021e7f6033009c9a28d`. Trên Ubuntu, dùng `sha256sum "$HOME/edushare-51.tar"` để đối chiếu trước khi giải nén. Nếu có bản vận hành, so sánh các file trùng tên trước.

Khi cần tạo lại gói từ gốc dự án, dùng PowerShell bên dưới và tính lại checksum cho bản mới.

```powershell
tar.exe -cf "$env:TEMP/edushare-51.tar" compose.yaml compose.ec2.yaml .env.ec2.example docker/mysql/init-app.sh frontend/nginx/https.conf backend/edushare/src/main/resources/db/verified/B28__verified_schema.sql docs/database/aiven_b28_read_only_audit.sql docs/database/b28_row_counts.sql
```

Các lệnh Ubuntu dùng Bash, user có quyền Docker và ghi vào `/opt/edushare`. Đặt tar ở `$HOME/edushare-51.tar`. Tạo `.env.ec2` riêng với quyền 600. Để dump và checksum tin cậy do bạn tạo từ bản gốc ở thư mục riêng `$HOME/private-edushare` quyền 700, file quyền 600. Tuyệt đối tránh ghi đè bản backup gốc.

```bash
cd /opt/edushare
umask 077
tar -tf "$HOME/edushare-51.tar"
tar --keep-old-files -xf "$HOME/edushare-51.tar"
chmod 644 docker/mysql/init-app.sh frontend/nginx/https.conf backend/edushare/src/main/resources/db/verified/B28__verified_schema.sql
test -e .env.ec2 || install -m 600 .env.ec2.example .env.ec2
chmod 600 .env.ec2
nano .env.ec2
```

`tar --keep-old-files` báo lỗi khi đụng file đã có. Kiểm tra lại đúng bộ file trước khi tiếp tục. Giữ LF cho `init-app.sh`. File env chứa secret nên chỉ user triển khai được đọc. Mẫu điền theo hướng dẫn sau.

- `MYSQL_VOLUME` là tên volume mới. `MYSQL_ROOT_PASSWORD`, `MYSQL_MIGRATOR_PASSWORD`, `DB_PASSWORD` là ba mật khẩu độc lập, dùng chuỗi ngẫu nhiên hex 32 byte cho mỗi mật khẩu. Tài khoản root giới hạn localhost. MySQL chỉ chạy script tạo user lúc khởi tạo volume rỗng. Thay file env sau đó không đổi mật khẩu trong DB.
- `JWT_SECRET_KEY`, `GOOGLE_LINK_TOKEN_SECRET` riêng biệt, mỗi khóa ít nhất 64 byte UTF-8. `OTP_HMAC_SECRET` độc lập. Giữ đúng khóa cũ qua kênh bí mật nếu cần các phiên hiện hữu còn hiệu lực. Thay khóa có thể làm token cũ mất hiệu lực.
- `R2_ACCOUNT_ID`, `R2_BUCKET_NAME`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` phải trỏ tới kho có object tương ứng. Bản dump SQL lưu tham chiếu, nội dung tài liệu vẫn ở R2. Xác minh riêng số lượng và khả năng đọc object.
- `WEB_PORT=8088` trên loopback. `CORS_ALLOWED_ORIGINS` là origin HTTPS đầy đủ, ví dụ `https://edushare.example.org` (thay bằng tên miền của bạn). Giữ Host, WebSocket Upgrade và giới hạn upload tối thiểu 26 MiB ở lớp TLS trên máy chủ. Frontend dùng `https.conf`, backend staging đặt cookie Secure. Chỉ truy cập công khai sau khi có proxy TLS tin cậy.
- Điền `GOOGLE_CLIENT_ID` khớp ID công khai đã build trong frontend nếu dùng OAuth. `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` cho gửi OTP. Hai cờ AI mặc định tắt. Khi được phép, cấu hình `AI_MODERATION_ENABLED`, `AI_EXTERNAL_TRANSFER_ALLOWED`, `AI_PROVIDER`, `AI_MODEL` và khóa nhà cung cấp phù hợp.
- `DB_MIGRATIONS_ENABLED=false`. Override EC2 cố định giá trị này ở backend và xóa mật khẩu migrator khỏi môi trường ứng dụng. Flyway CLI chỉ hoạt động khi gọi chủ động. Hibernate dùng validate, user `edushare_app` chỉ có SELECT/INSERT/UPDATE/DELETE. `edushare_migrator` có quyền schema để restore và bảo trì. Mạng `database` nội bộ, MySQL yêu cầu TLS qua TCP. Driver CLI dùng `useSsl=true&trustServerCertificate=true`, Connector/J của ứng dụng dùng `sslMode=REQUIRED`. Cả hai mã hóa nhưng chưa xác minh danh tính máy chủ, chỉ dùng bên trong mạng Docker riêng trên cùng máy.

## 2. Kiểm tra máy và tạo đích trống

Dùng cùng phiên Bash cho các bước. Chạy lại khối định nghĩa này khi mở terminal mới. Kiểm tra biến trùng tên trong shell vì chúng ưu tiên hơn env-file. Tránh in cấu hình đã nội suy. Các tham số `-p` và `--env-file` phải nhất quán.

```bash
cd /opt/edushare
set -euo pipefail
umask 077
dc=(docker compose --env-file .env.ec2 -p edushare-ec2 -f compose.yaml -f compose.ec2.yaml)
db() {
  "${dc[@]}" exec -T mysql sh -c 'MYSQL_PWD="$MYSQL_PASSWORD" exec mysql --default-character-set=utf8mb4 --binary-mode=1 -NB -u "$MYSQL_USER" edushare'
}
fw() {
  "${dc[@]}" run --rm --no-deps flyway "$@"
}
private="$HOME/private-edushare"
b28=backend/edushare/src/main/resources/db/verified/B28__verified_schema.sql
uname -m
docker compose version
docker info --format '{{.Architecture}} {{.MemTotal}} {{.NCPU}}'
free -h
df -h /opt/edushare "$(docker info --format '{{.DockerRootDir}}')" "$private"
docker system df
"${dc[@]}" --profile maintenance config --quiet
"${dc[@]}" --profile maintenance config --images
"${dc[@]}" --profile maintenance pull
"${dc[@]}" ps -a
docker volume ls
```

Với ổ 30 GB, kiểm tra dung lượng thực sau khi pull. Dự trù chỗ cho bản sao, dữ liệu và index sau giải nén, redo/undo, binlog, file tạm, log Docker và cập nhật image. Giữ dự phòng ít nhất 20% đĩa. Khi chưa ước lượng được dung lượng khôi phục, đo trên bản sao trước. Giới hạn giữ binlog hai ngày chưa giới hạn tổng byte và yêu cầu đối chiếu với chính sách backup. Dừng khi thiếu chỗ.

Chỉ thực hiện đoạn dưới **một lần trên đích mới** khi chưa có stack chạy. Tên volume phải khớp `MYSQL_VOLUME` trong env. Nếu volume đã tồn tại, dừng và kiểm tra đích. Dùng một tên mới cho lần phục hồi mới. Không chạy khối tạo đích khi mở lại dữ liệu cũ.

```bash
volume=$(sed -n 's/^MYSQL_VOLUME=//p' .env.ec2)
[[ "$volume" =~ ^edushare_ec2_mysql_[a-zA-Z0-9_-]+$ ]]
test -z "$("${dc[@]}" ps -aq)"
if docker volume inspect "$volume" >/dev/null 2>&1; then
  echo 'Volume already exists. Stop and verify the destination.'
  exit 1
fi
docker volume create "$volume"
"${dc[@]}" up -d --no-build --wait --wait-timeout 240 mysql
actual=$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/var/lib/mysql"}}{{.Name}}{{end}}{{end}}' "$("${dc[@]}" ps -q mysql)")
test "$actual" = "$volume"
db <<< 'SELECT DATABASE(), VERSION(), @@require_secure_transport, @@collation_database;'
tables=$(db <<< 'SHOW TABLES;')
test -z "$tables"
```

## 3. Phục hồi Aiven và đối chiếu trước khi mở backend

Các lệnh bên dưới giả định một dump SQL thuần UTF-8 cho **một schema**, có cấu trúc và dữ liệu, tên `aiven.sql`. File `aiven.sql.sha256` phải được tạo từ bản gốc tin cậy trước khi chuyển và ghi đường dẫn tương đối `aiven.sql`. Với file .gz, xác minh checksum bản nén rồi giải nén sang một file mới ở thư mục bảo vệ trước bước nhập. Với định dạng khác, dùng công cụ phục hồi tương ứng.

Đối chiếu thời điểm backup với thời điểm ngừng ghi nguồn. Nếu có phát sinh sau snapshot, cần bản cuối hoặc đồng bộ phần chênh lệch trước khi chuyển. Kiểm tra nội dung dump trong môi trường bảo mật. Không nhập lệnh quản trị, GTID, đổi schema, DEFINER chưa kiểm tra hay lệnh xóa dữ liệu. Nếu dump có DROP mặc định, tạo lại bản phù hợp hoặc duyệt riêng bản sao cho đích rỗng. Tránh sửa hàng loạt SQL bằng tìm/thay thế.

```bash
(cd "$private" && sha256sum -c aiven.sql.sha256)
tables=$(db <<< 'SHOW TABLES;')
test -z "$tables"
db < "$private/aiven.sql" 2> "$private/import.err"
db < docs/database/b28_row_counts.sql > "$private/restored.counts"
db < docs/database/aiven_b28_read_only_audit.sql > "$private/restored.audit"
wc -l "$private/restored.counts"
db <<< 'SELECT COUNT(*) FROM information_schema.columns WHERE table_schema=DATABASE();'
db <<< "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='flyway_schema_history';"
```

Khi nhập lỗi, giữ volume và file lỗi riêng. DDL của MySQL có thể đã commit một phần. Không nhập chồng. Kiểm tra nguyên nhân và lặp lại trên đích trống mới. Nếu dữ liệu nhạy cảm xuất hiện trong lỗi, chỉ đọc trên máy bảo vệ.

- Đối chiếu `restored.counts` với số hàng chính xác của 50 bảng ứng dụng ở snapshot nguồn hoặc bản phục hồi tham chiếu độc lập. Có thể dùng `diff -u "$private/source.counts" "$private/restored.counts"` nếu cùng định dạng truy vấn. Đối chiếu thêm checksum nội dung theo khóa chính, kiểm tra ký tự tiếng Việt bằng `HEX` trên mẫu đã biết, dữ liệu nhị phân và liên kết R2. Chỉ số đếm và checksum file dump riêng lẻ chưa chứng minh dữ liệu nguồn đầy đủ.
- Đọc `restored.audit` và so với snapshot đồng thời, chú ý hai V22, V28, liên kết quiz, version của attachment, kết quả AI, actor và hai cột URL hồ sơ. Kỳ vọng B28 chưa baseline có 50 bảng, 459 cột, không có đối tượng thừa. Nếu phát hiện lịch sử Flyway, dừng nhánh baseline và kiểm tra bảng lịch sử trước. Không ghi mốc dựa trên số bảng đơn thuần.
- Đối chiếu DDL 50 bảng với B28 trên MySQL 8.4.13 bằng lệnh sau. Cách này chuẩn hóa riêng giá trị bộ đếm AUTO_INCREMENT, dùng kết quả `mysql -NB` mặc định escape newline và sắp xếp tên bảng theo byte. Nếu lệch hãy so DDL từng bảng và xác minh nguyên nhân trước khi đi tiếp.

```bash
grep '^CREATE TABLE ' "$b28" | cut -d'`' -f2 | LC_ALL=C sort |
  sed 's/^/SHOW CREATE TABLE `/;s/$/`;/' | db |
  sed -E 's/ AUTO_INCREMENT=[0-9]+//g' > "$private/restored.ddl"
test "$(wc -l < "$private/restored.ddl")" -eq 50
digest=$(sha256sum "$private/restored.ddl" | cut -d' ' -f1)
test "$digest" = 4477f9d0bd058203a90f2afc00397aaa94f03d90dca295e68db879018248dbb3
```

## 4. Ghi mốc 28, kiểm tra rồi mới chạy ứng dụng

Lưu một bản sao phục hồi được và kết quả đối chiếu ở nơi riêng. Khi thiếu kết quả từ nguồn, chỉ kết luận phần đã đối chiếu. Hoãn ghi mốc nếu còn khác biệt, dump không đầy đủ hoặc chưa xác định được đúng schema. [Flyway baseline](https://documentation.red-gate.com/flyway/reference/commands/baseline) ghi mốc, không sửa dữ liệu V22/V28 hoặc dựng lại các bảng thiếu.

Trước tiên đọc lịch sử và trạng thái qua `fw info`. Việc thấy B28 Pending trên DB vừa restore chưa có lịch sử là lý do cần kiểm tra thủ công.

```bash
fw info
db <<< "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='flyway_schema_history';"
```

**Chỉ cho DB đã restore đúng cấu trúc và dữ liệu, chưa có lịch sử, sau khi đã duyệt kết quả**. Gọi đúng một lần khi backend còn dừng.

```bash
history=$(db <<< "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='flyway_schema_history';")
test "$history" = 0
table_count=$(db <<< "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE';")
test "$table_count" = 50
fw baseline
```

Nếu trước đó đã có lịch sử, bỏ qua khối ghi mốc. Đọc lịch sử, đối chiếu checksum và phiên bản với bộ migration đi kèm image. Nếu có phiên bản không nhận diện, lỗi hoặc lệch checksum thì dừng. Không tự repair hay chạy lại B28. Với bản ghi mốc thủ công phải thấy `28 BASELINE 1`. Trên DB được khởi tạo mới bằng B28, loại có thể là `SQL_BASELINE`.

```bash
fw validate
fw info
db <<< 'SELECT installed_rank, version, type, success FROM flyway_schema_history ORDER BY installed_rank;'
db < docs/database/b28_row_counts.sql > "$private/after-baseline.counts"
diff -u "$private/restored.counts" "$private/after-baseline.counts"
```

Xác minh các bước trên trước lần mở ứng dụng đầu tiên. Các initializer của EduShare có thể thêm khoa, ngành, vai trò và quyền khi còn thiếu. Worker tài liệu và lịch dọn token có thể ghi dữ liệu sau khi ứng dụng chạy. Trong lab, số khoa tăng từ 1 lên 4 do dữ liệu khởi tạo. Luôn đối chiếu bản restore khi backend còn dừng. Lệnh sau dành cho lần chạy đã được phép sau khi xử lý rủi ro ở mục 6.

```bash
"${dc[@]}" up -d --no-build --wait --wait-timeout 540
"${dc[@]}" ps
"${dc[@]}" exec -T backend wget -qO- http://127.0.0.1:8080/edushare/actuator/health/liveness
"${dc[@]}" exec -T backend wget -qO- http://127.0.0.1:8080/edushare/actuator/health/readiness
"${dc[@]}" exec -T clamav clamdcheck.sh
"${dc[@]}" exec -T gotenberg curl -fsS http://127.0.0.1:3000/health
curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:8088/api/academic/faculties
docker stats --no-stream $("${dc[@]}" ps -q)
"${dc[@]}" exec -T clamav cat /sys/fs/cgroup/memory.events
df -h /opt/edushare
```

Thay cổng curl nếu đổi `WEB_PORT`. Dừng bằng `"${dc[@]}" stop`. Mở lại với cùng tên project, env và volume bằng lệnh `up` ở trên. Giữ bản sao ngoài EC2 và xác minh phục hồi định kỳ. Để nâng cấp sau B28, kiểm tra các migration đã duyệt cùng phiên bản ứng dụng trong thư mục verified, backup, dừng dịch vụ ghi và chạy `fw info`, `fw validate`, `fw migrate` theo kế hoạch đã duyệt. Bản triển khai này chưa có V29. Cấm dùng `clean`, xóa hay prune volume trong quy trình.

## 5. Kiểm thử và tài nguyên

Thử trên Docker Desktop 29.1.2 Linux/amd64, Compose 2.40.3. Năm container cùng giới hạn CPU 0–1 bằng override tạm trong lab. Host thực có 16 CPU, 9,53 GiB. Giới hạn RAM theo container, chưa mô phỏng giới hạn tổng RAM của kernel Ubuntu trên EC2. Số đo sau khởi động và thử tệp nhỏ, đỉnh cgroup bao gồm cache và các đỉnh không nhất thiết đồng thời.

| Dịch vụ | CPU tối đa | RAM tối đa MiB | docker stats MiB | memory.peak MiB |
|---|---:|---:|---:|---:|
| Backend | 0,85 | 800 | 573,2 | 577,9 |
| Frontend | 0,15 | 64 | 3,4 | 5,6 |
| MySQL | 0,55 | 512 | 198,2 | 219,1 |
| ClamAV | 0,70 | 1.536 | 988,3 | 1.536 |
| Gotenberg | 0,50 | 416 | 93,5 | 126,0 |

Tổng hạn mức RAM 3.328 MiB, dư lý thuyết 768 MiB trên máy 4 GiB cho hệ điều hành, Docker, proxy và phần khác. Hạn mức CPU cộng lại 2,75 để mỗi dịch vụ tận dụng lúc dịch vụ khác nhàn. Khi đồng thời bận, máy chỉ có 2 vCPU để chia sẻ. Flyway tạm 512 MiB, 0,75 CPU, chỉ chạy bảo trì khi dừng ứng dụng. Log local quay vòng 3 file × 10 MiB mỗi container. JVM heap 400 MiB, SerialGC, pool DB 5 kết nối. MySQL giới hạn 25 kết nối, buffer pool 96 MiB, tắt performance schema để tiết kiệm RAM, giảm khả năng phân tích hiệu năng.

**Nguy cơ OOM cao với ClamAV.** Lần đầu giới hạn 1.408 MiB đã chạm trần và dùng khoảng 4 MiB swap. Lần cuối tắt swap riêng cho ClamAV, nạp chữ ký tuần tự và giới hạn 2 thread. Vẫn chạm 1.536 MiB với `memory.events max=1319`, `oom=0`, `oom_kill=0`. Số max là số lần gặp ngưỡng, không phải số lần bị kill. FreshClam vẫn kiểm tra chữ ký mới. Khi nạp tuần tự, quét có thể phải chờ. Máy 4 GB chỉ phù hợp thử tải nhẹ. Nếu phát sinh restart, lỗi cấp RAM hoặc timeout, dừng mở rộng tải và tăng RAM lên ít nhất 8 GiB hoặc tách dịch vụ quét. [Hướng dẫn RAM ClamAV](https://docs.clamav.net/manual/Installing/Docker.html)

**Gotenberg** chỉ dùng LibreOffice. Giới hạn hàng đợi 1, bộ nhớ tiến trình chuyển đổi 270 MB, tự đóng sau 60 giây nhàn. File Office lớn có thể nhận HTTP 422 hoặc làm container hết RAM. Giới hạn request 28 MB để chứa multipart đầu vào của backend 25 MiB/file. Tắt downloadFrom, webhook, các route và stage PDF không dùng, chặn tải tài nguyên ngoài của LibreOffice. Cần thử thêm Office nhiều ảnh khi ClamAV nạp chữ ký và MySQL có tải. [Cấu hình Gotenberg](https://gotenberg.dev/docs/configuration)

**Kết quả thực tế**

- Cả ba bộ Compose local, deploy, EC2 qua `config --quiet` với cấu hình thử. Tất cả image EC2 có digest, không có build. Chỉ Nginx publish cổng loopback. MySQL giới hạn TLS qua TCP và chỉ có mạng nội bộ. Đã xác minh quyền DML.
- Dump tổng hợp từ MySQL 8.4.11, restore 8.4.13. Lần đầu client tạo mẫu dùng sai charset. Đã thử lại trên volume khác với `utf8mb4` tường minh, đối chiếu byte UTF-8 trước và sau nhập, 50 bảng, 459 cột, audit và dấu kiểm DDL khớp với B28 dựng độc lập. Sau khi thay container MySQL, giữ nguyên cả 50 số đếm, bản ghi thử và lịch sử.
- Flyway CLI 12.4.0 qua baseline, validate, migrate lặp trên bản restore. Bản chọn 12.11.0 đã chạy riêng trên schema B28 có dữ liệu giả và chưa có lịch sử. Cả hai ghi `28 BASELINE 1`, validate đạt, migrate không có thay đổi. Với 12.11.0 đã đối chiếu 50 số đếm trước/sau. Thư viện Flyway trong app vẫn theo POM.
- Cả 5 healthy. Liveness/readiness UP. SPA và 2 đường API trả 200 với nội dung tương ứng trùng nhau. ClamAV quét văn bản tổng hợp sạch, Gotenberg trả PDF từ RTF. Không ghi nhận OOM kill trong đợt thử. Chưa kiểm chứng dump thật, tải cao, AWS, tên miền, HTTPS bên ngoài, OAuth, SMTP, AI hoặc bucket thật.
- Đã kiểm tra cú pháp 9 khối Bash, chạy lệnh băm DDL trên bản restore và đối chiếu nội dung 8 file trong tar. Đã dừng lab. Hai volume thử `edu51-8359b1a-mysql` (mẫu lỗi charset) và `edu51b-8359b1a-mysql` (mẫu đã kiểm chứng) vẫn còn trên Docker Desktop. File môi trường thử nằm ở `%TEMP%\edu51-8359b1a`, chỉ dành cho dữ liệu tổng hợp.

## 6. Quét image và rủi ro còn mở

Quét trực tiếp trên các digest bằng Trivy 0.77.0, CVE DB 18/12/2026 07:06:25 UTC, `image --scanners vuln --severity HIGH,CRITICAL --exit-code 10`. Tất cả tám lượt so sánh trả mã 10 do phát hiện. Số lượt tính theo gói và vị trí Trivy phát hiện trong image. Danh sách 202 mục của bốn image đã chọn nằm trong [CSV đã lọc](ec2-image-findings.csv). Cột fixed trống nghĩa là Trivy chưa cung cấp phiên bản vá cho mục đó.

| Image | Cũ → chọn | HIGH cũ → mới | CRITICAL cũ → mới | ID khác nhau bản chọn |
|---|---|---:|---:|---:|
| MySQL | 8.4.11 → 8.4.13 | 133 → 38 | 2 → 2 | 40 |
| ClamAV | 1.4.7 → 1.5.5 | 3 → 3 | 0 → 0 | 1 |
| Gotenberg LibreOffice | 9.15.0 → 9.16.0 | 96 → 96 | 1 → 1 | 44 |
| Flyway CLI bảo trì | 12.4.0 → 12.11.0 | 89 → 60 | 2 → 2 | 27 |

- MySQL giảm 95 HIGH. Hai CRITICAL còn ở certifi đi kèm mysqlsh (CVE-2026-144304) và Go stdlib trong gosu (CVE-2025-68121). Trivy nêu certifi 2026.10.18 và Go 1.24.13/1.25.7. Không public DB. Cần image chính thức đã cập nhật cả công cụ đi kèm.
- ClamAV có CVE-2026-124747 ở BusyBox, busybox-binsh và ssl_client. Trivy nêu 1.38.0-r12, bản đóng gói r9. Chưa có cải thiện số mục qua hai tag thử. Theo dõi bản đóng gói lại của nhà cung cấp.
- Gotenberg vẫn còn CRITICAL CVE-2026-6653 ở libxml2. Chưa có FixedVersion cho bản Debian đang dùng. Hai HIGH của Go x/net có mốc 0.64.0. Tắt các luồng tải URL và chức năng không cần giúp giới hạn tiếp xúc, chưa khắc phục lỗi xử lý tệp. [Theo dõi Debian](https://security-tracker.debian.org/tracker/CVE-2026-6653)
- CLI Flyway giảm 29 HIGH. CVE-2026-75595 xuất hiện 2 lần ở netty-handler 4.2.14 và 4.2.15, mốc vá 4.2.17.Final. Chỉ chạy tạm trên mạng database với migration được duyệt. Không bật CLI thường trực.
- Đây là phát hiện theo thành phần, chưa kiểm chứng khả năng khai thác trong cấu hình thực. Không tự thay thư viện trong container lúc chạy và không đặt ngoại lệ. Cần quét lại digest được nhà cung cấp vá, thử lại tương thích, xử lý các phát hiện theo chính sách bảo mật trước khi dùng dữ liệu thật. Các lần quét phụ trợ ở đây thuộc kiểm tra local. Workflow hiện tại kiểm soát hai image ứng dụng. Chưa có CD.

## 7. Điều kiện nghiệm thu 5.1

- [x] Xác minh cặp digest GHCR, khởi động độc lập năm dịch vụ, kiểm thử phục hồi bằng dữ liệu tổng hợp, mốc B28 thủ công và volume.
- [ ] Xử lý các phát hiện bảo mật còn mở theo chính sách dự án. Đo tải đồng thời và đỉnh RAM trên máy có giới hạn tổng 4 GB, thử thêm nhiều chu kỳ cập nhật chữ ký và tài liệu lớn.
- [ ] Chủ dự án kiểm tra backup nguồn, dung lượng, đối chiếu trên EC2, xác nhận bảo toàn dữ liệu, mốc 28 và kho tệp. Kiểm tra HTTPS, cookie Secure, WSS và các tích hợp thật trước khi mở truy cập.
