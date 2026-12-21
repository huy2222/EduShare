# Rà soát Responsive UI của EduShare

Đã kiểm tra 57 URL và trạng thái điều hướng trên Chromium với API giả lập. Trong lượt cuối, không phát hiện trang trống, lỗi JavaScript chưa xử lý, tràn ngang toàn trang hoặc va chạm giữa các nhóm chính trên header theo phép đo tự động. Các thanh tab và bảng rộng vẫn cho phép cuộn cục bộ.

## Phân loại trước khi sửa

| Mức độ | Giao diện và vấn đề | Xử lý |
| --- | --- | --- |
| Đã đáp ứng tốt trong phạm vi quan sát | Điều khoản, quyền riêng tư, khôi phục mật khẩu, bố cục thư viện và các tab kiểm duyệt | Giữ bố cục riêng, áp dụng các cải tiến dùng chung |
| Đã responsive, cần cải thiện | Header, tìm kiếm, đăng nhập, đăng ký, OTP, tải lên, bộ lọc, phân trang, toast, bảng quản trị | Tăng vùng chạm trên các điều khiển chính, rút gọn gợi ý, cho phép xuống dòng, điều chỉnh khoảng cách và cuộn |
| Hỗ trợ chưa đầy đủ | Hồ sơ, bài viết, yêu thích, chat, trang chi tiết môn học và tài liệu, trình soạn bài và quiz | Sửa chiều rộng tối thiểu của grid, bố trí lại nội dung, giới hạn chiều cao theo viewport, đưa lựa chọn hội thoại vào menu |
| Thiếu cách hiển thị riêng trên màn hình nhỏ | Hai bảng Quiz của tôi, điều hướng quản trị ở cuối trang, hộp xác nhận nộp bài ngoài màn hình | Dùng thẻ có nhãn ở ≤820px, ngăn kéo ở ≤960px và hộp thoại gốc của trình duyệt |

Ở 390px, khung soạn bài từng đẩy chiều rộng hồ sơ đến 683px với tên dài. Ở 912px, phần tài khoản có thể lấn điều hướng. Ở 320px, thẻ quiz liên quan khiến trang môn học và tài liệu tràn lần lượt 22px và 47px trong lần kiểm tra giữa quá trình sửa. Hộp xác nhận nộp bài từng xuất hiện ở vị trí dọc 1000px trên màn hình cao 568px.

## Phạm vi

- **Dùng chung** gồm HomeHeader, PortalFooter, LibraryLayout, PersonalLibraryLayout, điều hướng quản trị, ô tìm kiếm, tài khoản, thông báo, ChatDock, thẻ tài liệu và môn học, bộ lọc, skeleton, phân trang, FormField, OTP, toast, hộp thoại báo cáo, liên kết tài khoản và hết phiên.
- **Công khai và xác thực** gồm trang chủ, khám phá, danh sách và chi tiết môn học, đọc tài liệu, đăng nhập, đăng ký, quên mật khẩu, nhập OTP, đặt lại mật khẩu, điều khoản và quyền riêng tư.
- **Cộng đồng và cá nhân** gồm bảng tin, chi tiết và quản lý bài viết, bạn bè, tin nhắn, hồ sơ cá nhân và công khai, sửa hồ sơ, tải lên, tài liệu của tôi, chi tiết và chỉnh sửa tài liệu, yêu thích và lịch sử tải.
- **Trắc nghiệm** gồm kho quiz, chi tiết, tạo, chỉnh sửa, làm bài, kết quả, bộ đã tạo và lịch sử làm bài.
- **Quản trị** gồm tổng quan, tài liệu và bài viết với danh sách, chi tiết, kiểm duyệt, báo cáo, người dùng, khoa và ngành, môn học, phân quyền và thông báo. Đã mở thêm đường dẫn chuyển hướng và đường dẫn không khớp.

## Kết quả theo thiết bị

Mỗi cấu hình dưới đây đều chạy cùng 57 trường hợp. Các trường hợp gồm đường dẫn có tham số và chuyển hướng, có thể cùng hiển thị một trang.

| Nhóm | Chiều rộng kiểm tra (px) | Tràn ngang toàn trang |
| --- | --- | --- |
| Mobile nhỏ | 320 | 0 |
| Mobile phổ thông | 375, 390, 430 | 0 |
| Mobile lớn | 480, 667 | 0 |
| Tablet | 768, 844 | 0 |
| Laptop | 1024, 1280 | 0 |
| Desktop | 1440, 1920 | 0 |

Đã chạy 1024px với cả cấu hình cảm ứng và chuột. Hai kích thước ngang 667×375 và 844×390 kiểm tra chiều cao hạn chế. Phép đo đối chiếu chiều rộng nội dung với viewport, vị trí phần tử và vùng cuộn. Đã xem ảnh đại diện và kiểm thử tương tác riêng.

