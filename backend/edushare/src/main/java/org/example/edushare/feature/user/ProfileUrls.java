package org.example.edushare.feature.user;

import org.example.edushare.feature.user.entity.Profile;
import org.example.edushare.feature.user.entity.User;
import org.springframework.util.StringUtils;

public final class ProfileUrls {

    private ProfileUrls() {
    }

    public static String avatarUrl(User user) {
        if (user == null || user.getId() == null) {
            return null;
        }
        Profile profile = user.getProfile();
        if (profile == null || !StringUtils.hasText(profile.getAvatarObjectKey())) {
            return null;
        }
        return "/api/users/" + user.getId() + "/avatar?v="
                + Integer.toUnsignedString(profile.getAvatarObjectKey().hashCode());
    }

    public static String coverUrl(User user) {
        if (user == null || user.getId() == null) {
            return null;
        }
        Profile profile = user.getProfile();
        if (profile == null || !StringUtils.hasText(profile.getCoverObjectKey())) {
            return null;
        }
        return "/api/users/" + user.getId() + "/cover?v="
                + Integer.toUnsignedString(profile.getCoverObjectKey().hashCode());
    }
}
