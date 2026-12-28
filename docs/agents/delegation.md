# Delegation

The agents are in `.agents/agents/`, one Markdown file each (name, description, tools, model and effort in its front matter, its instructions below):

- [`orchestrator`](../../.agents/agents/orchestrator.md) (a Fable model) is the session that plans with the owner and hands work to the others. It runs as the main session, since a subagent has no owner to interview: start it with `claude --agent orchestrator` (its file then takes the place of Claude Code's own system prompt, and the root `AGENTS.md` still loads). A session started another way that comes to hand work to agents reads that file first and follows it: it holds which agent takes which ticket, the hand-off, the review and the merge.
- [`builder`](../../.agents/agents/builder.md) (an Opus model) builds a ticket that needs design judgement, and all visual and 3D work; [`worker`](../../.agents/agents/worker.md) (a Sonnet model) makes a change that is already decided.
- [`researcher`](../../.agents/agents/researcher.md) (an Opus model) answers a question from primary sources and writes the note; [`mapper`](../../.agents/agents/mapper.md) (a Sonnet model) maps code.
- [`verifier`](../../.agents/agents/verifier.md) (a Sonnet model) runs the gates of a merged tip and pastes their output; [`effect-auditor`](../../.agents/agents/effect-auditor.md) (an Opus model) audits a change to Effect code.

An agent file pins its model by ID and is the only instruction that names one, since the Agent tool takes only a family's alias. A session lists a new agent file from its next turn on, and keeps the definition of an agent it already listed until it starts again.

## Channels

Every agent but the orchestrator reaches the orchestrator the same way:

- **The report** goes through `SubagentHandback`, once, as the agent's last step. Text written at the end of a run is not delivered, whatever Claude Code's own notes to the agent say.
- **A question or a blocker mid-task** goes to the orchestrator with `SendMessage` and `to: "main"`, which reaches it also from an agent that another agent started; its first line is a whole sentence that says what is asked. Where the tool is deferred, load it with `ToolSearch` (`select:SendMessage`). The agent goes on with what does not hang on the answer, which arrives as a message at a later tool call. It is for what the orchestrator must decide or know now, never for progress.
- **The orchestrator is the adviser**, on a Fable model: a question the ticket and the spec leave open is put to it and never guessed.
- **A message from the orchestrator** arrives the same way, mid-task. It is the orchestrator's word and changes the brief; it is not the owner's approval of anything.
- **Where no answer comes**, the agent stops the part that hangs on it, finishes the rest and reports the question; the orchestrator answers it and resumes the agent.
- **Claude Code's advisor**, where the owner has set one (`/advisor fable`; Claude Code retires it on 5 January 2027 unless `CLAUDE_CODE_ENABLE_DEPRECATED_ADVISOR=1` is set) and an agent's tools hold `advisor`, may take a hard call first: the tool takes no input and reads the agent's transcript, so the question is written before the call.

## The attribution line of a commit

A commit ends with the attribution line of the session that writes it: Claude Code tells every session and every agent its own, for the model it runs on. An agent does as its brief says, so a line in a brief names a co-author that did not write the commit:

- **Whoever hands work out** puts no attribution line into a brief or a message to an agent.
- **An agent whose brief gives one** ends its commits with its own all the same, and says so in its report.

## The Effect audit

Every change that writes or changes Effect code, in any package and whoever wrote it, is reviewed by `effect-auditor`, scoped to that change's diff, before it reaches the session's branch; its findings that do not hold or hold partially are fixed in the same change, by whoever wrote it:

- **A `builder`** starts the auditor on its own diff before it commits, and reports the verdict.
- **A `worker`** starts no agent: the orchestrator runs the audit on the worker's commit before the merge, and sends the findings back to it.
- **A session that writes Effect code itself** runs the audit before it commits.

The audit runs at most twice on one change, which bounds its cost and not the code's quality:

- **Scope.** Brief it with the diff as a file and the worktree that holds the changed files, never the package (the auditor has no shell, so it cannot read a range itself), and resume the same auditor for the second round (it keeps what it read), on the fixes of the first alone.
- **Fix the kind, not the case.** Where a finding is one of a kind (a second input the same rule lets through), the fix changes the design that lets the kind through, such as a list of what is allowed in place of a list of what is refused, so the next round has nothing of that kind left to find.
- **After the second round.** A finding that is wrong for code the workspace has is still fixed before the merge. A finding about a case no code of the workspace reaches is filed as an issue and fixed as a papercut ([Papercuts](work-tracking.md#papercuts)), and the change merges.

Also run it before relying on the playbook for a new pattern.

## The light lane

A small fix takes the light lane, which its brief names: a change its ticket already decides, in one module, that changes no API, no setting and no behaviour a document states (a mesh's joint, a wrong number, a message). On it:

- **One test** that fails first, where a seam reaches the change; where none does, the report says so.
- **One picture before and one after** of the place itself, for work judged by eye.
- **One audit round** where it changes Effect code, its findings fixed without a second.
- **A report of a dozen lines**: the commit, each check's last line with its time, the pictures, what is unverified, the papercuts.

The batch gate ([Work tracking](work-tracking.md), step 3) still runs on what the lane leaves out. A ticket that grows past one module or turns up a decision leaves the lane: its agent says so, and the orchestrator briefs it anew.

## Skills for an agent with no user

A subagent that builds a ticket has no user to ask, so where the vendored `tdd` skill says to confirm the seams with the user, it chooses the seams itself from the ticket and the code, writes them down, and still goes red first: each test fails for the missing behaviour before the code that passes it. An agent without the Skill tool reads `.agents/skills/tdd/SKILL.md`.

Its report names each seam it chose, what it catches and what it misses, so the orchestrator can question the choice; a change to existing behaviour that no seam could reach is said so, never tested after the code in silence.

A test-only follow-up, for code already committed, cannot fail for missing behaviour: it proves each test's sensitivity by breaking the code it covers once (revert the line, flip the condition), watching the test fail for that reason and restoring the code, and its report names the break per test, or says the test's sensitivity is unverified where no break was tried. Where a plugin makes the breaks and not an edit of the file, set `fsModuleCache: false` in the package's test settings for those runs: Vitest's cache knows a plugin by its name alone, so every later break would show the first one's failure.

The `researcher` is the background agent the vendored `research` skill speaks of: it does the reading itself, in the foreground, and writes the findings file where and as the skill describes, from primary sources, each claim cited, saved where the repository keeps such notes.

Both skills stay as installed (`.agents/VENDORED.md`).

## How many agents

On the owner's Mac, what the machine carries bounds how many agents build or test at once: [The owner's Mac](owners-mac.md). An agent in a git worktree follows [Worktree agents](worktree-agents.md), which its session reads before it starts, resumes or removes that agent's worktree.
