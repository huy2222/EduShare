package org.example.edushare.feature.user.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.user.entity.MessagePermission;

import java.time.LocalDateTime;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ProfileResponse {
    private String id;
    private String userId;
    private String fullName;
    private String email;
    private String phone;
    private String bio;
    private String cohort;
    private String facultyId;
    private String facultyName;
    private String majorId;
    private String majorName;
    private String avatarUrl;
    private String coverUrl;
    private boolean showEmailPublic;
    private boolean showPhonePublic;
    private MessagePermission messagePermission;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
}
