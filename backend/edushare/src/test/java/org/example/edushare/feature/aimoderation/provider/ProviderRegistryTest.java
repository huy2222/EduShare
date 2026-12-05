package org.example.edushare.feature.aimoderation.provider;

import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import java.util.List;
import java.util.Set;
import org.example.edushare.feature.aimoderation.config.ModerationSettings;
import org.junit.jupiter.api.Test;

class ProviderRegistryTest {
    @Test void selectsConfiguredAdapter() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        settings.setExternalTransferAllowed(true);
        settings.setProvider("gemini");
        settings.setModel("gemini-3.8-flash");
        AiModerationProvider gemini = mock(AiModerationProvider.class);
        when(gemini.providerId()).thenReturn("gemini");
        when(gemini.capabilities(settings.getModel())).thenReturn(
                new ProviderCapabilities(Set.of(ProviderCapabilities.Capability.TEXT_INPUT,
                        ProviderCapabilities.Capability.STRUCTURED_OUTPUT), 0, 0, 1000, 100, Set.of()));
        ProviderRegistry registry = new ProviderRegistry(settings, List.of(gemini));
        registry.validate();
        assertSame(gemini, registry.selected());
    }

    @Test void rejectsProviderWithoutImplementation() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        settings.setExternalTransferAllowed(true);
        settings.setProvider("openai");
        assertThrows(IllegalStateException.class,
                () -> new ProviderRegistry(settings, List.of()).validate());
    }

    @Test void selectsOpenAiWithoutChangingModerationServices() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        settings.setExternalTransferAllowed(true);
        AiModerationProvider openAi = mock(AiModerationProvider.class);
        AiModerationProvider gemini = mock(AiModerationProvider.class);
        when(openAi.providerId()).thenReturn("openai");
        when(gemini.providerId()).thenReturn("gemini");
        when(openAi.capabilities(settings.getModel())).thenReturn(
                new ProviderCapabilities(Set.of(ProviderCapabilities.Capability.TEXT_INPUT,
                        ProviderCapabilities.Capability.PDF_INPUT,
                        ProviderCapabilities.Capability.STRUCTURED_OUTPUT),
                        20_000_000, 200, 400_000, 4096, Set.of("application/pdf")));
        ProviderRegistry registry = new ProviderRegistry(settings, List.of(gemini, openAi));
        registry.validate();
        assertSame(openAi, registry.selected());
    }

    @Test void rejectsUnknownModelAtStartup() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        settings.setExternalTransferAllowed(true);
        settings.setProvider("gemini");
        settings.setModel("unlisted-model");
        AiModerationProvider gemini = mock(AiModerationProvider.class);
        when(gemini.providerId()).thenReturn("gemini");
        when(gemini.capabilities("unlisted-model")).thenReturn(
                new ProviderCapabilities(Set.of(), 0, 0, 0, 0, Set.of()));
        assertThrows(IllegalStateException.class,
                () -> new ProviderRegistry(settings, List.of(gemini)).validate());
    }

    @Test void requiresExplicitExternalTransferApproval() {
        ModerationSettings settings = new ModerationSettings();
        settings.setEnabled(true);
        assertThrows(IllegalStateException.class,
                () -> new ProviderRegistry(settings, List.of()).validate());
    }
}
