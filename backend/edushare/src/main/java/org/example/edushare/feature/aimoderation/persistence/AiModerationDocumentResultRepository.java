package org.example.edushare.feature.aimoderation.persistence;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AiModerationDocumentResultRepository extends JpaRepository<AiModerationDocumentResult, String> {
    List<AiModerationDocumentResult> findByReportId(String reportId);
    void deleteByReportId(String reportId);
}
