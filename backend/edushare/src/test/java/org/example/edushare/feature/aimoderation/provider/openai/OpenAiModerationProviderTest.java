package org.example.edushare.feature.aimoderation.provider.openai;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.example.edushare.feature.aimoderation.entity.ModerationCheck;
import org.example.edushare.feature.aimoderation.service.ModerationPromptService;
import org.example.edushare.feature.aimoderation.provider.ProviderCapabilities.Capability;
import org.example.edushare.feature.aimoderation.provider.ProviderFailure;
import org.example.edushare.feature.aimoderation.service.ModerationJsonValidator;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;
import tools.jackson.databind.ObjectMapper;

class OpenAiModerationProviderTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final HttpClient http = mock(HttpClient.class);
    private OpenAiModerationProvider provider;

    @BeforeEach void setUp() throws Exception {
        var settings = new ModerationSettings();
        provider = new OpenAiModerationProvider(settings, new ModerationPromptService(mapper),
                new ModerationJsonValidator(mapper), mapper, http);
        ReflectionTestUtils.setField(provider, "apiKey", "test-key");
    }

    @Test void sendsCompletePdfBytesWithStrictStructuredOutput() {
        String payload = provider.requestJson("gpt-5.4-mini", "system", "user",
                "%PDF-".getBytes(StandardCharsets.US_ASCII));
        var root = mapper.readTree(payload);
        assertEquals("gpt-5.4-mini", root.get("model").textValue());
        assertFalse(root.get("store").booleanValue());
        var file = root.get("input").get(0).get("content").get(1);
        assertEquals("input_file", file.get("type").textValue());
        assertEquals("data:application/pdf;base64,JVBERi0=", file.get("file_data").textValue());
        assertEquals("high", file.get("detail").textValue());
        var format = root.get("text").get("format");
        assertTrue(format.get("strict").booleanValue());
        var schema = format.get("schema");
        assertFalse(schema.get("additionalProperties").booleanValue());
        var finding = schema.get("properties").get("findings").get("items");
        assertFalse(finding.get("additionalProperties").booleanValue());
        assertTrue(finding.get("required").toString().contains("pageNumber"));
        assertTrue(finding.get("properties").get("pageNumber").get("type").toString().contains("null"));
    }

    @Test void parsesCompletedResponseAndApiUsage() {
        var result = provider.parseResponse(completedResponse());
        assertEquals(ModerationCheck.PASS, result.checks().get("spam"));
        assertEquals(123, result.inputTokens());
        assertEquals(45, result.outputTokens());
    }

    @Test void retriesRateLimitWithoutExposingProviderBody() throws Exception {
        @SuppressWarnings("unchecked") HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(429);
        doReturn(response).when(http).send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        ProviderFailure failure = assertThrows(ProviderFailure.class,
                () -> provider.analyzeText("gpt-5.4-mini", "system", "user"));
        assertTrue(failure.retryable());
        assertFalse(failure.getMessage().contains("test-key"));
    }

    @Test void retriesHttpTimeout() throws Exception {
        doThrow(new HttpTimeoutException("timed out")).when(http)
                .send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        ProviderFailure failure = assertThrows(ProviderFailure.class,
                () -> provider.analyzeText("gpt-5.4-mini", "system", "user"));
        assertTrue(failure.retryable());
    }

    @Test void rejectsIncompleteOutputAndUnknownModel() {
        assertThrows(IllegalArgumentException.class,
                () -> provider.parseResponse("{\"status\":\"incomplete\",\"output\":[]}"));
        assertFalse(provider.capabilities("unknown-model").supports(Capability.PDF_INPUT));
        assertTrue(provider.capabilities("gpt-6.1-terra").supports(Capability.PDF_INPUT));
    }

    private String completedResponse() {
        String content = """
                {"summary":"Tài liệu hợp lệ","checks":{"educationalRelevance":"PASS","spam":"PASS",
                "inappropriateContent":"PASS","titleConsistency":"PASS","descriptionConsistency":"PASS",
                "subjectConsistency":"PASS","documentTypeConsistency":"PASS","personalInformation":"PASS"},
                "findings":[],"recommendation":"Admin tự xem xét"}
                """;
        return mapper.writeValueAsString(Map.of("status", "completed",
                "output", List.of(Map.of("type", "message", "content",
                        List.of(Map.of("type", "output_text", "text", content)))),
                "usage", Map.of("input_tokens", 123, "output_tokens", 45)));
    }
}
