package org.example.edushare.feature.post.controller;

import org.example.edushare.config.AcademicDataInitializer;
import org.example.edushare.feature.post.entity.Post;
import org.example.edushare.feature.post.entity.PostStatus;
import org.example.edushare.feature.post.entity.PostVersion;
import org.example.edushare.feature.post.entity.PostVersionStatus;
import org.example.edushare.feature.post.entity.PostVisibility;
import org.example.edushare.feature.post.repository.PostRepository;
import org.example.edushare.feature.post.repository.PostVersionRepository;
import org.example.edushare.feature.user.entity.User;
import org.example.edushare.feature.user.repository.UserRepository;
import org.example.edushare.infrastructure.storage.R2StorageService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:post-http;MODE=MySQL;DB_CLOSE_DELAY=-1")
@Transactional
class PostControllerIntegrationTest {
    @Autowired WebApplicationContext context;
    @Autowired UserRepository users;
    @Autowired PostRepository posts;
    @Autowired PostVersionRepository versions;
    @MockitoBean R2StorageService storage;
    @MockitoBean AcademicDataInitializer academicInitializer;

    private MockMvc mvc;

    @BeforeEach
    void setUp() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void publicFeedExposesOnlyApprovedPublicPostsAndCreateRequiresLoginAndCsrf() throws Exception {
        User author = users.save(User.builder().email("post-writer@example.com").build());
        createPost(author, PostVisibility.PUBLIC, PostVersionStatus.APPROVED);
        createPost(author, PostVisibility.PRIVATE, PostVersionStatus.APPROVED);
        createPost(author, PostVisibility.PUBLIC, PostVersionStatus.PENDING);

        mvc.perform(get("/api/v1/posts/feed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result.totalElements").value(1))
                .andExpect(jsonPath("$.result.items[0].content").value("Bài đã duyệt"));

        String request = "{\"content\":\"  \",\"visibility\":\"PUBLIC\"}";
        mvc.perform(post("/api/v1/posts").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/posts").with(user(author.getEmail()))
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/posts").with(user(author.getEmail())).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(request))
                .andExpect(status().isBadRequest());
    }

    private void createPost(User author, PostVisibility visibility, PostVersionStatus versionStatus) {
        Post post = posts.saveAndFlush(Post.builder().author(author)
                .status(PostStatus.PUBLISHED).visibility(visibility).build());
        PostVersion version = versions.saveAndFlush(PostVersion.builder()
                .post(post).versionNumber(1).content("Bài đã duyệt").status(versionStatus).build());
        post.setLatestVersion(version);
        post.setPublishedVersion(version);
        posts.saveAndFlush(post);
    }
}
