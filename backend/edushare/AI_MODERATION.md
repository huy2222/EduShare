# AI Moderation Assistant

The assistant analyzes pending post text and clean PDF document versions asynchronously. It gives suggestions to admins and never changes an approval decision. PDF, Word, and PowerPoint inputs use the existing version-specific PDF preview flow. A report is tied to the post/document snapshot, model, and prompt version; editing content makes the old report inapplicable.

## Enablement

Moderation is off by default. Before enabling external processing, the operator must review the provider's data processing terms, update the notice given to uploaders, and confirm that sending their files and text to the provider is permitted. Set `AI_EXTERNAL_TRANSFER_ALLOWED=true` only after that review. There is no automatic provider fallback.

Set these environment variables on the backend:

```text
AI_MODERATION_ENABLED=true
AI_EXTERNAL_TRANSFER_ALLOWED=true
AI_PROVIDER=openai
AI_MODEL=gpt-5.4-mini
AI_API_KEY=<key for the selected provider, server-side secret>
```

`openai` is the default adapter and also supports `gpt-6.1-terra`. To use Gemini instead, set `AI_PROVIDER=gemini`, `AI_MODEL=gemini-3.8-flash`, and set `AI_API_KEY` to a Gemini API key. One `AI_API_KEY` setting supplies the selected provider. The older `OPENAI_API_KEY` and `GEMINI_API_KEY` names remain supported as fallbacks. A ChatGPT web/app subscription is not an API credential; the OpenAI adapter needs an OpenAI API project key.

For Gemini, all of these variables must be visible to the **backend process**:

```text
AI_MODERATION_ENABLED=true
AI_EXTERNAL_TRANSFER_ALLOWED=true
AI_PROVIDER=gemini
AI_MODEL=gemini-3.8-flash
GEMINI_API_KEY=<Gemini API key>
```

Adding only `GEMINI_API_KEY` leaves moderation disabled and the default provider set to OpenAI. `frontend/.env` is for Vite and does not configure the backend; this project does not automatically import a backend `.env` file either. Configure the variables in the environment that launches Spring Boot, then restart that process. Keep the key out of frontend variables and logs. `AI_API_KEY` takes precedence over `GEMINI_API_KEY` when both are set.

After restart, test with a post in `PENDING` status or a `PENDING` document whose virus scan is `CLEAN`. Existing failed reports can be retried with the admin panel's **Phân tích lại** button. If the backend does not start, check its startup error before testing the UI; if a report reaches `FAILED`, check the backend log for the provider response without copying API keys into an issue or chat.

Optional limits: `AI_TIMEOUT` (default `120s`), `AI_MAX_RETRIES` (2), `AI_MAX_FILE_SIZE_MB` (20), `AI_MAX_PDF_PAGES` (200), `AI_MAX_OUTPUT_TOKENS` (4096), and `AI_MAX_CONCURRENT_JOBS` (2). A bad provider, model, key, limit, or missing external-transfer approval fails startup when moderation is enabled. The key must remain on the server.

Flyway migration `V16__create_ai_moderation_reports.sql` creates the queue/report tables. The existing database must apply this migration before enabling the feature.

## Operational behavior

- ClamAV must report `CLEAN` before a PDF is sent to either provider. Native PDFs are sent as-is; other supported documents use the matching Gotenberg preview. OpenAI receives the full PDF as inline `input_file` data through the Responses API; Gemini uses the Files API. Unsupported, unreadable, encrypted, oversized, or over-page-limit files are marked for manual review.
- Each attached document gets its own result. A text-only post can be analyzed without a document. If attachments cannot be analyzed, the report states the missing scope and risk cannot be `LOW`.
- Temporary provider or storage failures are retried with a bounded delay. An admin can request a fresh report from the moderation panel. The old report is retained for audit but not shown as the current version's result.
- The Gemini adapter deletes its uploaded remote file and local temporary PDF after each attempt. OpenAI inline file input creates no separate uploaded file; its request sets `store=false`. Review each provider's retention policy before enablement.
- Model output is untrusted: JSON is validated, page numbers are checked against the PDF, and detected email addresses and phone numbers are redacted from the saved report. Admins should still inspect suggested pages and use their own judgment.

## Verification

Run `./mvnw test` in `backend/edushare` and `npm test -- --maxWorkers=2` plus `npm run build` in `frontend`. The PDFs in `src/test/resources/ai-moderation/manual/` form a manual evaluation set for a configured live provider. Automated tests mock the AI service; they do not measure the model's detection accuracy.
