# Work tracking

Every change to the repository runs through issues and ends in a pull request; the issues are the live status of the work, readable by anyone at any time.

The five steps are the session's, which for handed-off work is the orchestrator ([Delegation](delegation.md)). A subagent, which is any agent another session briefed, commits on the branch its brief names and reports: it leaves the issues, the push, the pull request and every merge to that session, and its papercuts go in its report.

1. **Before the first edit**, find the issue that covers the work or file one (one issue per independently shippable piece, with acceptance criteria as task-list boxes, labelled with its triage role and its project label, `docs/agents/triage-labels.md`). Done when every piece of the planned work has an open issue.
2. **While working**, keep each issue current: tick an acceptance box once a passing test or check proves it; comment when the plan, scope or approach changes; file a new issue for work found along the way and link it as a sub-issue or blocker, papercuts included (below); add a blocker the moment one appears.
3. **When the work is done**, push the branch and open the pull request without waiting to be asked. The work is done when:
   - It is committed on its own branch off `main`, each subject in the form of [Commits](../conventions/commits.md).
   - The gates of the changed files pass, as the package's `README.md` ("Development") or `AGENTS.md` scopes them, and `npm run -s test:coverage` passes in every package whose source or tests changed (it holds the 90% thresholds of CI's `Coverage` job, which `npm run check` does not apply).
   - **A ticket runs its own checks; a batch is gated once.** A subagent that builds a ticket runs the **ticket's checks**: the tests of what it changed (a file, a filter, or the package's suite where it has nothing narrower), the format, lint and type checks of the files it changed, and `workspace:check`. The **batch gate** is every gate of this list, run once on the merged tip of the tickets merged since the last one: before each push, and at the end of a sitting. A project's `AGENTS.md` says what each is for its tools. A batch gate that fails goes back to the agent whose files the failure names; where it names none, the batch's merges are gated one by one until it does.
   - **Every check's time is written down.** A report gives each check's last line with how long it ran (`time <command>`), and the session notes the batch gate's times on the pull request's issue: what is slow is then read off, and the slowest gets a ticket.
   - `npm run -s workspace:check` passes at the repository root after every commit, a subagent's included: it takes seconds, and its Checks see across packages what no package gate sees, such as an export only tests import or a document line over the limit.
   - `npm run check` passes at the repository root, which CI runs again on the pull request. The root check can outlast a 10-minute tool call, so start it with `npm run -s check:agent` and wait for its verdict with `npm run -s check:agent -- wait` in a call with the tool's 600000 ms timeout, which exits with the check's status, or 124 while it still runs, then run it again. In a subagent that call is moved to the background after about 180 s ([Commands and permissions](commands-and-permissions.md), "A long wait in the background"): wait for its report, or name a shorter limit in seconds after `wait` (`npm run -s check:agent -- wait 150`): the `verifier`'s Policy takes that form, and refuses a variable before a command.
   - The `effect-auditor` findings are fixed, a subagent's Effect changes included ([Delegation](delegation.md) says who runs the audit).

   The pull request:
   - Its title has [the form of a commit's subject](../conventions/commits.md), since a squash merge makes it the subject on `main`.
   - Its body ends with a line for every issue it touches (the PR body follows the `pr` skill where the session has it): `Closes #<n>` for one it completes, its papercuts and sub-issues included, and `Part of #<n>: <what is still missing>` for one it does not. An issue of which nothing is missing takes `Closes`: with `Part of`, GitHub leaves it open.
   - Comment on each touched issue with what was built, the tests that cover it and a link to the pull request.
   - CI checks every pull request, and the `main` ruleset requires its `Tasks`, `Coverage` and `Workflows` jobs to pass and every change to `main` to arrive by a pull request. A workflow of its own checks the title in its job `Title`, on every push and every edit. Correct a wrong title by editing it: the same run started again reads the old one.
   - The owner merges into `main`; an agent may merge a pull request into any other branch ([Commands and permissions](commands-and-permissions.md)).
   - Done when the pull request is open and every issue links to it.

4. **Before finishing**, sweep the open issues: an issue whose work is finished closes with its pull request; one that is superseded, duplicated or abandoned closes now with a comment saying why (`wontfix` when it will not be done); every remaining open issue's labels, boxes, blockers and latest comment match the work as it stands. Done when no open issue describes work that is finished, abandoned or out of date, but for what the open pull request will close.

   **Closing an issue includes the issues that lean on it**, whenever it is closed and for whatever reason: find the open ones that name it or wait for it (search for its number as [Issue tracker](issue-tracker.md) searches for a duplicate, and read its `dependencies/blocking`), and correct in each what no longer holds. One that waited for work that will not come now says what it waits for instead.

5. **After the merge**, come back to the tracker. The owner merges after step 4, often when the session has moved on, so this step has two starts: the owner says that a pull request has merged, or a session begins and finds one of its own merged. It comes before any other work.
   - Run `npm run -s issues:stale`, which lists the open issues that look finished or left behind, each with its reason. It judges by boxes, blockers and pull requests alone, so read each issue before closing it, and close it with a comment linking the pull request. One that stays open says what the merge changed, and loses the blocker that will not come. Where a merged pull request was to close it and it is open on purpose, close it and open it again, which takes it off the list.
   - Read the parent of each closed issue, up to the top one, and every issue that waited for it. Their text, and not only their boxes, says where the work stands now: what is built, what is decided, what comes next. No command sees a sentence that has stopped being true.
   - Tell the sessions whose branches build on the merged one, with a comment on their issue, what `main` has now.

   Done when the command lists nothing of the merged pull request's, and no parent describes as open what has landed.

## Papercuts

A papercut is any small flaw met along the way that is not the task itself but costs the next person time: a flaky or slow check, a misleading message, name or doc, a rough edge in the tooling, the UI, the agent harness or these instructions.

- **File it the moment you notice it**, before going on: one issue each, after checking for a duplicate, labelled with its triage role and its project label and linked as a sub-issue of the issue being worked on (or as its blocker when it blocks). The issue being worked on is the nearest piece, not the umbrella issue of the session: GitHub refuses a parent's 101st sub-issue. It also refuses an eighth layer of sub-issues ("You can't add more than 7 layers"), after it has created the issue: link a papercut of a papercut that deep to the nearest parent that takes it, and name the issue it was found in in its body. Do not fix one silently inside unrelated work, and do not leave one only in a report, a comment or a commit message.
- **A subagent that cannot file issues** lists its papercuts in its report, each with where it is and why it hurts; the session that spawned it files them.
- **Once the planned work is done**, take the papercuts up in the same session, on the same branch and pull request unless one is large enough to ship on its own. One that will not be fixed closes as `wontfix` with the reason in the final sweep (step 4). Done when every papercut found is fixed or closed with a reason.
