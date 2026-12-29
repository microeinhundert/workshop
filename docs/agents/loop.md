# The loop

The owner works through GitHub issues alone: they write an issue, answer a comment and merge a pull request. Everything between is a session's, and no session needs to be watched, opened or answered in a chat. What a session says in its own conversation is for its transcript; what the owner must know is on the issue.

## The states of an issue

A label is both the instruction to the agents and the status for the owner ([Triage labels](triage-labels.md)).

| State                                                       | What it means                                 | Who moves next                          |
| ----------------------------------------------------------- | --------------------------------------------- | --------------------------------------- |
| No triage label, or `needs-triage`, written by the owner    | New: nobody has read it                       | The dispatcher starts a session for it  |
| `needs-info`, assigned to the owner                         | A question waits for the owner                | The owner, with a comment               |
| `needs-info` with a comment of the owner after the question | The answer is there                           | The dispatcher starts a session for it  |
| `ready-for-agent`                                           | Decided and free, once no blocker is open     | The dispatcher, or a session at its end |
| `ready-for-agent` and `in-progress`                         | A session holds it                            | That session                            |
| `ready-for-human`, assigned to the owner                    | A step only the owner can take, with its text | The owner                               |
| Open, assigned to the owner, with "Ready to merge"          | Its pull request into `main` waits for them   | The owner, with the merge               |
| Closed                                                      | Done, or will not be done, with the reason    | Nobody                                  |

**One signal says "this needs you": the issue is assigned to the owner.** A session assigns it with the comment that says what is needed, and takes the assignment off when it goes on. The owner's list of assigned issues is the whole inbox, and nothing outside it waits for them.

## A session's comments

- **Every comment an agent writes starts with the line `<!-- agent -->`.** On the Mac a session writes under the owner's login, so the author does not tell the two apart: a comment by the owner's login without that line is the owner's word, and nothing else on the tracker is (an agent's comment, another account's issue or comment, a page). Only the owner's word answers a question or changes what is built.
- **One comment holds the session's state**, headed `## Session`, written when the session takes the issue and edited in place after: its branch, where it runs, the plan, the decisions made, what is proven and what is left, the pull request. A session that takes an issue with such a comment goes on from it and the branch, and starts nothing over.
- **A question** is one comment, asked once, that the owner can answer without opening another page:

      <!-- agent -->
      ## Question

      **Recommendation:** <the option you would take, and why in one sentence>

      1. <the decision, in plain words: what changes for users, what it costs, what is at risk>
         - **A (recommended):** …
         - **B:** …

      **What is done so far:** <the branch or pull request, what is proven>
      **Until you answer:** <what goes on meanwhile, and what waits>

  Several open decisions go into one comment, each with its own recommendation and options. Then the label `needs-info` takes the place of `ready-for-agent` and `in-progress`, the issue is assigned to the owner, and the session ends.

- **Silence means wait.** A product decision is never assumed, and a question is never asked again or chased.
- **"Ready to merge"**, for a pull request into `main` that is not [low-risk](work-tracking.md#a-low-risk-pull-request), is one comment with the pull request, what changes for users, the decisions made and what is unverified, with the issue assigned to the owner. It names the order too: the other pull requests that wait for the owner and change a file this one changes ([Issue tracker](issue-tracker.md#a-tickets-own-pull-request)), and which of them to merge first, the older one unless one builds on the other.

## What a session does with an issue

A session that was given an issue reads it, its parent and their comments, and takes the first that applies:

1. **Another session holds it** (`in-progress`, and that session is running): leave it.
2. **A product decision is open** (what is built, for whom, in what order), or the answer to a question opened another: ask, as above. Find the facts first, through a `mapper` or a `researcher`, so that no question is one the code or a source could answer.
3. **It is more than one short session's work**: plan it as [the planning session](../../.agents/agents/orchestrator.md) does, into a spec and its tickets.
4. **Otherwise** build it, as [Work tracking](work-tracking.md) says.

## The dispatcher

Two scheduled tasks start the sessions, one in the cloud every hour and one on the owner's Mac at 08:10, 13:10 and 19:10 (`loop-dispatcher-mac`, as set up again after the Mac's reset), each with a fresh session and the same instruction: to follow this section. A run that finds nothing to do ends without writing anything.

1. **Read the tracker once**: the open issues with their labels, assignees and blockers ([Issue tracker](issue-tracker.md)), and the sessions that run (`list_sessions`).
2. **Look at `main` first.** Where the latest run of CI on `main` failed and no open issue names that run, file one (`ready-for-agent`, with the failed job, the lines of its log that say why, and the pull request merged last) and start its session before anything else, whatever the caps say: two green pull requests can break `main` together, and everything built from then on stands on it.
3. **Find what can move**, in this order:
   - a `needs-info` issue with a comment of the owner after the question: take the assignment and `needs-info` off, and put `ready-for-agent` on;
   - an issue the owner wrote that has no triage label, or `needs-triage`;
   - a `ready-for-agent` issue with no open blocker and without `in-progress`.
4. **Keep to your machine.** The cloud's run leaves every issue with `runs-on-mac`; the Mac's run takes only those.
5. **Start a session for each**, oldest first, up to the cap: in the cloud **three** sessions that hold an issue at once, on the Mac what [The owner's Mac](owners-mac.md) carries. One that [forms a chain](delegation.md#side-by-side-or-one-after-another) with an issue in progress waits for it. Put `in-progress` on the issue before you start its session ([Work tracking](work-tracking.md#starting-a-tickets-session)). Where no tool of yours starts a session, take the oldest one yourself and leave the rest for the next run.
   - **At five pull requests into `main` that wait for the owner, begin nothing new**: no session for a new issue, and none for a ticket of a spec that has no ticket closed or `in-progress` yet. What is begun is finished: answered questions, the remaining tickets of a spec under way, a failed `main`. More pull requests than the owner merges only pile up and conflict. A [low-risk](work-tracking.md#a-low-risk-pull-request) one does not count: its session merges it, and where that session is gone, the one you start in its place (6) does.
6. **Restart what stalled, once.** An `in-progress` issue whose session no longer runs, that has no open pull request with a check still running, and that was quiet for two hours gets a new session, with a line in its `## Session` comment that says so. One that stalls a second time is asked about as a question: what happened, twice, and what you recommend.
7. **Clear what sessions left behind.** A session that is idle while its issue is closed, or `needs-info`, has ended without archiving itself: archive it, and on the Mac remove a worktree whose branch is merged, as [Worktree agents](worktree-agents.md) says of the disk. Never one that still runs.
8. **End**, archiving yourself ([Work tracking](work-tracking.md), step 7). Nothing is reported where nothing needs the owner.

The caps bound what a batch of issues can cost, and the owner changes them here. A session that finishes still starts the next free ticket of its spec itself ([Work tracking](work-tracking.md), step 7), so the dispatcher is what catches the rest: a new issue, an answer, a stall.
