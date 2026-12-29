# A lane's intended release is its newest successful Deployment, and release-kit restores the platform's pointer

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1274, #1278 and #1279)

## Context

A lane's platform pointer (an npm dist-tag, an active Worker version, an image tag) can be moved by hand, by a late approval of an older version or by a failed run. Rollback and promotion need to know which release a lane should point to, without a store of their own (ADR 0024).

## Decision

A lane's **intended release** for a target is the release of the lane's newest successful Deployment. Every plan reads the platform's **current release** and compares it with the intended release; where they differ (drift, in either direction) release-kit moves the pointer back on its own: on npm with an OIDC `npm dist-tag add` from the reusable workflow (npm 11.21+, the trusted-publisher entry allowing dist-tags). A late approval of an older version is recorded as superseded (`inactive`), never as intended.

Rollback is a Deployment of an older release, through the same inputs and approval as a promotion; nothing is pinned, and the next version deploys as usual. Each Deployment's payload records the platform's handle.

## Considered options

- **The platform's pointer as the truth.** Rejected: a hand-moved or late-approved pointer would silently become the release of record.
- **Only reporting drift.** Rejected: a person would have to repair every drift by hand; release-kit reports only where there is no intended release or it left the registry.
- **A pin in the configuration for rollback.** Rejected: a pin outlives the incident it was for.

## Consequences

- Drift correction, promotion and rollback on npm are one `move dist-tag` step.
- A dist-tag read right after a write can be stale; the step's probe tolerates it.
- Deployments are never backfilled for versions released before release-kit; a lane without an intended release is only reported.
