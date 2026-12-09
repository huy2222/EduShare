# EduShare refresh token sessions

## Schema and deployment

Apply [`V17__create_refresh_tokens.sql`](backend/edushare/src/main/resources/db/migration/V17__create_refresh_tokens.sql) to MySQL after V16. The repository contains numbered SQL migrations but does not currently declare a Flyway or Liquibase runtime dependency; the existing deployment process must execute this SQL. Back up the database before applying it. Use UTC for the database connection and server. Hibernate is configured with `hibernate.jdbc.time_zone=UTC`.

The table stores a SHA-256 hash of each opaque 32-byte refresh token, the owning user, device metadata, creation and activity timestamps, expiry, and revocation time. The raw token exists only in the HttpOnly cookie. A scheduled job deletes expired or revoked rows after the configured retention period, using separate transactions of at most 200 rows and a cap of 100 batches per run.

## Configuration

| Variable | Default | Meaning |
| --- | --- | --- |
| `JWT_ACCESS_DURATION_SECONDS` | `900` | Access JWT lifetime, in seconds |
| `AUTH_COOKIE_NAME` | `access_token` | HttpOnly access JWT cookie name |
| `AUTH_COOKIE_PATH` | `/` | Access cookie path |
| `AUTH_COOKIE_SAME_SITE` | `Lax` | Access cookie SameSite policy |
| `AUTH_COOKIE_SECURE` | `true` | Require HTTPS for the access cookie outside local development |
| `REFRESH_TOKEN_LIFETIME` | `7d` | Refresh session lifetime |
| `REFRESH_TOKEN_RETENTION` | `30d` | How long to retain expired or revoked rows |
| `REFRESH_TOKEN_CLEANUP_CRON` | `0 15 3 * * *` | Cleanup schedule, UTC |
| `REFRESH_COOKIE_NAME` | `refresh_token` | Cookie name |
| `REFRESH_COOKIE_PATH` | `/` | Cookie path; `/` supports the current `/api` Vite proxy and all backend auth aliases |
| `REFRESH_COOKIE_DOMAIN` | empty | Host-only cookie unless explicitly configured |
| `REFRESH_COOKIE_SAME_SITE` | `Lax` | Use `None` only with HTTPS and `REFRESH_COOKIE_SECURE=true` |
| `REFRESH_COOKIE_SECURE` | `true` | Set to `false` only in the development profile on HTTP localhost |
| `CORS_ALLOWED_ORIGINS` | local frontend origins | Explicit frontend origins for credentialed requests |

Configure `JWT_SECRET_KEY` (at least 64 bytes), `GOOGLE_LINK_TOKEN_SECRET`, and database credentials in every running environment. `OTP_HMAC_SECRET` defaults to `JWT_SECRET_KEY`; set it separately if desired. No live secret has a source-controlled default. Set `JPA_DDL_AUTO=validate` after the migration. For local HTTP development, activate the `dev` profile, which disables the cookie `Secure` flag.

## API

The controller supports `/auth`, `/api/auth`, and `/api/v1/auth` beneath the configured `/edushare` servlet context. The Vite proxy maps frontend `/api/auth` calls to `/edushare/api/v1/auth`.

All JSON responses use `{ "code": 1000, "result": ... }`. Unsafe requests require the `X-XSRF-TOKEN` header from `GET /api/auth/csrf`. The browser sends both cookies automatically with `credentials: include`. Access JWTs are never returned in JSON. Successful login and refresh responses include `accessExpiresAt` so the browser can renew the access cookie before it expires. The access cookie is HttpOnly, Secure in production, SameSite=Lax, and limited to the access JWT lifetime. The refresh cookie is separate and lasts for the configured refresh lifetime.

| Method and path | Authentication | Result |
| --- | --- | --- |
| `POST /api/auth/token` | Email and password, CSRF | `{authenticated, user}` in `result`; separate HttpOnly `access_token` and `refresh_token` cookies |
| `POST /api/auth/google` | Google ID token, CSRF | User information and both cookies when authenticated; account-link response otherwise |
| `POST /api/auth/refresh` | Refresh cookie, CSRF | New access cookie and `{authenticated: true}`; does not renew the refresh cookie or expiry |
| `POST /api/auth/logout` | Refresh cookie, CSRF | Revokes this session and clears both cookies; idempotent, including when the access token expired |
| `POST /api/auth/logout-all` | Access cookie, CSRF | Revokes all refresh sessions belonging to the caller and clears both cookies on this browser |
| `GET /api/auth/sessions` | Access cookie | Active sessions with ID, device, IP, user agent, creation, activity, and expiry times |
| `DELETE /api/auth/sessions/{sessionId}` | Access cookie, CSRF | Revokes an owned session; other users' sessions are rejected |

API clients may still use an `Authorization: Bearer` access JWT header, which takes priority over the cookie. Invalid, expired, or revoked refresh cookies return HTTP 401. Refresh cookies do not authenticate protected APIs. Access JWTs already issued can continue to work until expiry (15 minutes by default), even after a refresh session is revoked.

The HttpOnly flag prevents page JavaScript from reading either authentication cookie directly. It does not stop an XSS script from making requests as the signed-in user and reading responses. Keep the existing CSRF protection and restrict untrusted page content; use HTTPS in production.

## Postman check

