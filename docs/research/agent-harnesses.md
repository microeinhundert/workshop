# How well-run projects set up their agent harnesses

Read on 2026-12-28 for [#3342](https://github.com/microeinhundert/workshop/issues/3342). T3 Code itself and `pingdotgg/t3code` are the subject of a second note; this one covers everyone else, and it does not compare them with this repository.

**How to read it.** Files are cited at the commit read, so a link shows what was read and not what is there today. _Stated_ marks what the project or its maker says. _Inference_ marks what I conclude from it. _Measured_ marks what I counted through GitHub's API. Line counts and sizes are measured.

## The short answer

1. **The root instruction file is getting shorter, and rules move to where they apply.** OpenClaw cut its file from 65,741 bytes (September) to 10.5 KB (December), OpenAI reports that one big file failed, and Effect holds 54 lines. Next.js (561 lines) and vinext (601) go the other way.
2. **A rule a machine can check leaves the prose.** It becomes a lint rule, a hook or a script whose message names the right command. This is the point on which the most projects agree.
3. **Agents run the narrowest check locally, and CI runs everything.** Several projects refuse the full test suite on the developer's machine.
4. **The author is never the only judge.** A reviewer with fresh context, often of another maker, reads the change. Its findings are hypotheses, and the number of rounds is capped.
5. **Sessions stay short where the issue, and not the session, holds the state.** The set-ups built for the least oversight give each issue its own run, keep progress on the issue or in the repository, let the run go on until the pull request is ready, and ask the person one prepared question at a time. See [Short sessions, unattended runs, cheap oversight](#short-sessions-unattended-runs-cheap-oversight).

## Short sessions, unattended runs, cheap oversight

The owner's problem: sessions live too long and need babysitting, and many tasks in parallel are daunting and slow.

**The limit is the person, and others have hit it.** OpenAI's engineers "could comfortably manage three to five sessions at a time before context switching became painful" ([Symphony post][symphony-post], 2026-04-27; _stated_). Mitchell Hashimoto ran one agent at a time during the workday and wanted no more ([his post][mitchell], 2026-02-05; _stated_, and ten months old). Harry Smaje runs over 12 T3 Code threads across three machines, and 19 Claude sessions slowed a 24 GB MacBook, mostly through their MCP processes ([his post][smaje]; _stated_).

### What keeps a session short

| Mechanism                    | Who                                                              | How it works                                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One run per issue            | [OpenAI Symphony][symphony-workflow]                             | Each issue gets its own workspace and agent. The sample file allows 10 agents and 20 turns.                                                                                       |
| Progress on the issue        | [OpenAI Symphony][symphony-workflow]                             | One comment, `## Codex Workpad`, holds plan, acceptance criteria, validation and notes. It is edited in place, so a new run continues from it.                                    |
| Rework starts over           | [OpenAI Symphony][symphony-workflow]                             | When a person asks for changes, the agent closes the pull request, deletes the workpad and starts on a fresh branch.                                                              |
| Scope creep becomes an issue | [OpenAI Symphony][symphony-workflow], [vinext][vinext-autopilot] | An improvement outside the scope is filed as an issue of its own and the run goes on.                                                                                             |
| One feature at a time        | [Anthropic, long-running agents][anthropic-long] (2025-11-26)    | A progress file, a feature list and git history carry the state. Each session reads them first and leaves a state fit to merge.                                                   |
| Fresh context per ticket     | [Matt Pocock's `implement-spec`][pocock]                         | Tickets form a graph. Each gets a new subagent in its own worktree, and one review runs at the end. Handovers are pointers to files, not retold context.                          |
| Stages joined by a file      | [John Nunemaker][nune-review]                                    | Review writes a ledger, `.nunebot/review.md`, with status and head commit. The pull request step reads it and discards one that belongs to another branch, base or merged change. |
| A defined end                | [John Nunemaker][nune-land], [legatum][legatum-ops]              | The landing step merges, watches the deploy, cleans up and says whether the session is safe to archive. For legatum, done means merged and cleaned up.                            |

**The counter-example.** Peter Steinberger wrote that a new session per task "is no longer needed" with GPT-5.2, because a model works faster once it has loaded the files; he ran 3 to 8 projects at once and committed to main ([his post][steipete-post], 2025-12-28; _stated_). That is one person's experience, a year old, with another maker's model. His current orchestration skill keeps one thread per repository, works that repository's items serially, and forbids orchestration for a single item ([skill][steipete-orch]).

### What lets a run reach a finished pull request alone

- **No prompts, inside a boundary.** Symphony's sample sets `approval_policy: never` with a `workspace-write` sandbox. It tells the agent that nobody is there, and that only missing tools, access or secrets are a reason to stop early ([WORKFLOW.md][symphony-workflow]). Anthropic measured that people approve 93% of permission prompts, which is its reason for auto mode. The same post reports that the classifier misses 17% of real overeager actions, so it is no replacement for review of high-stakes work ([post][auto-mode], 2026-03-25; _stated, maker's measurement_).
- **A written completion bar.** Symphony hands over only when the acceptance criteria are ticked, checks pass on the latest commit, and every comment, human or bot, is fixed or answered with a reason. Effect ends every step of its [pull request skill][effect-pr] in a gate, and runs each step in a fresh subagent where it can.
- **A default for each question.** Nunemaker passes `unattended`: the skill takes its recommended option and records the choice in the ledger ([skill][nune-review]). Pocock's `software-factory`, still marked in progress, has the rule that a run never waits for a human ([skill][pocock-factory]).
- **Events start the next round, not a person.** In [vinext's review flow][vinext-review], a review, finished checks or a new conflict each start a round in the sandbox that wrote the change. Failed jobs judged flaky are re-run at most twice, a silent review bot is asked again at most twice, and then the change is marked stalled.
- **Every loop has a cap.** Three review rounds ([Nunemaker][nune-review]), three rounds of review or CI fixes ([conduit][conduit]), three send-backs by the merge judge ([vinext][vinext-judge]). OpenClaw tells the agent to switch approach or report after two identical tooling failures or ten minutes without progress ([AGENTS.md][openclaw-agents]).
- **Claude Code ships this step.** [`/ship`][ship] opens the pull request, reviews it with `/code-review`, then watches it: it fixes failing checks, conflicts and comments, and leaves the merge to the person (its merge commands are blocked, though auto-merge on the host still applies). [`/steward`][ship] does the same for an open pull request without the review. It needs auto mode to run unattended, an open session, an awake computer and the branch checked out; it ends after seven days.
  - No watch starts in a background session, and a deny rule such as `Bash(git push *)` prevents one too. The page does not say what a narrower deny rule does.
  - During a watch, Claude's own pushes run with `core.hooksPath=/dev/null`, so the repository's git hooks do not run on them.
  - Auto-fix does the same from a cloud session, so it does not hold a local one. [PR Steward][steward] is the version for whole repositories, in beta on Team and Enterprise plans only, billed by tokens.

### What keeps many tasks cheap to oversee

- **The board is the overview.** In Symphony a person moves a ticket to `Todo`, reviews it in `Human Review`, and moves it to `Merging`; the agent does the rest. Some OpenAI teams saw landed pull requests rise by 500% in the first three weeks (_stated; no baseline or method given_). The cost: nobody steers mid-task, the result sometimes "completely missed the mark", and ambiguous work stays in interactive sessions ([post][symphony-post]). OpenAI does not maintain it as a product.
- **One screen of sessions.** Claude Code's [agent view][agent-view] (`claude agents`, a research preview) shows a row per background session with a one-line summary, groups `Needs input` and `Ready for review`, and the pull request's status. A dispatched session moves into its own worktree before it edits. It notifies when a session needs input, finishes or fails, but only while the view is open; the `Notification` hook fires too.
- **A question arrives ready to decide.** Steinberger's coordinator asks one decision at a time, with the behaviour in plain language, the proof so far, the trade-offs, a recommendation and the exact choices ([skill][steipete-orch]). legatum adds `needs-human` only when the work is reviewed and green, opens the comment with `Recommendation:`, and notifies once ([multi-agent.md][legatum-ops]).
- **One command says what is next.** Nunemaker's [`nunebot-next`][nune-next] changes nothing and answers with five short lines: the next step, the open decisions each with a pick, the status, whether it can merge, and which reviews ran on which commits.
- **The pull request is what the person reads.** Nunemaker's body starts with steps only he can do, then why, what changed with line counts by kind, and proof as real output ([skill][nune-pr]). Next.js requires a `### Verification` section that also says what was not run and why ([AGENTS.md][next-agents]). Symphony asks for a video walkthrough of a user-facing change.
- **Small and safe changes skip the person.** vinext's merge judge merges a fix that passes every fixed gate and both judges. It asks a maintainer above 350 source lines, or when a judge has a concern; no answer within a week leaves the change where it is ([merge-ready-fix][vinext-merge]).
- **One owner per wait.** The worker that opened the pull request watches its CI, and the coordinator does not poll the same thing ([skill][steipete-orch]). legatum ends the turn and lets the tool wake the session when CI or the review finishes.

**What this adds up to** (_inference_). The set-ups built for the least babysitting do not offer a better way to watch sessions. They remove the need: the issue holds the state, the run has a written end, every loop has a cap, and the person sees two things, a prepared question or a finished pull request. The evidence is stated experience. I found no controlled measurement of session length or of oversight time.

## Who works with T3 Code

Only people who say so themselves, with a public repository or post.

| Who                             | What they say                                               | How they set up agents                                                                                                            |
| ------------------------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| [Philipp Steinrötter][steinroe] | "T3 Code is the daily UI; Pi and Neovim remain available"   | Dotfiles through Nix. Shared skills pinned for Claude and Codex, repository actions in `t3.json`, remote machines over Tailscale. |
| [Glenn Reyes][reyes]            | "I do all my coding in T3 Code"                             | `AGENTS.md` of 7 KB, `CLAUDE.md` of 121 bytes, 4 skills linked for each tool.                                                     |
| [David Gasquez][gasquez]        | Works with "Zed, T3 Code, Codex, Claude Code, and Pi"       | `AGENTS.md` of 2.8 KB, 18 skills.                                                                                                 |
| [John Nunemaker][nune-repo]     | His setup script installs T3 Code and syncs its settings    | Short `AGENTS.md` (18 lines) and the `nunebot-*` skills described above.                                                          |
| [conduit][conduit]              | "T3 Code runs it from `t3.json` when it creates a worktree" | `AGENTS.md` of 402 lines, several agents at once on one machine, and small Dart tools instead of rules.                           |
| [legatum][legatum-ops]          | Dispatches cross-model reviews directly in T3 Code          | `CLAUDE.md` of 62 lines, an operations document of 462 lines and 91 KB, 9 reviewer and supervisor agents.                         |
| [linkedin-mcp-server][linkedin] | Its attribution example reads "in Claude Code via T3 Code"  | `AGENTS.md` of 26 KB, skills numbered by stage: triage, reproduce, verify.                                                        |
| [Harry Smaje][smaje]            | Over 12 threads on three machines                           | A worktree by default. Opus writes, a GPT model reviews read-only without seeing the author's conclusions. No repository linked.  |
| [Justin James][james]           | "the one app I keep open all day"                           | The current checkout, one thread per project, full access. No repository linked.                                                  |
| [Flavio Copes][copes]           | Uses five providers through it                              | One writer at a time in one checkout, because his repository forbids worktrees. Two reviewers of other makers for risky changes.  |

**What they share** (_inference_): T3 Code is the surface, and the harness stays in files every tool reads (`AGENTS.md`, linked skills, `t3.json` for setup). They split on worktrees, and several use a model of another maker as the reviewer. No maintainer of a large project was found who explains in writing a move to T3 Code.

## The repositories

### Size and shape

| Repository                    | Root instruction file | Beside the code          | Skills   | Hooks and other machinery                             |
| ----------------------------- | --------------------- | ------------------------ | -------- | ----------------------------------------------------- |
| [Effect][effect-agents]       | 54 lines, 3 KB        | none                     | 14       | none                                                  |
| [OpenClaw][openclaw-agents]   | 53 lines, 10.5 KB     | at least 31              | yes      | pre-commit freshness checks                           |
| [Ghostty][ghostty-agents]     | 40 lines              | 9                        | 1        | vouch list                                            |
| [tldraw][tldraw-agents]       | 228 lines, 14 KB      | none                     | 24       | Stop and PreToolUse hooks                             |
| [Bun][bun-claude]             | 249 lines, 18.7 KB    | at least 10, up to 87 KB | yes      | PreToolUse and PostToolUse hooks, source lints        |
| [pi][pi-agents]               | 161 lines, 19 KB      | none                     | yes      | pre-commit check                                      |
| [Zed][zed-agents]             | 186 lines, 12 KB      | 1 (`docs/`)              | 3        | custom Rust lints                                     |
| [workers-sdk][workers-agents] | 155 lines             | 8                        | yes      | custom lint rules, a reviewer bot                     |
| [opencode][opencode-agents]   | 237 lines, 21 KB      | 17                       | 7        | diff-only lint, triage workflows                      |
| [vercel/ai][ai-agents]        | 319 lines, 16.5 KB    | 3                        | 12       | format hook in three tools, guidelines with verifiers |
| [Next.js][next-agents]        | 561 lines, 34 KB      | 10                       | about 22 | lint rules, cloud sandboxes                           |
| [vinext][vinext-agents]       | 601 lines, 46 KB      | none                     | yes      | lint rules, merge judge                               |
| [openai/codex][codex-tree]    | removed on 2026-09-30 | 5                        | removed  | custom lint                                           |

"Beside the code" counts instruction files below the root. "At least" marks the two repositories too large for GitHub to list in full.

### Who merges, measured

GitHub's search, 2026-12-28. "Merged" counts pull requests merged since 2026-11-28. The other columns come from the 100 of those updated most recently, a sample that leans to recent and discussed ones. "Approved by another person" is an approving review by a non-bot account other than the author.

| Repository  | Merged | Median hours open | Median lines changed | Approved by another person | Reviewed by a bot |
| ----------- | ------ | ----------------- | -------------------- | -------------------------- | ----------------- |
| OpenClaw    | 16,514 | 1.4               | 75                   | 0                          | 0                 |
| opencode    | 4,087  | 1.2               | 84                   | 4                          | 98                |
| legatum     | 2,003  | 3.2               | 192                  | 0                          | 0                 |
| Effect      | 678    | 6.7               | 159                  | 0                          | 23                |
| vercel/ai   | 610    | 1.1               | 248                  | 71                         | 73                |
| Next.js     | 598    | 22.7              | 174                  | 29                         | 89                |
| Bun         | 564    | 21.8              | 348                  | 0                          | 98                |
| Zed         | 310    | 4.7               | 156                  | 81                         | 2                 |
| workers-sdk | 276    | 25.1              | 109                  | 99                         | 100               |
| vinext      | 271    | 12.8              | 443                  | 2                          | 81                |
| pi          | 211    | 0.3               | 191                  | 1                          | 0                 |
| tldraw      | 169    | 1.4               | 160                  | 19                         | 3                 |
| Ghostty     | 140    | 2.2               | 42                   | 61                         | 1                 |

- In vinext, the account `alcora-dev` wrote 92 of the 100 and merged 80. In Effect, `effect-bot` wrote 66 and merged 93. These accounts can act for a person, so the figures show who pressed the button, not who decided.
- `openai/codex` is left out: one export account writes and merges everything there at once.
- The numbers say nothing about quality, and a review outside GitHub does not show.

### openai/codex and OpenAI's own account

- **The guidance has left the public repository.** Commit [`18131270f`][codex-removal] (2026-09-30) deleted the root `AGENTS.md`, the `.codex/skills` and the environment file. No reason is given. The public repository is an export of another one, so the guidance probably lives on there (_inference_).
- **What the [last public version][codex-old] held** (320 lines): test one crate and never the whole workspace; ask before the full suite; modules under 500 lines; pull requests under 800 changed lines, 500 for complex logic; "resist adding code to codex-core"; a cap of 10K tokens on anything the model sees.
- **One nested file is a contract for reviewers.** The sandbox's `AGENTS.md` lists accepted limitations, so that a review does not raise them again.
- **Outsiders' code is not taken at all.** Only issues and analysis are ([contributing.md][codex-contributing]).
- **[Harness engineering][openai-harness]** (2026-02-11) describes a product of about a million lines and 1,500 pull requests with no hand-written code. One big `AGENTS.md` failed, because it crowds out the task, marks everything as important, rots, and cannot be checked. It became a table of contents of about 100 lines into a structured `docs/`, which linters and CI keep current.
- In the same post, custom lints carry the fix in their message, each worktree can start the app with its own logs and metrics, agents review agents, and people may review but need not. The team spent a fifth of its week cleaning up until it wrote down "golden principles" and let recurring agents open small clean-up pull requests. All of this is OpenAI's own account.

### anthropics/claude-code and Anthropic's guidance

- **The public repository** has a [`CLAUDE.md`][cc-claude] of 40 lines about one subject: hardening workflows that run Claude. A script in CI fails a workflow without the egress firewall, and exceptions sit in a table with their reasons.
- **[Best practices][cc-best]**: a prompt or `CLAUDE.md` is advice, a hook or deny rule is a guarantee. A line that Claude keeps missing belongs in a hook, and the reverse holds too. The most useful single line is the command that runs the check. A reviewer asked for problems always finds some, so fixing every finding ends in needless layers. Few hooks should block: at forty, most are preferences.
- **[Memory][cc-memory]**: under 200 lines per `CLAUDE.md`, because longer files "reduce adherence". Path-scoped rules load only where they apply. Imports do not save context. Since v2.1.277 Claude reads `AGENTS.md` by itself where there is no `CLAUDE.md`.
- **[Harness design][anthropic-harness]** (2026-03-24): one agent alone took 20 minutes and $9 and shipped a broken core feature; planner, generator and evaluator took 6 hours and $200 and shipped a playable one. Agents "reliably skew positive when grading their own work". With a stronger model the authors removed context resets and sprints and kept one evaluation at the end, because each part of a harness stands for something the model could not do. One example each, so an illustration and not a benchmark.
- **[Code Review][cc-review]** (2026-03-09): at Anthropic, pull requests with substantive review comments rose from 16% to 54%, engineers marked under 1% of findings wrong, and a review costs $15 to $25 on average. It does not approve.

### opencode

- [`AGENTS.md`][opencode-agents] asks for no compile checks while iterating, then one full check when the pull request is prepared. Tests refuse to run from the root. Unit tests are opt-in in the core packages, and running the code is the proof.
- `/learn` writes what a session found out into the nearest `AGENTS.md`, in one to three lines each. `/rmslop` cleans generated clutter.
- Workflows check the title and the linked issue, close and blank anything labelled `slop`, and each day close pull requests older than a month with fewer than two reactions. Team members are exempt.

### Next.js and vercel/ai

- **Next.js** keeps build and test policy in [`AGENTS.md`][next-agents] and puts conditional workflows into skills. A watch build takes 1 to 2 seconds against 60 for a full one (_stated_), and heavy tests go to cloud sandboxes with a local fallback. A lint-disable comment must carry a reason. Pull requests stay drafts until a person marks them ready.
- `pnpm pr-adopt` takes over a fork's pull request safely: it names the commit and every file, asks for confirmation, pins the commit, turns git hooks off and works in a throwaway worktree.
- **[Vercel's eval][vercel-eval]** (2026-01-27): on Next.js 16 APIs that were new to the model, agents passed 53% with no help and 53% with a skill, which was not used in 56% of cases. The figure was 79% with an instruction to use the skill, and 100% with an 8 KB index of the docs in `AGENTS.md`. The number of tasks is not given.
- **vercel/ai** pairs [guidelines][ai-guidelines] with verifiers (see [Mechanisms](#mechanisms-that-do-better-than-prose)), and runs the same format hook in Claude, Codex and Cursor. A decision record that a change contradicts stops the work.

### Effect

- One [file][effect-agents] with the layout, a table from kind of change to the narrowest check, and the generated files. Agents use the fast type checker, and the slow one is reserved for CI. Commands that could not run must be reported.
- The [pull request skill][effect-pr] has six steps: focused tests, simplify, review the whole diff until a pass finds nothing, clean up, validate, open.
- The instruction file was cut down in August 2026 ([#7471](https://github.com/Effect-TS/effect/pull/7471)) while maintenance skills were added ([#7476](https://github.com/Effect-TS/effect/pull/7476)). There are no hooks, permission settings or agent definitions.

### Matt Pocock's skills

- [`AGENTS.md`][pocock-repo] has 33 lines. Skills only a person may start are marked, and the rest are open to the model.
- `code-review` runs two reviewers side by side, one for standards and one for the specification, and does not merge their lists.
- `retro` looks back over a session: a rule broken mechanically becomes a deterministic check, "full stop"; a standards document is for judgement only and is read by the reviewer, not the implementer; `CLAUDE.md` is used "incredibly sparingly".
- `software-factory` puts brakes before speed: automated checks, automated review, human review, then one trigger at a time. "Accelerators without brakes make a slop cannon".

### Peter Steinberger's scripts and OpenClaw

- [`AGENTS.MD`][steipete-agents] is linked into each tool's home folder: "Skills own tool workflows. This file: hard rules only." A review by Codex runs before a change lands, until no finding is worth acting on.
- **OpenClaw's file shows how instructions grow** (_measured_): 35,679 bytes on 2026-06-01, 65,741 on 2026-09-01, 19,732 on 2026-11-01, 10.5 KB now.
- **Why it matters there:** over a cap of 20,000 characters, the agent saw only the head, a digest and the tail of the file. [#163325][openclaw-trim] cut it and moved the rules to their owners. A hostile review for lost rules found 23 dropped clauses, then 4, and they were put back.
- Two weeks later it had grown past the cap again, so [#176065][openclaw-size] added a check. A later cut ([#218864][openclaw-cut]) removed repeats that "gave different answers for the same workflow".
- Outsiders may have 20 open pull requests at most, a refactor alone is not accepted, and a change to a security-sensitive path needs a maintainer's command bound to that exact commit.

### Bun

- A [hook][bun-guard] refuses the wrong test and format commands and names the right one. Another formats each edited file, without touching imports, because that removed imports between two halves of an edit.
- A new test must fail on the released Bun and pass on the new build.
- [`REVIEW.md`][bun-review] was distilled from about 2,500 merged pull requests (_stated_). Every review suggestion, above all a bot's, is an unverified hypothesis.
- A workflow comments on each multi-line comment that an agent's pull request adds. Over 50 lints of the source tree run as plain tests, without a build.

### tldraw

- [Settings][tldraw-settings] of 64 lines: a short allow list, a Stop hook that formats all changed files, and a hook that blocks the wrong package manager and names the right command.
- `take` turns an issue into a pull request and stops only on an unanswered critical question. `shepherd-pr` fixes what it is at least 80% sure of, answers false positives, and leaves the rest to a person.

### workers-sdk and vinext

- workers-sdk tells authors to point at configuration and not copy it: "copied versions, rule lists, and counts become stale". [Scripts][workers-agents] are the authority on pull request text and dependencies. A bot implements, reviews or triages when a comment calls it.
- vinext has an [autopilot command][vinext-autopilot] from issue to merge, with a reviewer of another model, and a [merge judge][vinext-judge] since December 2026. No result of the judge has been published; its README says that watching `main` after a merge and recording outcomes are not built yet.

### Ghostty and Zed

- Ghostty's [AI policy][ghostty-policy]: disclose AI use, understand all of the code, and expect to be listed publicly for careless use. Maintainers are exempt, and Ghostty "is written with plenty of AI assistance". A vouch list decides who may contribute.
- Hashimoto's rule for growth: each line in `AGENTS.md` answers a real mistake of an agent, and a mistake earns an engineered fix ([post][mitchell]).
- Zed: rules are "traps to avoid", not "maps to follow", must be hit repeatedly, and are proposed in the pull request and added in a separate commit ([AGENTS.md][zed-agents]). Agents leave a marker that only the person removes, to confirm that they read the change. At most three open pull requests, and no autonomous agents.

### pi and conduit

- [pi][pi-agents]: several sessions share one checkout. Each commits only the files it changed, by explicit path, and never stashes, resets or cleans. The check takes a few seconds warm; the full suite runs in CI after the push. New contributors' issues and pull requests close by themselves until a maintainer admits them.
- [conduit][conduit]: rules turned into small tools, listed under [Mechanisms](#mechanisms-that-do-better-than-prose). No stash, because worktrees share it, and no plans or research in the repository.

## Where they agree

1. **Keep the root file to what every task needs, and point to the rest.** _Stated_ by OpenAI, OpenClaw, Anthropic, Pocock and workers-sdk; practised by Effect and Ghostty.
2. **Put a rule next to the code it governs.** Nested files in OpenClaw, opencode, Ghostty, Bun, workers-sdk and Next.js. _Practice_.
3. **Turn a checkable rule into a check.** _Stated_ by OpenAI, Anthropic, Pocock, vercel/ai and Hashimoto; practised by Bun, tldraw, vinext, Zed and workers-sdk.
4. **Say which narrow check fits which change, and leave the full suite to CI.** _Stated_ by Effect, Next.js, pi, vinext, codex (last public version), Steinberger and Nunemaker.
5. **Let somebody else judge, with fresh context.** _Stated_ by Anthropic, Pocock, Steinberger, vinext, legatum, Smaje and Copes.
6. **Check a finding before acting on it, and cap the rounds.** _Stated_ by Bun, Anthropic, conduit, Nunemaker and tldraw.
7. **Show evidence, and say what was not run.** _Stated_ by Next.js, Effect, vercel/ai, Nunemaker and Symphony.
8. **See the test fail before the fix.** _Stated_ by Bun, vercel/ai (reproduction before and after) and Nunemaker.
9. **Never touch another session's work.** No stash, reset or broad clean-up: pi, conduit, Nunemaker, legatum. _Stated_.
10. **Keep one copy of each skill and link it for every tool.** tldraw, vercel/ai, Next.js, Steinberger, Reyes. _Practice_.
11. **Hold strangers' AI pull requests to more than your own.** codex, Ghostty, Zed, pi, opencode and OpenClaw. _Stated_ policy.
12. **Take parts out again as models improve.** _Stated_ by Anthropic. The cuts at OpenClaw and Effect point the same way, though they give other reasons (_inference_).

## Where they split

| Question                           | One side                                                     | Other side                                   | Which has evidence                                                                                                                                                                                              |
| ---------------------------------- | ------------------------------------------------------------ | -------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Length of the root file            | Short map: OpenAI, Effect, OpenClaw, Ghostty                 | Long file: Next.js, vinext                   | Short. A [study][arxiv-context] found that context files do not generally raise success and add over 20% cost, and that repository overviews do not help. OpenAI and OpenClaw report failures of the long form. |
| Always loaded or in a skill        | Index in `AGENTS.md`: Vercel's eval                          | Skill: most others                           | Depends. For knowledge the model lacks, the index won 100% to 53%. For a workflow somebody starts, Vercel itself recommends skills.                                                                             |
| Worktrees or one checkout          | Worktrees: OpenAI, Pocock, Smaje, conduit, agent view        | One checkout: pi, Copes, James               | No measurement. pi needs strict rules on staging in exchange.                                                                                                                                                   |
| Who merges                         | A person: Next.js, Zed, Nunemaker, `/ship`                   | Agents: OpenAI, legatum, vinext              | No measurement of defects. All who let agents merge have fixed gates or a second model first.                                                                                                                   |
| Same model or another as reviewer  | Another maker: legatum, Smaje, Copes, Nunemaker, Steinberger | Same maker, fresh context: Anthropic, Pocock | None found that compares them. Fresh context has Anthropic's stated experience.                                                                                                                                 |
| Format on each edit or at the stop | Each edit: Bun, vercel/ai                                    | Stop: tldraw                                 | Bun met one real problem: import clean-up between edits.                                                                                                                                                        |
| Fix in the lint message            | Yes: OpenAI, Bun's and tldraw's hooks                        | Flag only: Zed                               | OpenAI's stated experience favours the fix. Zed's reason is about its lints.                                                                                                                                    |
| Checks while iterating             | Narrow checks: most                                          | None until the pull request: opencode        | None.                                                                                                                                                                                                           |
| Name the AI in the pull request    | Required: Ghostty, legatum, linkedin-mcp-server              | Unwanted: Next.js, tldraw, Steinberger       | A matter of policy.                                                                                                                                                                                             |
| Plans in the repository            | Yes: OpenAI, legatum                                         | No: conduit                                  | OpenAI states that it helps later runs; no measurement.                                                                                                                                                         |
| Fresh session per task             | Yes: Symphony, Pocock, Anthropic                             | No: Steinberger in 2025                      | Stated experience on both sides, the "yes" newer and broader.                                                                                                                                                   |

Two more studies temper the first row. [One][arxiv-khatri] ran 17 tasks in three repositories 288 times and found that the way context is supplied did not change correctness in a meaningful way. [Another][arxiv-categories] found that which kinds of instruction matter depends on the model. I read their abstracts only.

## Mechanisms that do better than prose

- **A size check for the instruction file** (OpenClaw, [#176065][openclaw-size]). A script reads the cap from the code that enforces it at run time, and runs in the pre-commit hook, the local check and CI.
- **Freshness checks picked by staged path** (same pull request). The pre-commit hook maps paths to the fast `--check` scripts that cover them, runs them side by side and prints the command that repairs a failure. It skips merges and rebases, and files with unstaged edits. Tried against 26 past first-push CI failures, it caught 5; 19 needed type checks or tests and stay in CI. It costs 0.2 to 9 seconds. _Maker's measurement_.
- **A refusal that names the right command** (Bun's [`pre-bash-guard.js`][bun-guard], tldraw's [settings][tldraw-settings]). A PreToolUse hook on shell commands matches the known wrong forms, exits with the denial and prints the correct call.
- **Guidelines with verifiers** (vercel/ai, [#24250][ai-verifiers]). Each guideline has file globs, rules with a fixed identifier and a severity. A script of the same name may check it, and may report only identifiers that the guideline defines. One command lists the guidelines that apply to the diff, another runs their verifiers. A failure is proof of a fault, a pass is not proof of its absence. Whether CI runs them is not confirmed.
- **Review rules mined from history** (Bun's [`REVIEW.md`][bun-review], vinext's concern list). Collect what maintainers pushed back on in merged pull requests, group it, and give it to the reviewer, not the author.
- **Source lints as tests without a build** (Bun, [`test/internal/source-lints`][bun-lints]). Where the linter cannot express a rule, a test reads the source tree. Two of them carry an inventory file of known cases.
- **A merge judge behind fixed gates** (vinext, [README][vinext-judge]). First, without a model: checks pass, nobody is assigned, the author is trusted, the change is not breaking and touches no guarded path such as workflows or lockfile settings. Then two judges with no access to the forge read the same commits, one for parity with Next.js and one for scope, and answer in a fixed JSON form. Any unknown value, concern or doubt goes to a person. A concern the author can fix is sent back, at most three times.
- **Two keys** (legatum, [multi-agent.md][legatum-ops]). No agent reviews or merges a change by its own model family. A list of cases stays with the person.
- **A ledger of evidence** (conduit's `tool/evidence.dart`, Nunemaker's `.nunebot/review.md`). Each check is recorded with the exact state it ran on; a later step refuses it when the code has moved on, and the pull request's proof section is written from it.
- **Is it broken on main too?** (Bun's `ci:errors`, conduit's `tool/known_failures.dart`). Failures are marked as new or already on `main`, so an agent does not chase someone else's.
- **CI's fast checks for this diff** (conduit's `tool/check_changed.dart`). One command runs what CI would run cheaply for the branch and names the jobs that it left out.
- **A friction log** (conduit's `tool/friction.dart`). One sentence per annoyance, kept locally; notes that recur are shown.
- **Hardening workflows by check** (Claude Code, [`CLAUDE.md`][cc-claude]). A script in CI fails any workflow that calls the model without the firewall and permission mode, with exceptions and their reasons in one table.
- **A workflow file per repository for unattended runs** (Symphony, [WORKFLOW.md][symphony-workflow]). States, limits, sandbox, set-up hooks and the prompt sit in one versioned file, so the runner itself holds no project knowledge.

## What could not be found or settled

- **Why OpenAI removed its public guidance** from `openai/codex`: the commit gives no reason.
- **Results of agents that merge.** Nobody publishes defects or reverts for vinext's judge, legatum or OpenAI.
- **How many agents run at once** in most of these repositories. Only Symphony's sample file, OpenAI, Smaje, Steinberger and Hashimoto name a number.
- **How much time a person spends per task.** No project publishes it.
- **Whether vercel/ai runs its verifiers in CI.** The one workflow I read, `ci.yml`, does not name them; I did not read the others.
- **T3 Code users among maintainers of large projects.** None found who says so in writing, beyond those in the table. People may say it on X, which I did not search.
- **Read only in part:** the [agent view][agent-view] page (its limits section was cut off) and the three studies (abstracts).

[symphony-post]: https://openai.com/index/open-source-codex-orchestration-symphony/
[symphony-workflow]: https://github.com/openai/symphony/blob/be10a1b79df723d6d7612b5651c8522704dafb2e/elixir/WORKFLOW.md
[openai-harness]: https://openai.com/index/harness-engineering/
[codex-tree]: https://github.com/openai/codex/tree/8eb11e410dab255ba2cb9ab4545b73e4805a3e1a
[codex-removal]: https://github.com/openai/codex/commit/18131270fe82ef947830840eb5d6923d4b82609f
[codex-old]: https://github.com/openai/codex/blob/4875084025582f9443afeb907e2aa20644241dda/AGENTS.md
[codex-contributing]: https://github.com/openai/codex/blob/8eb11e410dab255ba2cb9ab4545b73e4805a3e1a/docs/contributing.md
[cc-claude]: https://github.com/anthropics/claude-code/blob/83819c4d3b6d1bb188b5056a7e06dd41c49e0fdf/CLAUDE.md
[cc-best]: https://code.claude.com/docs/en/best-practices
[cc-memory]: https://code.claude.com/docs/en/memory
[cc-review]: https://claude.com/blog/code-review
[agent-view]: https://code.claude.com/docs/en/agent-view.md
[ship]: https://code.claude.com/docs/en/ship-command.md
[steward]: https://code.claude.com/docs/en/pr-steward.md
[auto-mode]: https://www.anthropic.com/engineering/claude-code-auto-mode
[anthropic-long]: https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents
[anthropic-harness]: https://www.anthropic.com/engineering/harness-design-long-running-apps
[opencode-agents]: https://github.com/anomalyco/opencode/blob/a8fe768419b218adf18861efc1f11dd5c4de6dad/AGENTS.md
[next-agents]: https://github.com/vercel/next.js/blob/a157e976a1d4e84e924461f0683387e2d8d32259/AGENTS.md
[vercel-eval]: https://vercel.com/blog/agents-md-outperforms-skills-in-our-agent-evals
[ai-agents]: https://github.com/vercel/ai/blob/7309a128ddb74a5a4506331ce6a1b88b55e369c4/AGENTS.md
[ai-guidelines]: https://github.com/vercel/ai/tree/7309a128ddb74a5a4506331ce6a1b88b55e369c4/.agents/guidelines
[ai-verifiers]: https://github.com/vercel/ai/pull/24250
[effect-agents]: https://github.com/Effect-TS/effect/blob/7c0143158d8ec06cb5bd4b5cc354a71400a803a8/.agents/AGENTS.md
[effect-pr]: https://github.com/Effect-TS/effect/tree/7c0143158d8ec06cb5bd4b5cc354a71400a803a8/.agents/skills/pull-requests
[pocock]: https://github.com/mattpocock/skills/blob/a4351dd7ce7ab86cc94a183efb05abaccbae2470/skills/engineering/implement-spec/SKILL.md
[pocock-factory]: https://github.com/mattpocock/skills/blob/a4351dd7ce7ab86cc94a183efb05abaccbae2470/skills/in-progress/software-factory/SKILL.md
[pocock-repo]: https://github.com/mattpocock/skills/tree/a4351dd7ce7ab86cc94a183efb05abaccbae2470
[steipete-agents]: https://github.com/steipete/agent-scripts/blob/77fc218f56e3bedcbb881d2bab529d34e83a0267/AGENTS.MD
[steipete-orch]: https://github.com/steipete/agent-scripts/blob/77fc218f56e3bedcbb881d2bab529d34e83a0267/skills/maintainer-orchestrator/SKILL.md
[steipete-post]: https://steipete.me/posts/2025/shipping-at-inference-speed
[openclaw-agents]: https://github.com/openclaw/openclaw/blob/b081bce0f963a0efae544a68aa699bf277a77cd5/AGENTS.md
[openclaw-trim]: https://github.com/openclaw/openclaw/pull/163325
[openclaw-size]: https://github.com/openclaw/openclaw/pull/176065
[openclaw-cut]: https://github.com/openclaw/openclaw/pull/218864
[bun-claude]: https://github.com/oven-sh/bun/blob/43ab102b1ac9af5b20e06553111791dacedea711/CLAUDE.md
[bun-guard]: https://github.com/oven-sh/bun/tree/43ab102b1ac9af5b20e06553111791dacedea711/.claude/hooks
[bun-review]: https://github.com/oven-sh/bun/blob/43ab102b1ac9af5b20e06553111791dacedea711/REVIEW.md
[bun-lints]: https://github.com/oven-sh/bun/tree/43ab102b1ac9af5b20e06553111791dacedea711/test/internal/source-lints
[tldraw-agents]: https://github.com/tldraw/tldraw/blob/4ef85f2787670b6eaaf5e4f94786dac1bac9bd93/AGENTS.md
[tldraw-settings]: https://github.com/tldraw/tldraw/blob/4ef85f2787670b6eaaf5e4f94786dac1bac9bd93/.claude/settings.json
[workers-agents]: https://github.com/cloudflare/workers-sdk/blob/caea5dc4a70d190546f15e0365df70dbe43340b2/AGENTS.md
[vinext-agents]: https://github.com/cloudflare/vinext/blob/6d6e74f32e6c47299d8017b157f761ba1a005e2d/AGENTS.md
[vinext-autopilot]: https://github.com/cloudflare/vinext/blob/6d6e74f32e6c47299d8017b157f761ba1a005e2d/.opencode/commands/autopilot.md
[vinext-review]: https://github.com/cloudflare/vinext/blob/6d6e74f32e6c47299d8017b157f761ba1a005e2d/.alcora/address-pr-review/README.md
[vinext-judge]: https://github.com/cloudflare/vinext/blob/6d6e74f32e6c47299d8017b157f761ba1a005e2d/.alcora/merge-judge/README.md
[vinext-merge]: https://github.com/cloudflare/vinext/blob/6d6e74f32e6c47299d8017b157f761ba1a005e2d/.alcora/merge-ready-fix/README.md
[ghostty-agents]: https://github.com/ghostty-org/ghostty/blob/bd736a58a0c0e8218f91a0fc33be3dd91f330b85/AGENTS.md
[ghostty-policy]: https://github.com/ghostty-org/ghostty/blob/bd736a58a0c0e8218f91a0fc33be3dd91f330b85/AI_POLICY.md
[mitchell]: https://mitchellh.com/writing/my-ai-adoption-journey
[zed-agents]: https://github.com/zed-industries/zed/blob/653d9b9fb1201edc55902db5996e190e260f720c/AGENTS.md
[pi-agents]: https://github.com/earendil-works/pi/blob/d5c6ac060b2949b62a0ff274da7e27fb10ed0cbb/AGENTS.md
[conduit]: https://github.com/cogwheel0/conduit/blob/58a7ce173edc646d49a956621a76a513c41ffbd0/AGENTS.md
[legatum-ops]: https://github.com/samcorcos/legatum/blob/9a2d3abc89b88e84e34a439b3a49b0ced9c1ad7f/docs/ops/multi-agent.md
[linkedin]: https://github.com/stickerdaniel/linkedin-mcp-server/blob/3e1baf7a3d63b8efd90c590c37e0d9bf5260074f/AGENTS.md
[steinroe]: https://github.com/psteinroe/dotfiles/blob/222a31ef89c509fc6a20a9d5e29efa13fbddd7d0/README.md
[reyes]: https://github.com/glennreyes/glennreyes.com/blob/86b6807d85e0ab0dfccf5cbd9b6f9406b9970f67/content/pages/uses.mdx
[gasquez]: https://github.com/davidgasquez/dotfiles/blob/a792e203b3217586b1128362c7b39ec4493335d9/README.md
[nune-repo]: https://github.com/jnunemaker/dotfiles/tree/1674248ad675915fab9b34f4572ae0457b4676d5
[nune-review]: https://github.com/jnunemaker/dotfiles/blob/1674248ad675915fab9b34f4572ae0457b4676d5/skills/nunebot-review/SKILL.md
[nune-pr]: https://github.com/jnunemaker/dotfiles/blob/1674248ad675915fab9b34f4572ae0457b4676d5/skills/nunebot-pr/SKILL.md
[nune-land]: https://github.com/jnunemaker/dotfiles/blob/1674248ad675915fab9b34f4572ae0457b4676d5/skills/nunebot-land/SKILL.md
[nune-next]: https://github.com/jnunemaker/dotfiles/blob/1674248ad675915fab9b34f4572ae0457b4676d5/skills/nunebot-next/SKILL.md
[smaje]: https://smaje.net/blog/t3-code-macbook-setup
[james]: https://digitaldrummerj.me/t3-code-setup/
[copes]: https://flaviocopes.com/t3-code/
[arxiv-context]: https://arxiv.org/abs/2602.11988
[arxiv-khatri]: https://arxiv.org/abs/2607.27250
[arxiv-categories]: https://arxiv.org/abs/2610.21421
