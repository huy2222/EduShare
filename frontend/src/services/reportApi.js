import { apiPostJson } from './apiClient'

export const REPORT_TARGET_LABELS = {
  DOCUMENT: 'tài liệu',
  POST: 'bài viết',
  COMMENT: 'bình luận',
  POST_COMMENT: 'bình luận bài viết',
  QUIZ: 'bộ quiz',
}

export const REPORT_REASONS = [
  {
    value: 'INCORRECT_INFORMATION',
    label: 'Thông tin sai lệch',
    hint: 'Kiến thức, đáp án hoặc nội dung không chính xác.',
  },
  {
    value: 'WRONG_CATEGORY',
    label: 'Sai môn học / phân loại',
    hint: 'Gắn nhầm khoa, ngành, môn học, học kỳ hoặc loại tài liệu.',
  },
  {
    value: 'COPYRIGHT_INFRINGEMENT',
    label: 'Vi phạm bản quyền',
    hint: 'Sao chép, đăng lại nội dung có bản quyền khi chưa được phép.',
  },
  {
    value: 'INAPPROPRIATE_CONTENT',
    label: 'Nội dung không phù hợp',
    hint: 'Ngôn từ xúc phạm, công kích hoặc nội dung phản cảm.',
  },
  {
    value: 'SPAM_OR_DUPLICATE',
    label: 'Spam hoặc trùng lặp',
    hint: 'Quảng cáo, nội dung rác hoặc đăng trùng lặp nhiều lần.',
  },
  {
    value: 'CORRUPTED_FILE',
    label: 'Tệp lỗi / không đọc được',
    hint: 'Tệp bị hỏng, thiếu trang hoặc mờ không thể xem.',
  },
  {
    value: 'OTHER',
    label: 'Lý do khác',
    hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
  },
]

