package org.example.edushare.feature.user.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.user.entity.MessagePermission;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ProfileUpdateRequest {
    @NotBlank(message = "Họ và tên không được để trống.")
    @Size(max = 100, message = "Họ và tên không được vượt quá 100 ký tự.")
    private String fullName;

    @Size(max = 20, message = "Số điện thoại không được vượt quá 20 ký tự.")
    private String phone;

    @Size(max = 1000, message = "Giới thiệu bản thân không được vượt quá 1000 ký tự.")
    private String bio;

    private String facultyId;
    private String majorId;

    @Size(max = 50, message = "Khóa / niên khóa không được vượt quá 50 ký tự.")
    private String cohort;

    private Boolean showEmailPublic;
    private Boolean showPhonePublic;
    private MessagePermission messagePermission;

    public ProfileUpdateRequest(String fullName, String phone, String bio, String facultyId, String majorId) {
        this.fullName = fullName;
        this.phone = phone;
        this.bio = bio;
        this.facultyId = facultyId;
        this.majorId = majorId;
    }
}
