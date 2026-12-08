package org.example.edushare.feature.aimoderation.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.util.UUID;
import lombok.Getter;
import lombok.Setter;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Risk;
import org.example.edushare.feature.aimoderation.domain.ModerationTypes.Status;

@Entity
@Table(name = "ai_moderation_document_results")
@Getter @Setter
public class AiModerationDocumentResult {
    @Id private String id;
    @Column(name = "report_id", nullable = false) private String reportId;
    @Column(name = "document_version_id", nullable = false) private String documentVersionId;
    @Column(name = "model_used", length = 100) private String modelUsed;
    @Column(name = "pdf_sha256", length = 64) private String pdfSha256;
    @Column(name = "pdf_pages") private Integer pdfPages;
    @Column(name = "sent_to_provider", nullable = false) private boolean sentToProvider;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Status status;
    @Enumerated(EnumType.STRING) @Column(name = "risk_level", nullable = false, length = 20) private Risk riskLevel;
    @Column(columnDefinition = "TEXT") private String summary;
    @Column(name = "checks_json", columnDefinition = "TEXT") private String checksJson;
    @Column(name = "findings_json", columnDefinition = "TEXT") private String findingsJson;
    @Column(columnDefinition = "TEXT") private String recommendation;
    @Column(columnDefinition = "TEXT") private String limitations;

    @PrePersist void create() { if (id == null) id = UUID.randomUUID().toString(); }
}
