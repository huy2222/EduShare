package org.example.edushare.feature.post;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public final class PostImageUrls {
    private static final Pattern PREVIEW_PATH = Pattern.compile(
            "^/(?:edushare/)?api/(?:v1/)*(posts/images/[^/]+/preview)$");

    private PostImageUrls() {}

    public static String forUpload(String uploadReference) {
        return "/api/posts/images/" + uploadReference + "/preview";
    }

    public static String normalize(String imageUrl) {
        if (imageUrl == null) return null;
        Matcher matcher = PREVIEW_PATH.matcher(imageUrl);
        return matcher.matches() ? "/api/" + matcher.group(1) : imageUrl;
    }
}
