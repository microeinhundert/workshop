# Approval belongs to the lane and is carried out by the target

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1252, #1259 and #1266)

## Context

Some lanes must not move without a person's sign-off (prod), others move on every push (staging, previews). Each platform offers a different gate: npm staging approved with two-factor authentication, GitHub environment reviewers, or nothing at all. On a private repository off GitHub Enterprise, environment reviewers are unavailable.

## Decision

A lane declares `approval: boolean`; the target carries it out in its own way inside `publish` or `deploy` (npm staging, environment reviewers). The state of an approval or a rejection lives in the GitHub Deployment statuses release-kit records under `<project>/<lane>`: `success` once approved, `failure` with the marker `release-kit: rejected` once refused. Where reviewers are unavailable, a manual run of the release workflow is the approval. A release awaiting approval keeps its GitHub Release as a draft until a run sees the approval.

## Considered options

- **Approval per target.** Rejected: a lane would move part of the way, with some targets approved and others not.
- **Approval only through GitHub environments.** Rejected: unavailable on this repository's plan, and npm's two-factor approval happens outside GitHub anyway.
- **State in a file or a database release-kit keeps.** Rejected by ADR 0024: release-kit stores no state.

## Consequences

- A rejected release is final for its lane, and its version is never reused.
- A person approves where the platform asks them to, and the next run reads the outcome from GitHub.
- The Deployment statuses are the audit trail of every lane.
