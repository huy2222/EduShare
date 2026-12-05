package org.example.edushare.feature.aimoderation.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import org.example.edushare.feature.post.entity.PostVersion;
import org.junit.jupiter.api.Test;

class ModerationSnapshotServiceTest {
    @Test void changesOnlyWhenModeratedPostContentChanges() {
        PostVersion post = mock(PostVersion.class);
        when(post.getId()).thenReturn("version");
        when(post.getContent()).thenReturn("original", "original", "edited");
        when(post.getDocuments()).thenReturn(List.of());
        ModerationSnapshotService snapshots = new ModerationSnapshotService();
        String beforeDecision = snapshots.post(post);
        String afterDecision = snapshots.post(post);
        String afterEdit = snapshots.post(post);
        assertEquals(beforeDecision, afterDecision);
        assertNotEquals(afterDecision, afterEdit);
        verify(post, never()).getUpdatedAt();
    }
}
