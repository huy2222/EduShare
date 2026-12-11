package org.example.edushare.feature.post;

import org.example.edushare.feature.academic.entity.Subject;
import org.example.edushare.feature.document.entity.*;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.assertThat;

class PostAttachmentSnapshotTest {
    @Test
    void scanPromotionAndPreviewDoNotInvalidateContentButFileChangeDoes() {
        var version = DocumentVersion.builder().id("version-1").title("Tài liệu")
                .subject(Subject.builder().id("subject-1").build())
                .documentType(DocumentType.OTHER).fileType(FileType.PDF)
                .fileUrl("quarantine/a.pdf").fileName("a.pdf").fileSize(42L)
                .scanStatus(ScanStatus.PENDING).build();
        String before = PostAttachmentSnapshot.fingerprint(version);
        version.setFileUrl("documents/a.pdf");
        version.setScanStatus(ScanStatus.CLEAN);
        version.setPreviewFileUrl("previews/a.pdf");
        assertThat(PostAttachmentSnapshot.fingerprint(version)).isEqualTo(before);
        version.setTitle("Tài liệu đã sửa");
        assertThat(PostAttachmentSnapshot.fingerprint(version)).isNotEqualTo(before);
    }
}
