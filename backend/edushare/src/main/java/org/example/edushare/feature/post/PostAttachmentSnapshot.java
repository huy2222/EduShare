package org.example.edushare.feature.post;

import org.example.edushare.feature.document.entity.DocumentVersion;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Objects;
import java.util.stream.Collectors;

/** Fields that change the file or its moderation context; scan and preview jobs are excluded. */
public final class PostAttachmentSnapshot {
    private PostAttachmentSnapshot() {}

    public static String fingerprint(DocumentVersion version) {
        String value = Arrays.stream(new Object[] {version.getId(), version.getTitle(),
                version.getDescription(), version.getSubject().getId(), version.getDocumentType(),
                normalizedFileKey(version.getFileUrl()), version.getFileName(), version.getFileSize(),
                version.getFileType(), version.getSemester(), version.getAcademicYear()})
                .filter(Objects::nonNull).map(Object::toString).collect(Collectors.joining("|"));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException exception) {
            throw new IllegalStateException("SHA-256 unavailable", exception);
        }
    }

    private static String normalizedFileKey(String key) {
        return key != null && key.startsWith("quarantine/")
                ? "documents/" + key.substring("quarantine/".length()) : key;
    }
}
