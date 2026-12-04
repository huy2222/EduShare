package org.example.edushare.feature.notification.controller;

import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.notification.entity.Notification;
import org.example.edushare.feature.notification.entity.NotificationType;
import org.example.edushare.feature.notification.repository.NotificationRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:notification-http;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class NotificationControllerIntegrationTest {
    @Autowired WebApplicationContext context;
    @Autowired NotificationRepository notifications;
    @Autowired UserRepository users;
    @MockitoBean R2StorageService storage;
    @MockitoBean AcademicDataInitializer academicInitializer;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void requestsRequireAuthenticationAndReadingOnlyAffectsTheOwner() throws Exception {
        User owner = users.save(User.builder().email("notification-owner@example.com").build());
        User other = users.save(User.builder().email("notification-other@example.com").build());
        Notification mine = save(owner);
        Notification theirs = save(other);

        mvc.perform(get("/api/v1/notifications"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/notifications").with(user(owner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.length()").value(1))
                .andExpect(jsonPath("$.result[0].id").value(mine.getId()));
        mvc.perform(put("/api/v1/notifications/" + mine.getId() + "/read")
                        .with(user(owner.getEmail())))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/v1/notifications/" + mine.getId() + "/read")
                        .with(user(owner.getEmail())).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.read").value(true));
        mvc.perform(get("/api/v1/notifications/unread-count").with(user(owner.getEmail())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.count").value(0));
        assertThat(notifications.findById(theirs.getId()).orElseThrow().isRead()).isFalse();
    }

    private Notification save(User recipient) {
        return notifications.saveAndFlush(Notification.builder()
                .recipient(recipient)
                .type(NotificationType.DOCUMENT_APPROVED)
                .title("Tài liệu đã duyệt")
                .message("Tài liệu đã được duyệt")
                .build());
    }
}