- Ở 320, 390, 667, 768 và 1024px đã thử menu chính, tài khoản, chuông, chat, ngăn kéo hoặc thu gọn sidebar, mở xác nhận xóa hội thoại, soạn bài và đính kèm, báo cáo tài liệu và đổi tab quiz.
- Ở 320, 667, 768 và 1280px đã thử tìm kiếm, skeleton, lỗi và thử lại, kết quả rỗng, xác nhận mật khẩu sai, tên tệp dài, gửi tệp giả lập thành công, mở và đóng xác nhận nộp quiz và hộp thoại thêm khoa.
- Bảng tài liệu quản trị ở 320, 768, 1280 và 1440px hiển thị đủ cả hai nút thao tác sau khi cuộn đến cột cuối. Trang vẫn ở vị trí ngang 0px.
- Đã thử riêng tên, tên môn và tiêu đề dài không có khoảng trắng. Các nút chính trên màn hình nhỏ được ưu tiên vùng chạm 44px. Các bộ lọc và tab dài có thể cuộn trong khu vực riêng.
- `npm run build`, `npm run lint`, `git diff --check` đều đạt. Vitest đạt 200/200 bài kiểm thử trong 42 tệp. Vite cảnh báo gói JS chính 870,90 kB sau khi thu gọn, 228,44 kB gzip.

<details>
<summary>Danh sách 57 URL đã chạy trong cả hai cấu hình Chromium</summary>

- `/`
- `/explore`
- `/subjects`
- `/subjects/1`
- `/documents/1`
- `/login`
- `/register`
- `/forgot-password`
- `/reset-password/otp?email=student.long@example.com`
- `/reset-password?email=student.long@example.com`
- `/terms`
- `/privacy`
- `/feed`
- `/posts/1`
- `/friends`
- `/messages`
- `/upload`
- `/profile`
- `/profile/edit`
- `/users/1`
- `/feed/profile/anh`
- `/my-posts`
- `/my-documents`
- `/my-documents/1`
- `/my-documents/1/edit`
- `/downloads`
- `/favorites`
- `/quizzes`
- `/quizzes/new`
- `/quizzes/1`
- `/quizzes/1/edit`
- `/quizzes/1/play?attemptId=1`
- `/quizzes/attempts/1`
- `/my-quizzes`
- `/admin`
- `/admin/documents`
- `/admin/documents/1`
- `/admin/documents/1/review`
- `/admin/posts`
- `/admin/posts/1`
- `/admin/posts/1/review`
- `/admin/reports`
- `/admin/users`
- `/admin/faculties`
- `/admin/subjects`
- `/admin/access`
- `/admin/notifications`
- `/messages?c=1`
- `/messages?new=1`
- `/explore?page=5`
- `/feed?view=manage-posts`
- `/settings`
- `/my-posts/1`
- `/notifications`
- `/admin/moderation`
- `/admin/postModeration`
- `/unknown`

</details>

## Ảnh kiểm thử

[Hồ sơ trước](../output/responsive/before-profile.png) · [Hồ sơ sau](../output/responsive/final-profile-390.png) · [Điều hướng](../output/responsive/final-menu-390.png) · [Quiz dạng thẻ](../output/responsive/final-quiz-cards-390.png) · [Xác nhận nộp](../output/responsive/state-quiz-320.png) · [Báo cáo](../output/responsive/final-report-320.png) · [Tải lên khi xoay ngang](../output/responsive/state-upload-667.png) · [Chat](../output/responsive/final-messages-c-1-1024.png) · [Ngăn kéo quản trị](../output/responsive/final-admin-drawer-768.png) · [Bảng tin desktop](../output/responsive/final-feed-1440.png)

## Tệp mã nguồn thay đổi

Các đường dẫn dưới đây tính từ `frontend/`.

- `index.html`, `src/hooks/useMediaQuery.js` (mới).
- Trong `src/pages/` gồm `AdminLayout.jsx`, `ExplorePage.jsx`, `HomePage.jsx`, `LoginPage.jsx`, `MessagesPage.jsx`, `MyQuizzesPage.jsx`, `QuizEditorPage.jsx`, `QuizPlayPage.jsx`, `RegisterPage.jsx`, `UploadPage.jsx`, `HomeHeader.test.jsx` (mới) và `QuizPages.test.jsx`.
- Trong `src/styles/` gồm `admin.css`, `chat.css`, `document-detail.css`, `feed.css`, `global.css`, `home.css`, `library.css`, `personal-library.css`, `public-profile.css`, `quiz.css`, `report-modal.css`, `session-expired.css`, `social.css`, `toast.css`, `upload.css` và `utex-overrides.css`.

## Giới hạn

Chromium chạy bản Vite trong bộ nhớ với dữ liệu mẫu và chặn tài nguyên ngoài, nên phông chữ có thể dùng bản dự phòng. Chưa xác minh bằng Safari, Firefox, thiết bị vật lý, bàn phím ảo thực, Google OAuth, nội dung PDF thực hoặc backend đang hoạt động. Các thao tác mở hộp xác nhận không thực hiện xóa dữ liệu. Kết quả đo tự động không xác nhận mọi trạng thái của từng hộp thoại hoặc mọi trường hợp chồng lấn. Không thay đổi API, phân quyền, dữ liệu hoặc cài thêm thư viện.
