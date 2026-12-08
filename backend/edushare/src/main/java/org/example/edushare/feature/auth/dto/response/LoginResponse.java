package org.example.edushare.feature.auth.dto.response;

import com.fasterxml.jackson.annotation.JsonIgnore;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.ToString;
import lombok.experimental.FieldDefaults;
import org.example.edushare.feature.user.dto.response.UserResponse;

import java.time.Instant;

@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
@FieldDefaults(level = lombok.AccessLevel.PRIVATE)
public class LoginResponse {
    @JsonIgnore
    @ToString.Exclude
    String token;
    boolean authenticated;
    UserResponse user;
    Instant accessExpiresAt;
}
