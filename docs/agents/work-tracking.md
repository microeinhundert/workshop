# Work tracking

Every change to the repository runs through an issue and ends in a pull request; the issues are the live status of the work, readable by anyone at any time.

**One ticket, one session.** A [planning session](../../.agents/agents/orchestrator.md) settles a piece of work with the owner, publishes it as a spec with its tickets, and ends. Each ticket is then built by a session of its own, and so is a change whose decisions are all made (a bug with a known cause, a papercut). The issue holds the state and the session does not, so any other session can go on from it.

The **base** is the branch a ticket's pull request merges into: the spec's branch for a ticket of a spec, `main` for one without.

**A ticket's session runs in the cloud**, where each has a machine of its own, so installs, tests and tool servers leave the owner's Mac. It runs on the Mac only where the ticket needs what is there alone: Unreal, a local tool or MCP server, or what a project's `AGENTS.md` keeps there; its body then says so. The steps hold in both places. In a cloud session nothing outlives the session but what is committed and pushed, so push before you end a turn, and every GitHub call takes its REST form ([Issue tracker](issue-tracker.md#a-tickets-own-pull-request)).

## The steps of a ticket's session

A subagent takes none of these steps but the building and checking it was briefed for: it commits on the branch its brief names and reports ([Delegation](delegation.md)).

