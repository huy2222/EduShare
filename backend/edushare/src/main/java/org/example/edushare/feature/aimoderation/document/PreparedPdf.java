package org.example.edushare.feature.aimoderation.document;

public record PreparedPdf(byte[] bytes, String sha256, int pages) {}