1. Send `GET /edushare/api/v1/auth/csrf`. Keep the returned cookies and copy `result.token` into `X-XSRF-TOKEN` on subsequent POST and DELETE calls.
2. Send `POST /edushare/api/v1/auth/token` with `{"email":"...","password":"..."}`. Check that the response body has no JWT and both `access_token` and `refresh_token` cookies are HttpOnly with the configured lifetimes and SameSite policy.
3. Send `POST /edushare/api/v1/auth/refresh` with the same cookie jar and CSRF header. Check that a new access cookie is issued and no new refresh cookie is issued.
4. Send `GET /edushare/api/v1/auth/sessions` with the same cookie jar. Sign in from a second cookie jar to see two sessions. Delete one session by ID and verify that only that jar can no longer refresh.
5. Send `POST /edushare/api/v1/auth/logout` with the first jar. Repeat it to check idempotency. Send `POST /edushare/api/v1/auth/logout-all` from the other authenticated jar to revoke the remaining sessions.

For HTTPS production, use the HTTPS URL so a Secure cookie can be stored. Do not copy refresh cookies into logs or shared collections.

## Browser check

1. Start backend with MySQL migrated through V17, then run the frontend Vite server.
2. Sign in and inspect Network: login JSON has no access JWT. The browser stores separate HttpOnly `access_token` and `refresh_token` cookies. Local and session storage should contain no auth token.
3. After login, the browser schedules `/auth/refresh` shortly before the access cookie expires. Reload the page. If the access cookie is still valid, `/users/me` succeeds immediately. If it expired, `/users/me` returns 401, `/auth/refresh` sets a new access cookie, and `/users/me` retries with cookies.
4. Trigger several protected calls after access expiry; verify only one refresh is sent per tab. A 403 must not refresh.
5. Log out and reload. Both auth cookies should be removed and the UI should show a signed-out state.

If both tokens are no longer usable after a previous sign-in, the frontend shows a centered session-expired dialog instead of an authentication-error toast. A failed background renewal alone does not end the session; a protected request confirms a rejected refresh with fresh CSRF before showing the dialog. Its sign-in action retains the current local route, query, and hash; after successful sign-in the app returns to that location. A non-secret `edushare.sessionPresent` browser flag distinguishes this case from a first-time guest visit.

The existing frontend uses a central `fetch` client and has no Axios or TanStack React Query dependency. Its shared request wrapper performs the requested interceptor behavior without introducing another HTTP or cache library.

## Changed files

- Database and configuration: `backend/edushare/src/main/resources/db/migration/V17__create_refresh_tokens.sql`, `application.yaml`, `application-dev.yaml`, `backend/edushare/src/test/resources/application.yaml`.
- Backend security: `config/AccessBearerTokenResolver.java` replaces `config/CookieBearerTokenResolver.java`; `config/SecurityConfig.java`; `feature/auth/config/AuthCookieProperties.java` and `RefreshTokenProperties.java`.
- Backend auth: `feature/auth/controller/AuthenticationController.java`; response DTOs `LoginResponse.java`, `AuthenticationResponse.java`, `SessionResponse.java`; `entity/RefreshToken.java`; `repository/RefreshTokenRepository.java`; services `AuthenticationService.java`, `AccountLinkService.java`, `GoogleAccountService.java`, `EmailVerificationService.java`, `JwtService.java`, `JwtCookieService.java`, `RefreshTokenService.java`, `RefreshTokenCookieService.java`, and `RefreshTokenCleanupScheduler.java`.
- Account changes: `feature/admin/service/AdminService.java` and `feature/user/mapper/UserMapper.java`.
- Backend tests: `feature/auth/controller/AuthenticationCookieSecurityTest.java`; `feature/auth/service/RefreshTokenServiceTest.java`, `RefreshTokenPersistenceTest.java`, `AccountLinkServiceTest.java`, `EmailVerificationServiceTest.java`, `EmailVerificationConcurrencyTest.java`, `GoogleAccountServiceTest.java`; `feature/admin/AdminServiceTest.java`, `AdminCatalogQueryTest.java`, and `ManagedRoleServiceTest.java`.
- Frontend: `src/services/apiClient.js`, `authApi.js`, `subjectApi.js`, `apiClient.auth.test.js`, `subjectApi.auth.test.js`; `src/App.jsx`, `App.test.jsx`; `src/components/SessionExpiredDialog.jsx`, `DocumentComments.jsx`; `src/hooks/useSubjectFollows.js`; `src/pages/ProfilePages.jsx`, `SessionsPage.jsx`, `SessionsPage.test.jsx`, `DocumentDetailPage.jsx`, `UploadPage.jsx`; `src/styles/session-expired.css`.

## Remaining verification

Verified after the HttpOnly access-cookie change: `backend/edushare/mvnw.cmd -q verify` completed with 175 tests, 0 failures, 0 errors, and 0 skipped. After the session-expiry dialog change, `frontend/npm test -- --maxWorkers=2` completed with 101 tests, 0 failures, and `frontend/npm run build` completed successfully. `git diff --check` found no whitespace errors.

- The SQL migration has not been applied to a live MySQL database in this workspace. The H2 integration tests check entity persistence and session behavior, but MySQL migration and `ddl-auto=validate` must be checked in the deployment environment.
- A dedicated two-thread refresh/logout race test and Testcontainers MySQL are not present. Both operations lock the refresh token row in a transaction; production load testing is still advisable.
- Axios and TanStack React Query are not installed in this project. The shared `fetch` layer covers credentialed cookie requests, one refresh at a time, retry once, and session restoration; there is no React Query cache to clear.
- Browsers holding only the previous access cookie must sign in once after this change because they have no database refresh session.
