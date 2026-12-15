# ElectroPro 2.4.26 — priority review fixes (candidate)

Scope: high / very-high review findings from 2.4.25. All changes below are limited to the public shell and runtime UI adaptation; the confidential calculation runtime is not committed to Git. No DB schema, auth policy, Excel table, coefficients, formulas or engineering defaults changed.

## Implemented
- URL is the source of truth: business menu, quotes, quote history, price list, business profile, dashboard categories, native screens and short-circuit panel. Refresh/direct links and native history are handled without remembering a conflicting last screen. Sidebar reflects business routes and bottom navigation follows actual URL.
- Cloud quotation trash: confirmation, recoverable deletion and restoration using existing per-user optimistic revision save; visible quotation numbers are never reused.
- Local project trash: confirmation, recoverable deletion/restoration, fallback empty project for last deletion, retain current tool when changing/creating project. Storage writes must succeed before project-list mutation; no automatic cross-device project synchronization is introduced.
- Compact list reused for circuits, breaker and saved lists as well as voltage; four columns, pagination, numeric isolation and no redundant upper mobile nav.
- First password-change submission: immediate busy indicator and locked button, mismatches and errors, recovery after successful password update followed by failed startup.
- Versioned changed resources and consistent cached shell; legacy automatic reload disabled while explicit update prompt remains. Keep user-specific storage unchanged.
- Existing formulas and quote totals preserved.

## Release gate
- **Contact / account requests:** still awaiting a business contact explicitly approved for public display. Do not publish a personal address or enable anonymous calculator access.
- **Browser acceptance:** cannot be represented as passed until the browser test is actually run. In the development environment the Chromium executable was missing and the separate cloud browser cannot reach the local server. Existing public page remains at the prior release until acceptance checks.
- Desktop project files could not be updated because the device was offline; user elected to continue on GitHub.
- Projects are browser-local, quotes are cloud-backed. Verify real offline/reconnect and cross-device quote behavior with a disposable authorized test account. Do not claim project cross-device synchronization.

## Run checks
- `node --test *.test.mjs` (unit tests; authorized-runtime test skips when private runtime not provided).
- `ELECTROPRO_RUNTIME=/private/path/runtime.mjs node --test runtime-priority.test.mjs` (tests real runtime transformation and project lifecycle in isolated VM; calculation prefix must match original).
- Start local server: `python -m http.server 8765` in repository root.
- Install Playwright and Chromium using its standard supported setup, then `ELECTROPRO_RUNTIME=/private/path/runtime.mjs python tests/browser-priority.py`. The browser test uses synthetic user and quotation fixtures, intercepts Supabase requests and never accesses production data. Do not add the private runtime or credentials to the repository.
- Verify 320/390/768 px and desktop, device back/forward, sign-in, password change, business subroutes, safe trash, quote PDF and explicit upgrade; test live offline with service workers enabled.
