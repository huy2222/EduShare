package org.example.edushare.config;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.context.WebApplicationContext;

import javax.sql.DataSource;
import java.sql.SQLException;

import static org.mockito.Mockito.doThrow;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.setup.MockMvcBuilders.webAppContextSetup;

@ActiveProfiles("test")
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:probes;MODE=MySQL;DB_CLOSE_DELAY=-1")
class HealthProbeTest {
    @MockitoSpyBean
    private DataSource dataSource;
    @Autowired
    private WebApplicationContext context;
    private MockMvc mvc;

    @BeforeEach
    void setup() {
        mvc = webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void anonymousProbesReturnOnlyStatus() throws Exception {
        for (String probe : new String[]{"liveness", "readiness"}) {
            mvc.perform(get("/actuator/health/" + probe))
                    .andExpect(status().isOk()).andExpect(content().string("{\"status\":\"UP\"}"));
        }
    }

    @Test
    void databaseOutageOnlyFailsReadiness() throws Exception {
        doThrow(new SQLException("simulated database outage")).when(dataSource).getConnection();
        mvc.perform(get("/actuator/health/readiness"))
                .andExpect(status().isServiceUnavailable()).andExpect(content().string("{\"status\":\"DOWN\"}"));
        mvc.perform(get("/actuator/health/liveness"))
                .andExpect(status().isOk()).andExpect(content().string("{\"status\":\"UP\"}"));
    }

    @Test
    void deniesOtherManagementRoutesAndProtectsBusinessApi() throws Exception {
        for (String path : new String[]{"", "/health", "/health/db", "/env", "/configprops", "/heapdump"}) {
            mvc.perform(get("/actuator" + path)).andExpect(status().is4xxClientError());
            mvc.perform(get("/actuator" + path).with(user("member"))).andExpect(status().isForbidden());
        }
        mvc.perform(post("/actuator/health/liveness")).andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/notifications")).andExpect(status().isUnauthorized());
    }
}
