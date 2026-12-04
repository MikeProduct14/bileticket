# Passenger Scenarios Implementation Plan

> **For agentic workers** use superpowers:executing-plans. Steps use checkbox syntax for tracking.

**Goal** Implement FE-01–FE-13 of the supplied specification as repeatable passenger scenarios.

**Architecture** Extend the current search and checkout. A persisted model stores fictional orders with independent ticket operations. A focused experience module renders protected order, payment, ticket, receipt, refund, incident and support screens.

**Tech Stack** Existing vanilla JavaScript ESM, static HTML generator, Node test runner and Chromium.

**Spec** [Supplied specification](../../frontend-v0.6-spec.md).

## Global Constraints

- Money uses integer kopecks and the exact per-ticket scenario price.
- Free passenger input stays in the active form. Persisted scenarios contain fictional examples.
- Existing URLs, mobile search layout and version archives remain supported.
- FE-14 depends on approved pilot age and document parameters.
- Payment, issue, receipt, delivery, refund and travel rights have independent states.

## Review Focus

- Repeated or late events retain their original order and payment attempt.
- Reload, expired access and a second session hide protected content.
- A partial refund changes only its own ticket and money balance.
- Replacement difference refunds preserve the updated journey.
- Old booking snapshots continue through the route entry point.

## Tasks

- [x] Build src/journey.js with immutable scenario fixtures, per-order storage, access challenge, integer balances and guarded operation transitions. Test 150000/120000 replacement, 30000 returned + 20000 pending, 200/500 interruption, mixed issue and replay.
- [x] Build src/experience.js and src/assets/experience.css for the protected order and scenario screens. Validate per-ticket actions and linked request histories.
- [x] Connect existing checkout payment to the same persisted order, remove the 190 ruble fee line, expose scenario entry and static routes. Preserve inputs during checkout recovery.
- [x] Verify the supplied end-to-end passages on narrow and wide screens, refresh and repeat key actions. Record outcomes in CJM.md and design-qa.md.
- [x] Publish v0.6.0 with existing GitHub Pages archives after verification.

Verification on 2026-12-04 passed 49 Node checks and 34 Chromium scenario variants. FE-14 follows the conditional scope in the specification. Publication succeeded in GitHub Actions run 47285826204. Current and archived v0.6.0 pages and their modules match the verified build.
