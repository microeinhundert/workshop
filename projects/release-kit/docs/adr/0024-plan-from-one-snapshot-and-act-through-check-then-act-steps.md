# Plan from one observed snapshot; act through check-then-act steps; store no state

- Status: accepted
- Date: 2026-12-08
- Issue: #1281 (spec #1280; decided in #1247 and #1256)

## Context

A release run can stop at any point (a cancelled job, a runner lost, a registry error), and two runs can overlap. Some steps wait on a person: an npm version staged for approval may wait for days. A tool that remembers what it did in a store of its own must keep that store true to the world, which it cannot do across a run cut off mid-step.

## Decision

Each run observes one Project's durable state into one `ObservedState` snapshot (tags, GitHub Releases and Deployments, registry versions, each lane's current release, pending changesets, the open release pull request, the workspace graph) and computes its `ReleasePlan` with a pure `plan(config, state, event)`; both are Schemas, and every stage re-plans its own slice from fresh state rather than trusting an earlier job's plan.

It acts through steps (a closed union: `OpenReleasePr`, `Verify`, `Build`, `Publish`, `Tag`, `GitHubRelease`, `Deploy`, `Teardown`), each a probe that re-reads the fact it would create and an action.

Writes are conflict-tolerant: a fact that matches is done, one that differs fails naming both.

release-kit stores no state of its own, and never waits on a person outside GitHub: a staged npm version ends the run as awaiting approval.

Failures are typed in three classes: transient (retried inside the step), actionable (the job fails with an annotation naming the fix) and final (rejected, or an immutable version with different contents).

## Considered options

- **A state file or a database.** Rejected: one more thing to keep true, and wrong after any interrupted run.
- **Trusting the plan job's output in later jobs.** Rejected: the world moves between jobs, most of all between a staging and its approval.

## Consequences

- Rerunning a failed or cut-off run finishes the release; the scenario tests cut runs off after every step and check that the rerun converges, and a TLA+ model (#1282) checks the protocol.
- The planner is tested as tables, without any platform.
- The plan is still printed and written to the job output, for people and for the workflow's matrix.
