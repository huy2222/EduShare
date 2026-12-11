package org.example.edushare.common.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;

@Getter
public enum ErrorCode {
    UNCATEGORIED_EXCEPTION(9999, "Uncategorized error", HttpStatus.INTERNAL_SERVER_ERROR),
    INVALID_KEY(1000, "Invalid message key", HttpStatus.BAD_REQUEST),
    INVALID_REQUEST(1001, "Invalid request", HttpStatus.BAD_REQUEST),
    USER_EXISTED(1002, "User already exists", HttpStatus.BAD_REQUEST),
    USERNAME_INVALID(1003, "USERNAME must be at least {min} characters", HttpStatus.BAD_REQUEST),
    PASSWORD_INVALID(1004, "PASSWORD must be at least {min} characters", HttpStatus.BAD_REQUEST),
    USER_NOT_EXISTED(1005, "User not exists", HttpStatus.NOT_FOUND),
    UNAUTHENTICATED(1006, "Unauthenticated", HttpStatus.UNAUTHORIZED),
    UNAUTHORIZED(1007, "You do not have permission", HttpStatus.FORBIDDEN),
    INVALID_DOB(1008, "Invalid date of birth. User must be at least {min} years old.", HttpStatus.BAD_REQUEST),
    EMAIL_DELIVERY_FAILED(1009, "Unable to send verification email", HttpStatus.SERVICE_UNAVAILABLE),
    OTP_INVALID(1010, "Invalid verification code", HttpStatus.BAD_REQUEST),
    OTP_EXPIRED(1011, "Verification code has expired", HttpStatus.BAD_REQUEST),
    OTP_BLOCKED(1012, "Verification code is blocked", HttpStatus.TOO_MANY_REQUESTS),
    EMAIL_ALREADY_VERIFIED(1013, "Email is already verified", HttpStatus.CONFLICT),
    OTP_RESEND_TOO_SOON(1014, "Please wait before requesting another verification code", HttpStatus.TOO_MANY_REQUESTS),
    EMAIL_NOT_VERIFIED(1015, "Email has not been verified", HttpStatus.FORBIDDEN),
    ACCOUNT_DISABLED(1016, "Account is inactive or banned", HttpStatus.FORBIDDEN),
    PERMISSION_NOT_FOUND(1017, "Permission not found", HttpStatus.NOT_FOUND),
    PERMISSION_EXISTED(1018, "Permission already exists", HttpStatus.CONFLICT),
    ROLE_NOT_FOUND(1019, "Role not found", HttpStatus.NOT_FOUND),
    ROLE_EXISTED(1020, "Role already exists", HttpStatus.CONFLICT),
    OTP_ALREADY_VERIFIED(1021, "Verification code has already been used", HttpStatus.CONFLICT),
    OTP_RESEND_LIMIT_EXCEEDED(1022, "Verification code resend limit exceeded", HttpStatus.TOO_MANY_REQUESTS),
    ACCOUNT_LINK_REQUIRED(1023, "Vui lòng xác nhận mật khẩu để liên kết tài khoản Google.", HttpStatus.OK),
    GOOGLE_TOKEN_INVALID(1024, "Google ID token is invalid", HttpStatus.UNAUTHORIZED),
    GOOGLE_TOKEN_EXPIRED(1025, "Google ID token has expired", HttpStatus.UNAUTHORIZED),
    GOOGLE_TOKEN_AUDIENCE_INVALID(1026, "Google ID token audience is invalid", HttpStatus.UNAUTHORIZED),
    GOOGLE_EMAIL_NOT_VERIFIED(1027, "Google email has not been verified", HttpStatus.FORBIDDEN),
    GOOGLE_AUTH_NOT_CONFIGURED(1028, "Google authentication is not configured", HttpStatus.SERVICE_UNAVAILABLE),
    LINK_TOKEN_INVALID(1029, "Account link token is invalid", HttpStatus.UNAUTHORIZED),
    LINK_TOKEN_EXPIRED(1030, "Account link token has expired", HttpStatus.UNAUTHORIZED),
    INVALID_PASSWORD(1031, "Mật khẩu không chính xác.", HttpStatus.UNAUTHORIZED),
    GOOGLE_PROVIDER_ALREADY_LINKED(1032, "Google account is already linked", HttpStatus.CONFLICT),
    LOCAL_CREDENTIALS_REQUIRED(1033, "This account does not have a local password", HttpStatus.CONFLICT),
    GOOGLE_VERIFICATION_UNAVAILABLE(1034, "Google token verification is temporarily unavailable", HttpStatus.SERVICE_UNAVAILABLE),
    DOCUMENT_NOT_FOUND(1035, "Document not found", HttpStatus.NOT_FOUND),
    DOCUMENT_FILE_EMPTY(1036, "Document file must not be empty", HttpStatus.BAD_REQUEST),
    DOCUMENT_FILE_TYPE_UNSUPPORTED(1037, "Document file type is not supported", HttpStatus.BAD_REQUEST),
    FACULTY_NOT_FOUND(1038, "Faculty not found", HttpStatus.NOT_FOUND),
    MAJOR_NOT_FOUND(1039, "Major not found in the selected faculty", HttpStatus.NOT_FOUND),
    SUBJECT_NOT_FOUND(1040, "Subject not found in the selected major", HttpStatus.NOT_FOUND),
    DOCUMENT_VIRUS_DETECTED(1041, "The uploaded document contains malware", HttpStatus.BAD_REQUEST),
    DOCUMENT_SCAN_FAILED(1042, "The document could not be scanned", HttpStatus.SERVICE_UNAVAILABLE),
    DOCUMENT_NOT_CLEAN(1043, "Only clean documents can be approved", HttpStatus.FORBIDDEN),
    OTP_NOT_VERIFIED(1044, "OTP must be verified before resetting the password", HttpStatus.BAD_REQUEST),
    POST_EMPTY(1045, "Post must contain text, an image, or a document", HttpStatus.BAD_REQUEST),
    POST_CONTENT_TOO_LONG(1046, "Post content must not exceed 10000 characters", HttpStatus.BAD_REQUEST),
    POST_VISIBILITY_UNSUPPORTED(1047, "This post visibility is not available yet", HttpStatus.BAD_REQUEST),
    POST_IMAGE_UPLOAD_INVALID(1048, "Image upload is invalid, expired, or belongs to another user", HttpStatus.BAD_REQUEST),
    POST_IMAGE_INVALID(1049, "The uploaded file is not a valid image", HttpStatus.BAD_REQUEST),
    POST_IMAGE_TOO_LARGE(1050, "Image must not exceed 10 MB", HttpStatus.BAD_REQUEST),
    POST_ATTACHMENT_LIMIT_EXCEEDED(1051, "Post attachment limit exceeded", HttpStatus.BAD_REQUEST),
    POST_DOCUMENT_DUPLICATE(1052, "A document cannot be attached more than once", HttpStatus.BAD_REQUEST),
    POST_DOCUMENT_NOT_ATTACHABLE(1053, "This document is not available for attachment", HttpStatus.FORBIDDEN),
    POST_NOT_FOUND(1054, "Post not found", HttpStatus.NOT_FOUND),
    POST_NOT_PENDING(1055, "Post is no longer waiting for moderation", HttpStatus.CONFLICT),
    POST_REVIEW_INCOMPLETE(1056, "Review every required post component before approving", HttpStatus.CONFLICT),
    POST_REVIEW_STALE(1057, "Post or attached document changed during review", HttpStatus.CONFLICT),
    PROFILE_AVATAR_INVALID(1056, "Ảnh đại diện phải là tệp JPG, PNG hoặc WEBP hợp lệ.", HttpStatus.BAD_REQUEST),
    PROFILE_AVATAR_TOO_LARGE(1057, "Ảnh đại diện không được vượt quá 5 MB.", HttpStatus.BAD_REQUEST),
    PROFILE_AVATAR_NOT_FOUND(1058, "Ảnh đại diện chưa được cập nhật.", HttpStatus.NOT_FOUND),
    REPORT_NOT_FOUND(1059, "Báo cáo vi phạm không tồn tại.", HttpStatus.NOT_FOUND),
    REPORT_ALREADY_EXISTS(1060, "Bạn đã gửi báo cáo cho nội dung này và báo cáo đang chờ xử lý.", HttpStatus.CONFLICT),
    REPORT_SELF_FORBIDDEN(1061, "Bạn không thể tự báo cáo nội dung của chính mình.", HttpStatus.FORBIDDEN),
    REPORT_ALREADY_PROCESSED(1062, "Báo cáo này đã được xử lý trước đó.", HttpStatus.CONFLICT),
    REPORT_DESCRIPTION_REQUIRED(1063, "Vui lòng nhập mô tả chi tiết khi chọn lý do khác.", HttpStatus.BAD_REQUEST),
    COMMENT_NOT_FOUND(1064, "Bình luận không tồn tại hoặc đã bị ẩn.", HttpStatus.NOT_FOUND),
    QUIZ_NOT_FOUND(1065, "Không tìm thấy bộ quiz.", HttpStatus.NOT_FOUND),
    QUIZ_FORBIDDEN(1066, "Bạn không có quyền truy cập hoặc chỉnh sửa bộ quiz này.", HttpStatus.FORBIDDEN),
    QUIZ_INVALID_DATA(1067, "Dữ liệu bộ quiz không hợp lệ.", HttpStatus.BAD_REQUEST),
    QUIZ_EMPTY_QUESTIONS(1068, "Bộ quiz cần ít nhất 1 câu hỏi trước khi xuất bản.", HttpStatus.BAD_REQUEST),
    QUIZ_QUESTION_INVALID(1069, "Nội dung câu hỏi hoặc đáp án chưa hợp lệ.", HttpStatus.BAD_REQUEST),
    QUIZ_IMAGE_INVALID(1070, "Ảnh minh họa phải là tệp JPG, PNG hoặc WEBP hợp lệ.", HttpStatus.BAD_REQUEST),
    QUIZ_IMAGE_TOO_LARGE(1071, "Ảnh minh họa không được vượt quá 5 MB.", HttpStatus.BAD_REQUEST),
    QUIZ_IMAGE_UPLOAD_INVALID(1072, "Ảnh minh họa không tồn tại, đã hết hạn hoặc không thuộc về bạn.", HttpStatus.BAD_REQUEST),
    QUIZ_DOCUMENT_NOT_LINKABLE(1073, "Tài liệu liên kết chưa công khai hoặc không khả dụng.", HttpStatus.BAD_REQUEST),
    QUIZ_ATTEMPT_NOT_FOUND(1074, "Không tìm thấy lượt làm bài.", HttpStatus.NOT_FOUND),
    QUIZ_ATTEMPT_ALREADY_SUBMITTED(1075, "Lượt làm bài này đã được nộp.", HttpStatus.CONFLICT),
    QUIZ_ATTEMPT_MODE_UNSUPPORTED(1076, "Thao tác này chỉ hỗ trợ trong chế độ Ôn tập.", HttpStatus.BAD_REQUEST),
    QUIZ_NO_WRONG_QUESTIONS(1077, "Lượt làm bài này không có câu sai để làm lại.", HttpStatus.BAD_REQUEST),
    QUIZ_HIDDEN_BY_MODERATOR(1078, "Bộ quiz này đã bị quản trị viên ẩn do vi phạm và không thể chỉnh sửa hoặc tự xuất bản lại.", HttpStatus.FORBIDDEN),

    @Deprecated
    INVALID_OTP(1010, "Invalid verification code", HttpStatus.BAD_REQUEST),
    @Deprecated
    OTP_ATTEMPTS_EXCEEDED(1012, "Too many invalid verification attempts", HttpStatus.TOO_MANY_REQUESTS);
    private int code;
    private String message;
    private HttpStatusCode statusCode;

    ErrorCode(int code, String message, HttpStatusCode statusCode) {
        this.code = code;
        this.message = message;
        this.statusCode = statusCode;
    }
}
