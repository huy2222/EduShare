# AI Moderation Assistant

The assistant analyzes newly uploaded document files asynchronously after malware scanning and PDF preparation. Posts and existing documents are analyzed only when an admin presses **Phân tích lại**. It gives suggestions to admins and never changes an approval decision. PDF, Word, and PowerPoint inputs use the existing version-specific PDF preview flow. A report is tied to the post/document snapshot, model, and prompt version; editing content makes the old report inapplicable.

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

Supported Gemini API model IDs for PDF moderation are `gemini-4-hydrogen`, `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3-flash-preview`, and `gemini-2.5-flash-lite`. Use these exact IDs in `AI_MODEL`, never display names such as `Gemini 3.5 Flash Lite`. The API still enforces the selected project's model access and rate limits; the allowlist does not grant quota.

When Gemini is selected, `AI_FALLBACK_MODELS` defaults to `gemini-3.5-flash-lite,gemini-3.1-flash-lite,gemini-3.6-flash`. `AI_MAX_MODELS_PER_ANALYSIS` defaults to `2`, including the primary model. The adapter tries models sequentially after a rate limit, timeout, server failure, or invalid model output, reusing one uploaded PDF for the attempts. It does not switch models for authentication, malformed requests, or PDF preparation failures. A model that returns 429 is temporarily skipped across jobs; a daily quota error is skipped until the next Pacific midnight. Exhausting the configured attempts ends the document analysis without retrying the whole job. The report records the actual model used for each successful document and for text-only analysis. Configure fallback IDs in the backend environment and restart Spring Boot; fallback does not create new jobs for existing documents.

For Gemini, all of these variables must be visible to the **backend process**:

```text
AI_MODERATION_ENABLED=true
AI_EXTERNAL_TRANSFER_ALLOWED=true
AI_PROVIDER=gemini
AI_MODEL=gemini-3.8-flash
GEMINI_API_KEY=<Gemini API key>
```

Adding only `GEMINI_API_KEY` leaves moderation disabled and the default provider set to OpenAI. `frontend/.env` is for Vite and does not configure the backend; this project does not automatically import a backend `.env` file either. Configure the variables in the environment that launches Spring Boot, then restart that process. Keep the key out of frontend variables and logs. `AI_API_KEY` takes precedence over `GEMINI_API_KEY` when both are set.

After restart, test by uploading a new document, waiting for its virus scan and PDF preview, or pressing **Phân tích lại** on an existing document or post. Existing failed reports can be retried with the admin panel's **Phân tích lại** button. If the backend does not start, check its startup error before testing the UI; if a report reaches `FAILED`, check the backend log for the provider response without copying API keys into an issue or chat.

Optional limits: `AI_TIMEOUT` (default `120s`), `AI_MAX_RETRIES` (2), `AI_MAX_FILE_SIZE_MB` (20), `AI_MAX_PDF_PAGES` (200), `AI_MAX_OUTPUT_TOKENS` (4096), and `AI_MAX_CONCURRENT_JOBS` (2). A bad provider, model, key, limit, or missing external-transfer approval fails startup when moderation is enabled. The key must remain on the server.

Flyway migration `V16__create_ai_moderation_reports.sql` creates the queue/report tables. `V18__limit_automatic_ai_moderation_to_new_uploads.sql` adds an upload flag and skips previously queued jobs so they do not use tokens on deployment. `V19__record_ai_moderation_model_used.sql` records the model that produced each report. The existing database must apply these migrations before enabling the feature.

## Operational behavior

- ClamAV must report `CLEAN` before a PDF is sent to either provider. Native PDFs are sent as-is; other supported documents use the matching Gotenberg preview. OpenAI receives the full PDF as inline `input_file` data through the Responses API; Gemini uses the Files API. Unsupported, unreadable, encrypted, oversized, or over-page-limit files are marked for manual review.
- Only a newly uploaded file marks a document version for one automatic analysis. Metadata edits, resubmission, provider/model changes, and pending posts do not create AI jobs. Uploading a replacement file marks that version for one new analysis after it is submitted for review. If AI was disabled when a file was uploaded, enabling AI later does not backfill it. Admin reanalysis remains available for pending posts and clean pending documents.
- Each attached document gets its own result. A text-only post can be analyzed without a document. If attachments cannot be analyzed, the report states the missing scope and risk cannot be `LOW`.
- Temporary provider or storage failures are retried with a bounded delay. An admin can request a fresh report from the moderation panel. The old report is retained for audit but not shown as the current version's result.
- The Gemini adapter deletes its uploaded remote file and local temporary PDF after each attempt. OpenAI inline file input creates no separate uploaded file; its request sets `store=false`. Review each provider's retention policy before enablement.
- Model output is untrusted: JSON is validated, page numbers are checked against the PDF, and detected email addresses and phone numbers are redacted from the saved report. Admins should still inspect suggested pages and use their own judgment.

## Verification

Run `./mvnw test` in `backend/edushare` and `npm test -- --maxWorkers=2` plus `npm run build` in `frontend`. The PDFs in `src/test/resources/ai-moderation/manual/` form a manual evaluation set for a configured live provider. Automated tests mock the AI service; they do not measure the model's detection accuracy.
