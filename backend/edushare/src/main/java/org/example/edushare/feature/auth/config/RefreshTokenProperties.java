package org.example.edushare.feature.auth.config;

import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;

@Getter
@Setter
@ConfigurationProperties(prefix = "app.security.refresh-token")
public class RefreshTokenProperties {
    private Duration lifetime = Duration.ofDays(7);
    private Duration retention = Duration.ofDays(30);
    private String cookieName = "refresh_token";
    private String cookiePath = "/";
    private String cookieDomain;
    private String sameSite = "Lax";
    private boolean secure = true;
}
