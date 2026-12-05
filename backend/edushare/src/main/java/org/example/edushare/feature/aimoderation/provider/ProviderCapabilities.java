package org.example.edushare.feature.aimoderation.provider;

import java.util.Set;

public record ProviderCapabilities(Set<Capability> supported, long maxFileBytes,
                                   int maxPdfPages, int contextTokens,
                                   int maxOutputTokens, Set<String> mimeTypes) {
    public enum Capability { TEXT_INPUT, PDF_INPUT, IMAGE_INPUT, FILE_UPLOAD, STRUCTURED_OUTPUT }
    public boolean supports(Capability capability) { return supported.contains(capability); }
}
