# `StudioService` stays the facade over the feature services

- Status: accepted
- Date: 2026-11-26
- Issue: #224

## Context

`StudioService` (`projects/studio/apps/site/src/app/lib/studio-service.ts`) mostly renames operations of the feature services, so by
the deletion test it looks like a pass-through. An architecture review proposed folding it into its callers.

## Decision

The facade stays. It is the one interface the application's use cases are tested through: the `studio-service.*.test.ts`
suites run them over the real repositories, and the HTTP, RPC and MCP adapters call the same interface.

## Consequences

- A new operation is added to the facade as well as to its feature service.
- Reviews do not propose removing the facade because it renames; revisit it if tests stop using it as their way in.
