# generate-report — Appwrite Python Function

Generates private, downloadable PDF compatibility reports for completed **CVMatch AI** analyses using ReportLab (`cvmatch_core.reports`).

## Behavior
1. Verifies caller identity via `x-appwrite-user-id` + `x-appwrite-user-jwt` against Appwrite Auth (`Account.get()`).
2. Reads the `analyses` row using caller-scoped permissions and confirms `status == "completed"`.
3. Reuses an existing `reports` row and private PDF in Storage unless `regenerate: true` is passed.
4. Builds the PDF strictly from persisted TablesDB rows (`analyses`, `requirement_matches`, `recommendations`, `resumes`, `jobs`, `job_requirements`, optional `profiles`) — never invokes Google Gemini or alters saved scores.
5. Renders the PDF in memory via ReportLab (`cvmatch_core`) and uploads it to the private `reports` bucket with owner-only permissions, then records the `reports` row with Storage rollback on failure.

## Environment Variables
| Variable | Description |
|---|---|
| `APPWRITE_API_KEY` | Scoped server API key (`databases.read/write`, `files.read/write`) |
| `APPWRITE_DATABASE_ID` | Appwrite Database ID (default: `cvmatch`) |
| `APPWRITE_REPORTS_BUCKET_ID` | Private Reports Storage Bucket ID |

*`APPWRITE_FUNCTION_API_ENDPOINT` and `APPWRITE_FUNCTION_PROJECT_ID` are injected automatically by Appwrite runtime.*
