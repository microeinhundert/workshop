# Builds do not depend on the lane; lanes name their source; snapshots are never promoted

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1255)

## Context

A lane is reached by different events: a merged release pull request, a push to a branch, a pull request, a manual run. Promotion moves a release from one lane to the next, and approval only means something if the next lane gets exactly what the previous one ran.

## Decision

Each lane names exactly one source in the configuration (`release`, `push: { branches }`, `pull_request` or `dispatch`), and the command line maps the event to the lanes it starts, failing when no lane accepts it. A build never sees a lane: the artifact of a release is the same for every lane, and promotion deploys that artifact along the `after` chain behind each lane's approval. Snapshot lanes (`push`, `pull_request`) stand alone: their snapshot releases are never promoted into a release lane, and they skip verification unless they opt in with `verify: true`.

## Considered options

- **Lane-specific builds** (a staging build, a prod build). Rejected: the release approved on one lane would not be the one deployed to the next.
- **Several sources per lane.** Rejected: which event a deployment came from would be ambiguous, and so would its version.

## Consequences

- Configuration that varies by lane is the platform's (a dist-tag, a Worker environment), never the artifact's.
- `after` may only chain release lanes, which the configuration check enforces at load.
- A preview built from a pull request can never reach prod without a release.
