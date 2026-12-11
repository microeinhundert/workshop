# The agent runs itself, the owner manages it through issues

- Status: accepted
- Date: 2026-12-10
- Issue: #1753, which holds the whole operating model and its build order. This decision changes who merges and where the guards hold; the root `AGENTS.md` describes the working rules that follow from it.

## Context

The owner started every agent session, said what it should do and merged every pull request. CI ran only on pushes to `main`, so a pull request was checked by nothing but the session that wrote it, and the guards (command policies, the protection of the harness configuration, the stop checks) were Claude Code hooks, which run only where a session loads the repository's settings. Maintenance waited for the owner to ask for it.

The owner wants to be the project manager instead: file issues, answer questions and read one digest a day, while the agent takes up issues, maintains the repository on its own schedule and asks only when it must.

Three facts of the platform shaped the decision:

- An agent's session acts on GitHub under the owner's login, so the owner gets no notification for what it does, and the author alone does not tell the two apart. GitHub does record that the action was performed through an app (`performed_via_github_app`), which the owner's own clicks in the GitHub UI are not.
- A Claude Code Project offers a coordinator, a thread per task with its branch and pull request, scheduled tasks and waking on pull request activity. Its threads load neither the repository's settings (so no hook, permission rule or environment variable) nor its MCP servers, take one model for all threads, and use the plan faster than single sessions do.
- The repository's plan cannot require a check, so GitHub cannot hold back a merge.

## Decision

The agent runs its own sessions, and GitHub issues are the only channel between it and the owner.

- **The agent merges its own pull requests.** It merges once every check on the pull request has passed and a review by an agent with a fresh context is answered; a trivial pull request skips the review. The owner merges only what the waiting list below holds.
- **The guards that matter are CI checks.** CI runs on every pull request: the gates, the stop checks of the harness configuration, the changeset check, and an owner-approval check for protected paths. A guard that is only a hook is a convenience of the sessions that load it. Since no check can be required, the merge gate is a command of `@microeinhundert/agent-kit` that reads the pull request's checks and refuses on a missing, running or failed one.
- **The owner's approval is told from the agent's by how it was performed.** The owner-approval check accepts the `owner-approved` label only when it was set through no app by the repository's owner, and runs from `main` so a pull request cannot change the check that judges it.
- **The agent waits for the owner on a closed list only:** a product or design decision with more than one defensible answer; anything that costs money or creates an account, secret or external resource; a production deployment or release of something users see; a destructive or irreversible step; a change to the agent's own permissions, guards or protected configuration; a breaking change to a published package's public API. A waiting issue is parked alone and the queue moves on.
- **GitHub is the memory of work in flight.** Each task the agent holds has its issue, a label and one state comment that a command keeps current, with a claim that expires. What the agent learns about working here goes into the agent instructions by pull request.
- **A bot speaks for the agent on issues.** The owner's own GitHub App posts through a workflow, so that an assignment or a mention notifies the owner. Three things notify: the morning digest, a question that blocks an issue the owner filed, and an emergency.
- **Plain scheduled sessions are the runtime.** A scheduled sweep session does the thinking for each task (triage, reading the code through CodeGraph, scoping the change and what it reaches) and starts a work session per scoped task, each on the model its kind of work needs. A session loads the repository's settings and MCP servers, so the hooks and CodeGraph work there as in a session the owner starts. No Claude Code Project is used.
- **Autonomous work has a budget.** Self-initiated maintenance stops at half of a week's usage and everything but the owner's priority issues at 85%; it never spends usage credits.

`@microeinhundert/agent-kit` is a private shared package that holds what is specific to this way of working. What is generic goes into the published harness kit.

## Considered options

- **The owner keeps merging.** Rejected: every piece of maintenance would wait for the owner, which is what the change is to end.
- **A Claude Code Project as the runtime.** First chosen for its coordinator and threads, then rejected by the owner on 2026-12-11: its threads load no hooks, permission rules or repository MCP servers, all threads share one model, which rules out a cheaper model for routine work, and a project uses the plan faster than single sessions. The queueing and dispatch it would have provided are commands of `@microeinhundert/agent-kit` instead.
- **Keep the guards as hooks only.** Rejected: a guard in CI holds wherever a change is written, by a session, a person or a tool that loads no settings.
- **Run the agent in GitHub Actions**, so that everything it does carries a bot's name. Rejected: all work would run on Actions runners and the cloud sessions' features would be rebuilt as workflow files.
- **A machine user for the agent.** Rejected: the usage allowance belongs to the owner's account, so a second account means a second subscription.
- **A required review by the owner on protected paths.** Not possible: the pull request's author and the owner share one login, and an author cannot approve their own pull request.

## Consequences

- Every pull request costs Actions minutes; a newer push cancels the older run.
- The owner-approval check rests on GitHub recording the app an action was performed through. If the owner sets the label through an app, the check refuses it.
- The merge gate is a convention the agent follows, not one GitHub enforces: a session that ignores the command can still merge. The checks themselves are visible on every pull request.
- A pull request that changes the owner-approval check or its data needs the owner, and takes effect only once merged.
- Until the pull request checks and the gate are on `main`, the owner merges.
