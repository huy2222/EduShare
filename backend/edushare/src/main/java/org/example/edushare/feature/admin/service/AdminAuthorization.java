package org.example.edushare.feature.admin.service;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import java.util.*;

@Component("adminAuthorization")
public class AdminAuthorization {
    public boolean has(String... codes) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) return false;
        Set<String> granted = new HashSet<>();
        authentication.getAuthorities().forEach(a -> granted.add(a.getAuthority()));
        return granted.contains("ROLE_ADMIN") || Arrays.stream(codes).anyMatch(granted::contains);
    }

    public boolean hasUserRight(String code) {
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) return false;
        Set<String> granted = new HashSet<>();
        authentication.getAuthorities().forEach(a -> granted.add(a.getAuthority()));
        if (granted.contains("ROLE_ADMIN") || granted.contains(code)) return true;
        if (authentication instanceof org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken) {
            return false;
        }
        boolean hasExplicitPermission = granted.stream().anyMatch(auth -> !auth.startsWith("ROLE_"));
        return !hasExplicitPermission && granted.contains("ROLE_USER");
    }
    public boolean catalog(String type, boolean options) {
        String prefix = switch (type) { case "faculties" -> "FACULTY"; case "majors" -> "MAJOR"; case "subjects" -> "SUBJECT"; default -> "INVALID"; };
        if (has("CATALOG_VIEW", "CATALOG_MANAGE", prefix + "_VIEW", prefix + "_CREATE", prefix + "_UPDATE", prefix + "_DELETE")) return true;
        // Forms and filters may read lightweight references without gaining access to unrelated tables/details.
        return options && (type.equals("faculties") && has("MAJOR_VIEW", "MAJOR_CREATE", "MAJOR_UPDATE", "MAJOR_DELETE",
                        "SUBJECT_VIEW", "SUBJECT_CREATE", "SUBJECT_UPDATE", "SUBJECT_DELETE")
                || type.equals("majors") && has("SUBJECT_VIEW", "SUBJECT_CREATE", "SUBJECT_UPDATE", "SUBJECT_DELETE"));
    }

    public boolean canRestoreReportTarget(org.example.edushare.feature.report.entity.ReportTargetType targetType) {
        if (targetType == null) return false;
        return switch (targetType) {
            case DOCUMENT -> has("REPORT_RESOLVE", "DOCUMENT_HIDE");
            case POST -> has("REPORT_RESOLVE", "POST_HIDE");
            case QUIZ -> has("REPORT_RESOLVE", "QUIZ_HIDE");
            case COMMENT, POST_COMMENT -> has("REPORT_RESOLVE", "COMMENT_MODERATE");
        };
    }
    public boolean documentAction(org.example.edushare.feature.document.entity.ModerationAction action) {
        if (action == null) return false;
        return has("APPROVE_DOCUMENT", switch (action) {
            case APPROVED -> "DOCUMENT_APPROVE";
            case REJECTED -> "DOCUMENT_REJECT";
            case HIDDEN, RESTORED -> "DOCUMENT_HIDE";
        });
    }

    public boolean postAction(org.example.edushare.feature.post.entity.PostModerationAction action) {
        if (action == null) return false;
        return has("APPROVE_POST", switch (action) {
            case APPROVED -> "POST_APPROVE";
            case REJECTED -> "POST_REJECT";
            case HIDDEN, RESTORED -> "POST_HIDE";
        });
    }

    public boolean postReviewDecision(org.example.edushare.feature.post.entity.PostReviewDecision.Decision decision) {
        if (decision == null) return false;
        return has("APPROVE_POST", decision == org.example.edushare.feature.post.entity.PostReviewDecision.Decision.ACCEPTED
                ? "POST_APPROVE" : "POST_REJECT");
    }
}
