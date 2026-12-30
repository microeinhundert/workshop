# Work tracking

Every change to the repository runs through an issue and ends in a pull request. The issue holds the state and the session does not, so any other session can go on from it.

**One ticket, one session.** A [planning session](../../.agents/agents/orchestrator.md) settles a piece of work with the owner, publishes a spec with its tickets, and ends. Each ticket is then built by a session of its own, and so is a change whose decisions are all made (a bug with a known cause, a papercut).

The **base** is the branch a ticket's pull request merges into: the spec's branch for a ticket of a spec, `main` for one without.

**A ticket's session runs in the cloud**, and on one of the owner's machines only where the ticket needs what is there alone (Unreal, a local tool or MCP server, what a project's `AGENTS.md` keeps there): its body then says so, and its label which machine ([Which one a ticket needs](environments.md#which-one-a-ticket-needs)).

## What a session does with an issue

A session that was given an issue reads it, its parent and their comments, and takes the first that applies:

1. **Another session holds it** (`in-progress`, and that session is running): leave it.
2. **A product decision is open** (what is built, for whom, in what order), or the answer to a question opened another: [ask](#when-to-ask). Find the facts first, through a `mapper` or a `researcher`, so that no question is one the code or a source could answer.
3. **It is more than one short session's work**: plan it as [the planning session](../../.agents/agents/orchestrator.md) does, into a spec and its tickets.
4. **Otherwise** build it, by the steps below.

## The steps of a ticket's session

A subagent takes none of these steps but the building and checking it was briefed for ([Delegation](delegation.md)).

1. **Take the ticket.** Read it, its parent and their comments, and find that it is [yours to build](#what-a-session-does-with-an-issue). Work without an issue gets one first: one per piece that ships alone, with acceptance criteria as boxes and the [labels](issue-tracker.md#labels). Work on a branch of your own cut from the base's tip, in a local session in a [worktree](worktree-agents.md); where the ticket has a `## Session` comment, go on from it and its branch. Done when the ticket carries `in-progress` and its `## Session` comment names your branch.
2. **Build.** Where the code or a better design speaks against the ticket, build what serves the spec's problem best; the acceptance boxes still bind.
   - Go [red first](#testing-first), and have a change to Effect code [audited](../conventions/effect.md#the-effect-audit) before you commit it.
   - For work judged by eye, look at each picture yourself and rework what falls short.
   - Every call the ticket leaves open and that is no [reason to ask](#when-to-ask) is yours: decide it, and list it in the pull request.
   - Tick a box once a passing check proves it, and comment when the plan or the scope changes.
3. **Check.** Run the **ticket's checks**, each under `time`: the tests of what you changed, the lint and type checks of the files you changed, and what the project's `AGENTS.md` adds. Run `npm run -s workspace:check` at the root before each commit, on the tree to be committed. The root check is CI's to run.
4. **Open the pull request** against the base, ready for review, since CI skips a draft. Its title has [the form of a commit's subject](../conventions/commits.md). Its body (the `pr` skill) lists the decisions you made, what is unverified, and each check's last line with its time; the slowest gets a ticket.
   - **Every visual change shows a screenshot before and one after**, of the same screen at the same size, however small it is and also below the first screen. The one before comes from the base.
     - `npx --no-install repository-checks screenshots <folder> <n>` puts them into the pull request's "Artifacts" tab, from a folder of `before-<what>.png` and `after-<what>.png`; the body names the tab. Commit no picture for it.
   - **Where a public surface changed and no docs page has to**, a line of its own says why, `No docs change: <reason>`. CI reads it there, and "Ready to merge" repeats the reason, so that the owner sees it before the merge.
   - **It links the Claude session that made it**, where it has an address (`https://claude.ai/code/session_…`).
   - **It ends with a line for every issue it touches**: `Closes #<n>`, or `Part of #<n>: <what is still missing>`.
5. **Watch the pull request until it is merged or closed.** End your turn while you wait, and be woken, never poll.
   - **In a cloud session**, `subscribe_pr_activity` wakes you for its checks, its reviews and its merge.
   - **In a local session**, the desktop app's Auto-fix wakes you on a failed check, a conflict or a review comment: bind the pull request with `mcp__ccd_pr__bind_pr` where `mcp__ccd_pr__get_status` does not report it, and turn `auto_fix` on with `mcp__ccd_pr__set_monitor`. Leave `auto_archive_on_close` off: it would end the session before step 7.
   - **In a local session, also** run `gh pr checks <number> --watch --fail-fast` in the background after each push, since Auto-fix does not report a green run, and once it is green the waiter of [Issue tracker](issue-tracker.md#a-tickets-own-pull-request) for the merge. Without Auto-fix this command is the whole watch: at each wake read `mergeable_state` and the review comments too.
   - **A conflict** with the base is resolved on your branch with the `reconcile` skill. **A review comment** is answered like a failure: fix what holds, say why for what does not.
   - **Green** means that `Tasks`, `Coverage` and `Workflows` are all listed and passed, and into `main` `Title` too. `Coverage` is listed only once the tests are through. Where no check is listed at all, the pull request may conflict with its base: merge the base in (but never into the branch of a [release pull request](#a-low-risk-pull-request)).
   - **Red**: read the failed job's log, fix it and push, at most three rounds; after the third, you are [blocked](#when-to-ask). A failure your change cannot reach is run again once and filed as a papercut.
   - **A wrong title** is corrected by editing it; a run of the job `Title` by hand reads the old one.
6. **Merge and close**, once it is green, squashed, in the form [Merging](issue-tracker.md#merging) gives.
   - **Into the spec's branch**, merge it yourself. GitHub closes an issue only on a merge into `main`, so close the ticket by hand: its boxes ticked, a comment with what was built, the tests that cover it, what is unverified and the pull request, and [the issues that lean on it](#closing-an-issue) corrected.
   - **Into `main`, a [low-risk](#a-low-risk-pull-request) one**: merge it yourself, and put the same comment on the ticket.
   - **Into `main`, any other** is the owner's to merge: say so on the ticket with ["Ready to merge"](issue-tracker.md#a-sessions-comments), and wait.
7. **Clean up after the merge, and end.** Do what [After a merge into main](#after-a-merge-into-main) says, [start the sessions](#starting-a-tickets-session) of the issues that are free now and name them in your `## Session` comment, and leave nothing of yours behind: no worktree, no remote branch, no background command, no `in-progress`. A pull request closed unmerged gets a comment on its ticket saying so, and the same clean-up.
   - **Archive yourself as the last act** (the owner agreed to this for every session that finished its ticket or asked its question, #3342): in a local session `mcp__ccd_session_mgmt__archive_session` with `"self"`, in the cloud `archive_session` with your own id from `get_session`.

### A low-risk pull request

A ticket's session merges its own pull request into `main` when both of these hold. The owner merges every other one.

**The `merge-target` Policy finds it low-risk.** `LOW_RISK` in `tooling/harness/low-risk-merge.ts` holds the limits and the guarded paths, and a refusal names the first rule that is broken. The branch must hold `main`'s tip and its checks must have passed on the head commit: mend that and merge the new head commit. Where it is any other rule, the pull request is the owner's.

- **A release pull request**, on `changeset-release/<name>`, is always the owner's. The release workflow rewrites its branch and no check ever runs on it: push nothing to it, and hand it over as the `releasing` skill ([Releases](../conventions/releases.md)) says.

**You find nothing against it**, in what no Policy sees: nothing in it is judged by eye, and Claude Code's own `code-review` skill reviewed its head commit with fresh context (a clean merge of `main` on top apart) and has no finding left.

### A small fix

A change its ticket already decides, in one module, that changes no API, no setting and no behaviour a document states takes less: one test that fails first, where a seam reaches the change; one audit round where it changes Effect code.

### Testing first

Where the vendored `tdd` skill says to confirm the seams with the user, choose them yourself from the ticket and the code, and still go red first: each test fails for the missing behaviour before the code that passes it. The pull request, or a subagent's report, names each seam, what it catches and what it misses, and says so where no seam could reach a change.

A test-only follow-up, for code already committed, proves each test's sensitivity by breaking the code it covers once, watching the test fail for that reason and restoring the code, and names the break per test. Where a plugin makes the breaks and not an edit of the file, set `fsModuleCache: false` for those runs: Vitest's cache knows a plugin by its name alone, so every later break would show the first one's failure.

## When to ask

A session asks only when it is **blocked**: the ticket and the spec leave a product decision open, the change cannot be proven, three rounds of CI have failed, or a step is denied. Finish and push what does not hang on it, then ask once, on the ticket, in [the form of a question](issue-tracker.md#a-sessions-comments), and end. The owner reads issues and no session's conversation.

## Starting a ticket's session

The planning session starts the first ones, and every ticket's session the next at its end; the owner has asked for these sessions (#3342).

- **Which.** The spec's open tickets with no open blocker and without `in-progress`, and after a merge into `main` the `ready-for-agent` issues that waited for what it closed: all that run in the cloud, and of those for the machine you run on as many as it carries ([Local sessions](environments.md#local-sessions)). Several start together only where they pass [the test for side by side](delegation.md#side-by-side-or-one-after-another).
- **Say so first.** Put `in-progress` on the ticket before you start its session, so nothing starts a second one.
- **The brief** names the ticket, the base, the research notes and maps, and the earlier commits that matter.
- **In the cloud**, with `create_session`: `source_url` the repository, `source_revision` the base, pushed before, `environment_id` a cloud environment of `list_environments` where you run locally yourself, and `model` the one of `.claude/settings.json`, since the session otherwise inherits yours.
- **On the machine you run on**, with `start_session`: a worktree of its own, `source_branch` the base, whose local copy you bring to the tip before (`git fetch origin <branch>:<branch>`), and the same `model`.
- **A ticket for a machine you do not run on** waits for it: nobody builds it elsewhere with the part that needs that machine left out or unproven. Comment on the ticket that it waits and since when, and name it in your last message. The next session there finds it by its labels (`ready-for-agent` with `runs-locally` or the machine's own) and starts it.

## The spec's last ticket

Every spec ends in a ticket that all its others block. Its session works on the spec's branch itself, with `main` as the base:

- **Review the whole branch** with Claude Code's own `code-review` skill at its default level, and fix the findings that hold.
- **Hold the whole against the repository**: do the projects, packages and modules still have one job each, does each new module's name say what it holds ([Modules](../conventions.md#generic-code-apart-from-one-vendors-or-cases)), and do the borders still match what the work has made clear? What is wrong is fixed here, or gets an issue where it reaches further.
- **Clear the documents**: what the work wrote down to get here, such as a plan or a research note whose decision has landed, goes ([Documentation](../conventions/documentation.md#keeping-it-small)).
- **Run what CI cannot**, where a project's `AGENTS.md` names such checks.
- **Open the spec's pull request**: it closes the spec, gathers the decisions and what is unverified from the tickets' pull requests, says plainly what is unfinished, and shows pictures before words where the work is judged by eye.
- **Sweep the open issues.** Done when no open issue of the spec describes work that is finished, abandoned or out of date, but for what the pull request will close. One that will not be done closes as `wontfix` with a comment saying why.

### Closing an issue

Whenever an issue is closed, find the open ones that name it or wait for it (search for its number, and read its `dependencies/blocking`), and correct in each what no longer holds.

## After a merge into main

The session that opened the pull request does this when the merge wakes it. Where that session is gone, the owner's word that a pull request has merged, or the start of a planning session, brings it about. It comes before any other work.

- Run `npm run -s issues:stale`, which lists the open issues that look finished or left behind, each with its reason. Read each before closing it, and close it with a comment linking the pull request. One that stays open says what the merge changed, and loses the blocker that will not come. One that a merged pull request was to close and that is open on purpose is closed and opened again, which takes it off the list.
- Read the parent of each closed issue, up to the top one, and every issue that waited for it, and correct each sentence that has stopped being true.
- Tell the sessions whose branches build on the merged one, with a comment on their issue, what `main` has now.

Done when the command lists nothing of the merged pull request's, and no parent describes as open what has landed.

## Papercuts

A papercut is any small flaw met along the way that is not the task itself but costs the next person time: a flaky or slow check, a misleading message or name, a document that repeats the code or has gone stale, a rough edge in the tooling or these instructions.

- **File it the moment you notice it, and go on**: one issue each, after checking for a duplicate, labelled `ready-for-agent` with its project label. Its body holds where it is, why it hurts, what done looks like, and the issue it was found in. It is built in a session of its own.
- **One that stands in the ticket's way** is part of the ticket: fix it there and say so in the pull request.
- **A subagent** lists its papercuts in its report; the session that started it files them.
