# The loop

The owner works through GitHub issues alone: they write an issue, answer a comment and merge a pull request. Everything between is a session's, and no session needs to be watched, opened or answered in a chat. What a session says in its own conversation is for its transcript; what the owner must know is on the issue.

## The dispatcher

Two scheduled tasks start the sessions, one in the cloud every hour and one on the owner's Mac at 08:10, 13:10 and 19:10 (`loop-dispatcher-mac`; the Linux machine has none, so a session there is started by hand), each with a fresh session and the same instruction: to follow this section. A run that finds nothing to do ends without writing anything.

1. **Read the tracker once**: the open issues with their labels, assignees and blockers ([Issue tracker](issue-tracker.md)), and the sessions that run (`list_sessions`).
2. **Look at `main` first.** Where the latest run of CI on `main` failed and no open issue names that run, file one (`ready-for-agent`, with the failed job, the lines of its log that say why, and the pull request merged last) and start its session before anything else, whatever the caps say: two green pull requests can break `main` together, and everything built from then on stands on it.
3. **Find what can move**, in this order:
   - a `needs-info` issue with a comment of the owner after the question: take the assignment and `needs-info` off, and put `ready-for-agent` on;
   - an issue the owner wrote that has no triage label, or `needs-triage`;
   - a `ready-for-agent` issue with no open blocker and without `in-progress`.
4. **Keep to your machine** ([Which one a ticket needs](environments.md#which-one-a-ticket-needs)). The cloud's run leaves every issue with a `runs-…` label; a local run takes only those with `runs-locally` or its own machine's label.
5. **Start a session for each**, oldest first, up to the cap: in the cloud **three** sessions that hold an issue at once, on a machine of the owner's what [it carries](environments.md#local-sessions). One that [forms a chain](delegation.md#side-by-side-or-one-after-another) with an issue in progress waits for it. Put `in-progress` on the issue before you start its session ([Work tracking](work-tracking.md#starting-a-tickets-session)). Where no tool of yours starts a session, take the oldest one yourself and leave the rest for the next run.
   - **At five pull requests into `main` that wait for the owner, begin nothing new**: no session for a new issue, and none for a ticket of a spec that has no ticket closed or `in-progress` yet. What is begun is finished: answered questions, the remaining tickets of a spec under way, a failed `main`. More pull requests than the owner merges only pile up and conflict. A [low-risk](work-tracking.md#a-low-risk-pull-request) one does not count: its session merges it, and where that session is gone, the one you start in its place (6) does.
6. **Restart what stalled, once.** An `in-progress` issue whose session no longer runs, that has no open pull request with a check still running, and that was quiet for two hours gets a new session, with a line in its `## Session` comment that says so. One that stalls a second time is asked about as a question: what happened, twice, and what you recommend.
7. **Clear what sessions left behind.** A session that is idle while its issue is closed, or `needs-info`, has ended without archiving itself: archive it, and in a local run remove a worktree whose branch is merged, as [Worktrees](worktree-agents.md) says of the disk. Never one that still runs.
8. **End**, archiving yourself ([Work tracking](work-tracking.md), step 7). Nothing is reported where nothing needs the owner.

The caps bound what a batch of issues can cost, and the owner changes them here. A session that finishes still starts the next free ticket of its spec itself ([Work tracking](work-tracking.md), step 7), so the dispatcher is what catches the rest: a new issue, an answer, a stall.
