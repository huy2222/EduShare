package org.example.edushare.feature.document.entity;

/** Lifecycle of one editable document version. */
public enum DocumentVersionStatus {
    DRAFT,
    PENDING_REVIEW,
    APPROVED,
    REJECTED,
    HIDDEN
}
