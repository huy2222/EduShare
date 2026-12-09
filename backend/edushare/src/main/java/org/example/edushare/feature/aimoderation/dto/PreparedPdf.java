package org.example.edushare.feature.aimoderation.dto;

public record PreparedPdf(byte[] bytes, String sha256, int pages) {}
