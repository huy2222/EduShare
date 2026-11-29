package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;

import java.util.List;

@Value
@Builder
public class MyDocumentDetailResponse {
    MyDocumentResponse document;
    List<MyDocumentHistoryResponse> history;
    List<DocumentVersionResponse> versions;
    double averageRating;
    long ratingCount;
    long commentCount;
    List<MyDocumentResponse> relatedDocuments;
}
