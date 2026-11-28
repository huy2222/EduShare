package org.example.edushare.feature.document.dto.response;

import lombok.Builder;
import lombok.Value;

import java.util.List;
import java.util.Map;

@Value
@Builder
public class MyDocumentPageResponse {
    List<MyDocumentListItemResponse> items;
    int page;
    int size;
    long totalElements;
    Map<String, Long> statusCounts;
}