1. **Take the ticket.** Read it and the spec it belongs to, with their comments; work without an issue gets one first (one per independently shippable piece, with acceptance criteria as task-list boxes and the [labels](triage-labels.md)). What to do with it, and when to leave it, is in [The loop](loop.md#what-a-session-does-with-an-issue). Work on a branch of your own cut from the base's tip, on the Mac in a [worktree](worktree-agents.md) of your own; where the ticket has a `## Session` comment, go on from it and its branch. Done when the ticket carries `in-progress` and its `## Session` comment names your branch.
2. **Build.** The ticket and the spec are where you start: read round them, and where the code or a better design speaks against them, build what serves the spec's problem best; the acceptance boxes still bind.
   - Go [red first](#testing-first), and have a change to Effect code [audited](delegation.md#the-effect-audit) before you commit it.
   - For work judged by eye, take the pictures the ticket asks for, or before and after from the views it names, look at each yourself and rework what falls short.
   - Every call the ticket leaves open and that is no [reason to ask](#when-to-ask) is yours: decide it, and list it in the pull request.
   - Tick a box once a passing check proves it, and comment when the plan or the scope changes. Work you find along the way gets an issue of its own and is left.
3. **Check.** Run the **ticket's checks**: the tests of what you changed (a file, a filter, or the package's suite where it has nothing narrower), the lint and type checks of the files you changed, and what the project's `AGENTS.md` adds for its tools, each under `time`. Run `npm run -s workspace:check` at the repository root before each commit, on the tree to be committed: it takes seconds, and sees across packages what no package's check sees, such as an export only tests import or a document line over the limit. The root check is CI's to run.
4. **Open the pull request** against the base, ready for review, since CI skips a draft. Its title has [the form of a commit's subject](../conventions/commits.md). Its body (the `pr` skill) lists the decisions you made, what is unverified, and each check's last line with its time; what is slow is read off there, and the slowest gets a ticket. It ends with a line of its own for every issue it touches: `Closes #<n>` for one it completes, `Part of #<n>: <what is still missing>` for one it does not.
5. **Watch the pull request until it is merged or closed.** From the moment it is ready for review it is yours: end your turn while you wait, and be woken, never poll.
   - **In a cloud session**, `subscribe_pr_activity` wakes you for its checks, its reviews and its merge (the merge is read from the tool's description and not tried yet: whoever sees the first one corrects this line).
   - **On the Mac**, the desktop app's Auto-fix is the watch. Read `mcp__ccd_pr__get_status` once the pull request is open, bind it with `mcp__ccd_pr__bind_pr` where it is not reported, and turn `auto_fix` on with `mcp__ccd_pr__set_monitor` where it is off (the owner asked for it on every pull request of a session, #3342). The app then wakes you on a failed check, a conflict or a review comment, and you watch none of these yourself.
   - **Where Auto-fix is not to be had** (the session has no such tools, as outside the desktop app; the status carries a `policy`; or the switch is refused, as for a pull request another account opened), the watch command below is the whole watch: it reports the failed check as well as the green run, and each time it wakes you, read the pull request's `mergeable_state` and its review comments too, since nothing else reports a conflict or a comment.
   - **One watch command either way**: `gh pr checks <number> --watch --fail-fast` in the Bash tool's `run_in_background`, started after each push. With Auto-fix it is there for the green run, which Auto-fix does not report. Once it is green, the waiter of [Issue tracker](issue-tracker.md#a-tickets-own-pull-request) reports the merge. Leave the app's `auto_archive_on_close` off: it would end the session at the merge, before step 7.
   - **A conflict** with the base is resolved on your branch with the `reconcile` skill, then pushed.
   - **A review comment** is answered like a failure: fix what holds, say why for what does not, push and wait again.
   - **Green** means that `Tasks`, `Coverage` and `Workflows` are all listed and passed, and into `main` `Title` too, which `main` requires beside them. `Coverage` is missing until the tests are through, since GitHub adds that job only then: wait again. Where no check is listed at all, CI has not started yet, or the pull request conflicts with its base and never will: merge the base into your branch (but never into that of a [release pull request](#a-low-risk-pull-request)).
   - **Red**: read the failed job's log, fix it, push and wait again, at most three rounds; after the third, you are [blocked](#when-to-ask). A failure your change cannot reach is run again once and filed as a papercut.
   - **A wrong title** is corrected by editing it: the job `Title`, run again by hand, reads the old one.
6. **Merge and close**, once it is green. A merge of yours is squashed, in the form [Commands and permissions](commands-and-permissions.md) gives.
   - **Into the spec's branch**, merge the pull request yourself. GitHub closes an issue only on a merge into `main`, so close the ticket by hand: its boxes ticked, a comment with what was built, the tests that cover it, what is unverified and the pull request, and [the issues that lean on it](#closing-an-issue) corrected.
   - **Into `main`, a [low-risk](#a-low-risk-pull-request) one**: merge it yourself, and put the same comment on the ticket, which is how the owner hears of it.
   - **Into `main`, any other** is the owner's to merge: say so on the ticket with ["Ready to merge"](loop.md#a-sessions-comments), and go on waiting for the merge.
7. **Clean up after the merge, and end.** After a merge into `main`, do what [After a merge into main](#after-a-merge-into-main) says. Then [start the sessions](#starting-a-tickets-session) of the issues that are free now, remove your worktree on the Mac (as [Worktree agents](worktree-agents.md) says of the disk) and your branch on the remote, and name the sessions you started in your `## Session` comment. A pull request that was closed unmerged gets a comment on its ticket saying so, and the same clean-up.
   - **Archive yourself as the last act**, since no setting does it: the app's archiving at the merge is off, because it would cut this step short. On the Mac call `mcp__ccd_session_mgmt__archive_session` with `"self"`, which ends the conversation; in a cloud session `archive_session` with your own id, as `get_session` gives it. The owner has agreed to this for every session that finished its ticket (#3342). A session that asked a question and ended archives itself the same way: the answer starts a new one.
   - **Before it, make sure nothing of yours is left**: no worktree, no branch on the remote that is merged or closed, no background command, no `in-progress` on an issue you no longer hold.

### A low-risk pull request

A ticket's session merges its own pull request into `main` when both of these hold. The owner merges every other one.

**The `merge-target` Policy finds it low-risk**, by what GitHub answers when you run the merge:

- **Tested as it will land**: `Tasks`, `Coverage`, `Workflows` and `Title` passed on its head commit, and its branch holds `main`'s tip. The branch is compared with `main` before the merge, not at it, so two merges at the same moment can land untested together; the run on `main` is what catches it.
- **Small**: it changes 1 to 15 files and at most 300 lines, added and deleted ones together.
- **Unopposed**: no reviewer's last word asks for changes.
- **Unguarded**: it changes no file that instructs an agent (the conventions and the MCP servers too), decides what one may do or checks its work (the settings of a check and what one passes over too), none that says what is installed or released (the release tool and the packages it is built from too), and none that CI cannot run. `LOW_RISK` in `tooling/harness/low-risk-merge.ts` lists the paths; a file moved out of one counts too.
- **No release**: a release pull request, on `changeset-release/<name>`, is always the owner's. The release workflow opens it and rewrites its branch, and no check ever runs on it: push nothing to it, wait for no check there, and hand it over as the `releasing` skill ([Releases](../conventions/releases.md)) says.

**You find nothing against it**, in what no Policy sees:

- **Nothing in it is judged by eye**, such as an interface, a scene or a picture.
- **It was reviewed with fresh context**, by Claude Code's own `code-review` skill, and no finding is left. The review covers the head commit that the merge names, a clean merge of `main` on top of it apart.

A refusal names the first rule that is broken. Where the branch is behind `main` or a check has yet to pass, mend that, wait for green and merge the new head commit. Where it is any other rule, the pull request is the owner's.

### A small fix

A change its ticket already decides, in one module, that changes no API, no setting and no behaviour a document states (a mesh's joint, a wrong number, a message) takes less: one test that fails first, where a seam reaches the change; one picture before and one after of the place itself, for work judged by eye; one audit round where it changes Effect code. A ticket that grows past one module or turns up a decision is no small fix.

### Testing first

Where the vendored `tdd` skill says to confirm the seams with the user, choose them yourself from the ticket and the code, and still go red first: each test fails for the missing behaviour before the code that passes it. The pull request, or a subagent's report, names each seam, what it catches and what it misses; a change to existing behaviour that no seam could reach is said so, never tested after the code in silence. An agent without the Skill tool reads `.agents/skills/tdd/SKILL.md`.

A test-only follow-up, for code already committed, cannot fail for missing behaviour: it proves each test's sensitivity by breaking the code it covers once (revert the line, flip the condition), watching the test fail for that reason and restoring the code, and names the break per test, or says the test's sensitivity is unverified where no break was tried. Where a plugin makes the breaks and not an edit of the file, set `fsModuleCache: false` in the package's test settings for those runs: Vitest's cache knows a plugin by its name alone, so every later break would show the first one's failure.

## When to ask

A session asks only when it is **blocked**: the ticket and the spec leave a product decision open, the change cannot be proven, three rounds of CI have failed, or a step is denied. Finish what does not hang on it and push it, then ask once, on the ticket, in the form of [The loop](loop.md#a-sessions-comments), and end. The owner reads issues and no session's conversation: nothing they must know is said in a chat alone.

## Starting a ticket's session

The planning session starts the first ones, and every ticket's session the next at its end; the owner has asked for these sessions (#3342).

- **Which.** The spec's open tickets with no open blocker and without `in-progress`, and after a merge into `main` the `ready-for-agent` issues that waited for what it closed: all that run in the cloud, and of those for the Mac as many as it carries ([The owner's Mac](owners-mac.md)). Several start together only where they pass [the test for side by side](delegation.md#side-by-side-or-one-after-another).
- **Say so first.** Put `in-progress` on the ticket before you start its session, so no other session and no run of [the dispatcher](loop.md#the-dispatcher) starts a second one.
- **The brief points; it does not retell.** It names the ticket, the base, the research notes and maps, and the earlier commits that matter.
- **In the cloud**, with `create_session`: `source_url` the repository, `source_revision` the base, which is pushed before, `environment_id` a cloud environment of `list_environments` where you run on the Mac yourself, and `model` the one of `.claude/settings.json`, since the session otherwise inherits yours. The desktop app's `start_session` with `target: "cloud"` is the second way; it takes no branch, so the brief has the session check out the base. (Read from the tools' own descriptions and not tried yet: whoever starts the first one corrects this line.)
- **On the Mac**, with `start_session`: a worktree of its own, `source_branch` the base, whose local copy you bring to the tip before (`git fetch origin <branch>:<branch>`), and the same `model`.
- **A ticket for the Mac while the Mac cannot be reached** waits for it: it is asleep or offline (from a cloud session `list_computer_folders` shows no folder of it online), or no tool of yours starts a session there. Nobody builds it in the cloud with the part that needs the Mac left out or unproven. Comment on the ticket that it waits for the Mac and since when, start every session that does not wait for it, and name it in your last message, so the owner knows what a running Mac would move. It carries the label `runs-on-mac`, so the next session that starts on the Mac finds it (`labels=ready-for-agent,runs-on-mac` in the list of [Issue tracker](issue-tracker.md)) and starts it, before its own work where it is a planning session and at its end where it is a ticket's.

## The spec's last ticket

Every spec ends in a ticket that all its others block. Its session works on the spec's branch itself, which nobody else writes any more, and takes the steps above with `main` as the base:

- **Review the whole branch** with Claude Code's own `code-review` skill at its default level, and fix the findings that hold.
- **Hold the whole against the repository**: do the projects, packages and modules still have one job each, does each new module's name say what it holds ([Modules](../conventions/modules.md#generic-code-apart-from-one-vendors-or-cases)), and do the borders still match what the work has made clear? What is wrong is fixed here, or gets an issue where it reaches further.
- **Run what CI cannot**, where a project's `AGENTS.md` names such checks.
- **Open the spec's pull request**: it closes the spec, gathers the decisions made and what is unverified from the tickets' pull requests, says plainly what is unfinished, and shows pictures before words where the work is judged by eye.
- **Sweep the open issues.** One whose work is finished closes with the pull request; one that is superseded, duplicated or abandoned closes now with a comment saying why (`wontfix` when it will not be done). Done when no open issue of the spec describes work that is finished, abandoned or out of date, but for what the pull request will close.

### Closing an issue

Whenever an issue is closed and for whatever reason, find the open ones that name it or wait for it (search for its number as [Issue tracker](issue-tracker.md) searches for a duplicate, and read its `dependencies/blocking`), and correct in each what no longer holds. One that waited for work that will not come now says what it waits for instead.

## After a merge into main

The session that opened the pull request does this when the merge wakes it (step 7). Where that session is gone, it has two more starts: the owner says that a pull request has merged, or a planning session begins. It comes before any other work.

- Run `npm run -s issues:stale`, which lists the open issues that look finished or left behind, each with its reason. It judges by boxes, blockers and pull requests alone, so read each issue before closing it, and close it with a comment linking the pull request. One that stays open says what the merge changed, and loses the blocker that will not come. Where a merged pull request was to close it and it is open on purpose, close it and open it again, which takes it off the list.
- Read the parent of each closed issue, up to the top one, and every issue that waited for it. Their text, and not only their boxes, says where the work stands now: what is built, what is decided, what comes next. No command sees a sentence that has stopped being true.
- Tell the sessions whose branches build on the merged one, with a comment on their issue, what `main` has now.

Done when the command lists nothing of the merged pull request's, and no parent describes as open what has landed.

## Papercuts

A papercut is any small flaw met along the way that is not the task itself but costs the next person time: a flaky or slow check, a misleading message, name or doc, a rough edge in the tooling, the UI, the agent harness or these instructions.

- **File it the moment you notice it, and go on**: one issue each, after checking for a duplicate, labelled `ready-for-agent` with its project label. Its body holds what a fresh session needs to fix it: where it is, why it hurts, what done looks like, and the issue it was found in. It is built in a session of its own, never in the one that found it.
- **One that stands in the ticket's way** is part of the ticket: fix it there and say so in the pull request.
- **A subagent** lists its papercuts in its report, each with where it is and why it hurts; the session that started it files them.
