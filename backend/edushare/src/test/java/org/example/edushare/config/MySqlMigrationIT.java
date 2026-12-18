package org.example.edushare.config;

import org.example.edushare.EdushareApplication;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.servlet.context.ServletWebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.datasource.init.ScriptUtils;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MySqlMigrationIT {
    private static final String BASELINE = "B28__verified_schema.sql";

    @Test
    void emptyDatabaseStartsThroughSpringBootAndMigratesOnlyOnce() throws Exception {
        TestDatabase database = createDatabase();
        assertThat(database.count("SELECT COUNT(*) FROM information_schema.tables "
                + "WHERE table_schema = DATABASE()")).isZero();
        assertApplicationReady(database);
        assertVerifiedSchema(database);
        assertThat(database.history()).containsExactly("28:" + BASELINE);
        Flyway flyway = database.flyway("classpath:db/verified");
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(database.history()).containsExactly("28:" + BASELINE);
        assertFutureMigrationRunsOnce(database);
    }

    @Test
    void importedDatabaseRequiresExplicitBaselineAndPreservesRows() throws Exception {
        TestDatabase database = createDatabase();
        try (var connection = database.migrationConnection(); var fixtures = connection.createStatement()) {
            ScriptUtils.executeSqlScript(connection, new ClassPathResource("db/verified/" + BASELINE));
            fixtures.executeUpdate("""
                    INSERT INTO users (id, email, status, created_at, updated_at)
                    VALUES ('u1', 'u1@example.invalid', 'ACTIVE', NOW(), NOW())
                    """);
            fixtures.executeUpdate("""
                    INSERT INTO profiles (id, user_id, full_name, message_permission, show_email_public,
                      show_phone_public, github_url, linkedin_url, created_at, updated_at)
                    VALUES ('p1', 'u1', 'Test', 'EVERYONE', 0, 0,
                      'https://example.invalid/github', 'https://example.invalid/linkedin', NOW(), NOW())
                    """);
            fixtures.executeUpdate("""
                    INSERT INTO notifications (id, recipient_id, actor_id, target_type, target_id,
                      type, title, message, is_read, created_at)
                    VALUES ('n1', 'u1', 'u1', 'USER', 'u1', 'FRIEND_REQUEST_RECEIVED', 'Test', 'Test', 0, NOW())
                    """);
        }
        assertVerifiedSchema(database);
        List<String> importedValues = database.importedValues();
        assertThat(importedValues).containsExactly(
                "u1:https://example.invalid/github:https://example.invalid/linkedin:u1:USER:u1");
        Flyway flyway = database.flyway("classpath:db/verified");
        assertThatThrownBy(flyway::migrate).isInstanceOf(FlywayException.class)
                .hasMessageContaining("non-empty schema");
        assertThat(database.count("SELECT COUNT(*) FROM information_schema.tables "
                + "WHERE table_schema = DATABASE() AND table_name = 'flyway_schema_history'")).isZero();
        assertThat(database.importedValues()).isEqualTo(importedValues);

        flyway.baseline();
        assertThat(database.history()).containsExactly("28:BASELINE");
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertApplicationReady(database);
        assertVerifiedSchema(database);
        assertThat(database.history()).containsExactly("28:BASELINE");
        assertFutureMigrationRunsOnce(database);
        assertThat(database.importedValues()).isEqualTo(importedValues);
        assertThat(database.count("SELECT COUNT(*) FROM users")).isEqualTo(1);
        assertThat(database.count("SELECT COUNT(*) FROM profiles")).isEqualTo(1);
        assertThat(database.count("SELECT COUNT(*) FROM notifications")).isEqualTo(1);
    }

    private static void assertFutureMigrationRunsOnce(TestDatabase database) throws SQLException {
        Flyway flyway = database.flyway("classpath:db/verified", "classpath:db/migration-test");
        List<String> previousHistory = database.history();
        assertThat(flyway.migrate().migrationsExecuted).isEqualTo(1);
        flyway.validate();
        assertThat(flyway.migrate().migrationsExecuted).isZero();
        assertThat(database.history()).startsWith(previousHistory.toArray(String[]::new))
                .hasSize(previousHistory.size() + 1).last().isEqualTo("29:V29__migration_test_probe.sql");
        assertThat(database.count("SELECT COUNT(*) FROM migration_test_probe WHERE id = 29")).isEqualTo(1);
    }

    private static void assertVerifiedSchema(TestDatabase database) throws SQLException {
        assertThat(database.count("""
                SELECT COUNT(*) FROM information_schema.tables
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history'
                """)).isEqualTo(50);
        assertThat(database.count("""
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history'
                """)).isEqualTo(459);
        assertThat(database.count("""
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE constraint_schema = DATABASE() AND constraint_type = 'FOREIGN KEY'
                """)).isEqualTo(99);
        assertThat(database.count("""
                SELECT COUNT(*) FROM information_schema.table_constraints
                WHERE constraint_schema = DATABASE() AND constraint_type = 'CHECK'
                """)).isEqualTo(11);
        assertThat(database.count("""
                SELECT COUNT(DISTINCT table_name, index_name) FROM information_schema.statistics
                WHERE table_schema = DATABASE() AND table_name <> 'flyway_schema_history'
                """)).isEqualTo(182);
    }

    private static void assertApplicationReady(TestDatabase database) throws Exception {
        String applicationConfig = Path.of("src/main/resources/application.yaml").toAbsolutePath().toUri().toString();
        // Use the main config so src/test/resources/application.yaml cannot select H2.
        try (ConfigurableApplicationContext app = new SpringApplicationBuilder(EdushareApplication.class).run(
                "--spring.config.location=" + applicationConfig, "--spring.profiles.active=staging",
                "--server.address=127.0.0.1", "--server.port=0",
                "--DB_URL=" + database.url(), "--DB_USERNAME=" + database.appUser(),
                "--DB_PASSWORD=" + database.appPassword(), "--DB_MIGRATIONS_ENABLED=true",
                "--DB_MIGRATOR_USERNAME=" + database.migrator(), "--DB_MIGRATOR_PASSWORD=" + database.migrationPassword(),
                "--JWT_SECRET_KEY=" + randomId() + randomId(), "--GOOGLE_LINK_TOKEN_SECRET=" + randomId() + randomId(),
                "--OTP_HMAC_SECRET=" + randomId(), "--R2_ACCOUNT_ID=lab", "--R2_BUCKET_NAME=lab",
                "--R2_ACCESS_KEY_ID=" + randomId(), "--R2_SECRET_ACCESS_KEY=" + randomId(),
                "--CORS_ALLOWED_ORIGINS=https://example.invalid", "--AI_MODERATION_ENABLED=false")) {
            var server = (ServletWebServerApplicationContext) app;
            var request = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"
                    + server.getWebServer().getPort() + "/edushare/actuator/health/readiness"))
                    .timeout(Duration.ofSeconds(15)).build();
            var response = HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.ofString());
            assertThat(response.statusCode()).isEqualTo(200);
            assertThat(response.body()).isEqualTo("{\"status\":\"UP\"}");
        }
    }

    private static TestDatabase createDatabase() throws SQLException {
        int port = Integer.parseInt(Objects.requireNonNull(System.getenv("EDUSHARE_MYSQL_TEST_PORT"),
                "Set EDUSHARE_MYSQL_TEST_PORT to the port of a disposable MySQL 8.4 instance"));
        String adminPassword = Objects.requireNonNull(System.getenv("EDUSHARE_MYSQL_TEST_ADMIN_PASSWORD"),
                "Supply the disposable MySQL admin password");
        String endpoint = "jdbc:mysql://127.0.0.1:" + port + "/";
        String params = "?sslMode=DISABLED&allowPublicKeyRetrieval=true&connectTimeout=5000";
        String name = "edu" + randomId();
        String appUser = "app" + randomId().substring(0, 20);
        String migrator = "migrator" + randomId().substring(0, 20);
        String appPassword = randomId();
        String migrationPassword = randomId();
        try (var admin = DriverManager.getConnection(endpoint + params, "root", adminPassword);
             var statement = admin.createStatement()) {
            try (var version = statement.executeQuery("SELECT VERSION()")) {
                assertThat(version.next()).isTrue();
                assertThat(version.getString(1)).startsWith("8.4.");
            }
            statement.execute("CREATE DATABASE " + name + " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci");
            statement.execute("CREATE USER '" + appUser + "'@'%' IDENTIFIED BY '" + appPassword + "'");
            statement.execute("CREATE USER '" + migrator + "'@'%' IDENTIFIED BY '" + migrationPassword + "'");
            statement.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON " + name + ".* TO '" + appUser + "'@'%'");
            statement.execute("GRANT ALL PRIVILEGES ON " + name + ".* TO '" + migrator + "'@'%'");
        }
        return new TestDatabase(endpoint + name + params, appUser, appPassword, migrator, migrationPassword);
    }

    private static String randomId() {
        return UUID.randomUUID().toString().replace("-", "");
    }

    private record TestDatabase(String url, String appUser, String appPassword, String migrator,
                                String migrationPassword) {
        Flyway flyway(String... locations) {
            return Flyway.configure().dataSource(url, migrator, migrationPassword).locations(locations)
                    .baselineOnMigrate(false).baselineVersion("28").validateOnMigrate(true).cleanDisabled(true).load();
        }

        Connection migrationConnection() throws SQLException {
            return DriverManager.getConnection(url, migrator, migrationPassword);
        }

        int count(String sql) throws SQLException {
            try (var connection = migrationConnection(); var statement = connection.createStatement();
                 var result = statement.executeQuery(sql)) {
                result.next();
                return result.getInt(1);
            }
        }

        List<String> history() throws SQLException {
            return rows("""
                    SELECT CONCAT(version, ':', IF(type = 'BASELINE', type, script))
                    FROM flyway_schema_history ORDER BY installed_rank
                    """);
        }

        List<String> importedValues() throws SQLException {
            return rows("""
                    SELECT CONCAT(u.id, ':', p.github_url, ':', p.linkedin_url, ':', n.actor_id,
                           ':', n.target_type, ':', n.target_id)
                    FROM users u JOIN profiles p ON p.user_id = u.id JOIN notifications n ON n.recipient_id = u.id
                    """);
        }

        private List<String> rows(String sql) throws SQLException {
            try (var connection = migrationConnection(); var statement = connection.createStatement();
                 var result = statement.executeQuery(sql)) {
                var rows = new ArrayList<String>();
                while (result.next()) {
                    rows.add(result.getString(1));
                }
                return rows;
            }
        }
    }
}
