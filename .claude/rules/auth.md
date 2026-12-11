---
paths:
  - src/services/sessionRefresh.ts
  - src/services/apiClient.ts
  - src/services/dodClient.ts
  - src/stores/authStore.ts
  - src/router/**
---

# Auth invariants

Short list of rules that must not be broken. Reasons and full flow are in `docs/auth.md`.

- Never call `logoutSession()` from code that holds the `session-refresh` lock. Call `revokeSession()` there.
- Call `POST /refresh` only through `refreshSession()`.
- Never build absolute cross-origin URLs for `/login`, `/callback`, `/logout`, `/refresh` or `/api/*`.
- `checkSession()` probes with plain `axios`, not `apiClient`.
- Never read login state from `document.cookie`. Ask the backend with a real API call.
- Register `attachRefreshInterceptor` before the error normalizers on `apiClient` and `dodClient`.
- Do not add an OIDC library.
