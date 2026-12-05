package org.example.edushare.feature.document.controller;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.http.ContentDisposition;

class AdminDocumentControllerTest {
    @Test
    void encodesVietnameseFilenamesInInlineResponseHeaders() {
        for (String name : new String[] {"Tài liệu học tập.pdf", "preview-Tài liệu học tập.pdf"}) {
            String header = AdminDocumentController.inlineDisposition(name);

            assertTrue(StandardCharsets.US_ASCII.newEncoder().canEncode(header));
            assertEquals(name, ContentDisposition.parse(header).getFilename());
        }
    }
}
