package org.example.edushare.feature.auth.dto.response;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.example.edushare.feature.user.dto.response.UserResponse;

import java.time.Instant;

@Getter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@JsonInclude(JsonInclude.Include.NON_NULL)
public class AuthenticationResponse {
    @JsonIgnore
    private String token;
    private UserResponse user;
    private boolean authenticated;
    private boolean accountLinkRequired;
    private String linkToken;
    @Setter
    private Instant accessExpiresAt;

    public static AuthenticationResponse authenticated(String token) {
        return authenticated(token, null);
    }

    public static AuthenticationResponse authenticated(String token, UserResponse user) {
        return AuthenticationResponse.builder()
                .token(token)
                .user(user)
                .authenticated(true)
                .accountLinkRequired(false)
                .build();
    }

    public static AuthenticationResponse linkRequired(String linkToken) {
        return AuthenticationResponse.builder()
                .authenticated(false)
                .accountLinkRequired(true)
                .linkToken(linkToken)
                .build();
    }
}