export const REPORT_REASONS_BY_TYPE = {
  DOCUMENT: [
    {
      value: 'INCORRECT_INFORMATION',
      label: 'Thông tin / kiến thức sai lệch',
      hint: 'Nội dung học thuật, lời giải hoặc đáp án trong tài liệu bị sai.',
    },
    {
      value: 'WRONG_CATEGORY',
      label: 'Sai môn học / phân loại',
      hint: 'Gắn nhầm khoa, ngành, môn học, học kỳ hoặc loại tài liệu.',
    },
    {
      value: 'COPYRIGHT_INFRINGEMENT',
      label: 'Vi phạm bản quyền',
      hint: 'Sao chép, đăng lại tài liệu có bản quyền khi chưa được phép.',
    },
    {
      value: 'CORRUPTED_FILE',
      label: 'Tệp lỗi / không đọc được',
      hint: 'Tệp bị hỏng, thiếu trang, sai định dạng hoặc quá mờ.',
    },
    {
      value: 'SPAM_OR_DUPLICATE',
      label: 'Tài liệu trùng lặp / spam',
      hint: 'Đăng trùng với tài liệu đã có hoặc chứa nội dung quảng cáo.',
    },
    {
      value: 'INAPPROPRIATE_CONTENT',
      label: 'Nội dung không phù hợp',
      hint: 'Chứa thông tin nhạy cảm, phản cảm hoặc không liên quan học tập.',
    },
    {
      value: 'OTHER',
      label: 'Lý do khác',
      hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
    },
  ],
  POST: [
    {
      value: 'INAPPROPRIATE_CONTENT',
      label: 'Nội dung không phù hợp / xúc phạm',
      hint: 'Bài viết dùng từ ngữ công kích, phản cảm hoặc không phù hợp cộng đồng.',
    },
    {
      value: 'SPAM_OR_DUPLICATE',
      label: 'Spam / quảng cáo',
      hint: 'Quảng cáo, lôi kéo hoặc đăng lặp lại nhiều lần gây phiền.',
    },
    {
      value: 'INCORRECT_INFORMATION',
      label: 'Thông tin sai sự thật / gây hiểu nhầm',
      hint: 'Thông báo học vụ, lịch thi hoặc thông tin chia sẻ không đúng thực tế.',
    },
    {
      value: 'COPYRIGHT_INFRINGEMENT',
      label: 'Sao chép / vi phạm bản quyền',
      hint: 'Chia sẻ nội dung hoặc tài nguyên thuộc quyền sở hữu của người khác trái phép.',
    },
    {
      value: 'OTHER',
      label: 'Lý do khác',
      hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
    },
  ],
  COMMENT: [
    {
      value: 'INAPPROPRIATE_CONTENT',
      label: 'Ngôn từ xúc phạm / công kích',
      hint: 'Bình luận chửi bới, quấy rối hoặc xúc phạm người khác.',
    },
    {
      value: 'SPAM_OR_DUPLICATE',
      label: 'Spam / bình luận rác',
      hint: 'Chứa liên kết quảng cáo, nội dung rác hoặc lặp lại vô nghĩa.',
    },
    {
      value: 'INCORRECT_INFORMATION',
      label: 'Thông tin sai lệch / gây hiểu nhầm',
      hint: 'Hướng dẫn hoặc góp ý sai làm người đọc hiểu nhầm.',
    },
    {
      value: 'OTHER',
      label: 'Lý do khác',
      hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
    },
  ],
  POST_COMMENT: [
    {
      value: 'INAPPROPRIATE_CONTENT',
      label: 'Ngôn từ xúc phạm / công kích',
      hint: 'Bình luận chửi bới, quấy rối hoặc xúc phạm người khác.',
    },
    {
      value: 'SPAM_OR_DUPLICATE',
      label: 'Spam / bình luận rác',
      hint: 'Chứa liên kết quảng cáo, nội dung rác hoặc lặp lại vô nghĩa.',
    },
    {
      value: 'INCORRECT_INFORMATION',
      label: 'Thông tin sai lệch / gây hiểu nhầm',
      hint: 'Hướng dẫn hoặc góp ý sai làm người đọc hiểu nhầm.',
    },
    {
      value: 'OTHER',
      label: 'Lý do khác',
      hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
    },
  ],
  QUIZ: [
    {
      value: 'INCORRECT_INFORMATION',
      label: 'Sai đáp án / kiến thức',
      hint: 'Câu hỏi hoặc đáp án đúng/giải thích trong bộ quiz bị sai kiến thức.',
    },
    {
      value: 'WRONG_CATEGORY',
      label: 'Sai môn học / độ khó',
      hint: 'Gắn nhầm môn học, tài liệu nguồn hoặc mức độ khó.',
    },
    {
      value: 'INAPPROPRIATE_CONTENT',
      label: 'Nội dung không phù hợp / xúc phạm',
      hint: 'Câu hỏi hoặc hình ảnh minh họa chứa nội dung phản cảm, công kích.',
    },
    {
      value: 'SPAM_OR_DUPLICATE',
      label: 'Spam hoặc trùng lặp',
      hint: 'Bộ quiz rác, nội dung vô nghĩa hoặc tạo trùng lặp nhiều lần.',
    },
    {
      value: 'COPYRIGHT_INFRINGEMENT',
      label: 'Vi phạm bản quyền',
      hint: 'Sao chép nguyên văn bộ đề có bản quyền khi chưa được phép.',
    },
    {
      value: 'OTHER',
      label: 'Lý do khác',
      hint: 'Nhập mô tả cụ thể để quản trị viên dễ kiểm tra.',
    },
  ],
}

export const REPORT_PLACEHOLDERS_BY_TYPE = {
  DOCUMENT: 'Ví dụ: Trang 5 sai công thức, gắn nhầm môn học hoặc tệp bị thiếu trang…',
  POST: 'Ví dụ: Bài viết quảng cáo bán hàng hoặc chứa thông tin sai về lịch thi…',
  COMMENT: 'Ví dụ: Bình luận dùng lời lẽ công kích cá nhân hoặc gắn liên kết spam…',
  POST_COMMENT: 'Ví dụ: Bình luận dùng lời lẽ công kích cá nhân hoặc gắn liên kết spam…',
  QUIZ: 'Ví dụ: Câu số 3 chọn sai đáp án đúng hoặc ảnh minh họa không phù hợp…',
}

export const REPORT_REASON_LABELS = Object.fromEntries(
  REPORT_REASONS.map((item) => [item.value, item.label]),
)

export function submitReport({ targetType, targetId, reason, description }) {
  return apiPostJson('/reports', {
    targetType,
    targetId,
    reason,
    description: description?.trim() || null,
  })
}
