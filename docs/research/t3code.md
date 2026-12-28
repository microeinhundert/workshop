# T3 Code: how it is used, and how its makers set up their own agents

Read on 28 December 2026 for [issue #3342](https://github.com/microeinhundert/workshop/issues/3342). The note describes T3 Code alone: it does not compare it with this repository's harness, and other projects' harnesses are in `agent-harnesses.md` beside it.

## The answer in short

- **The unit is one task, one thread, usually one pull request.** A finished thread leaves the list by itself, a running one is hidden, and Theo Browne goes back to an old one only for its context.
- **What lets a thread run alone is a written finish line, not supervision.** Full access by default, a skill whose name grants the permission to merge, a gate the agent checks itself, and a watcher that wakes the agent when CI or a review bot answers.
- **People oversee outcomes.** None of the 241 pull requests merged on 27 December 2026 carries a person's approval. What stands in for review is a second model, review bots, one required CI check of about two minutes, nightly builds and fast reverts.
- **Their harness is small in kinds and large in checks.** One `AGENTS.md` of 160 lines, one table of documents by area, five shared skills, no hooks of an agent, no subagent files, no permission file. The rules live in lint, in one command that checks what changed, and in review bots that read the same documents.
- **The rate has conditions and a price.** It rests on a nightly channel with many users, paid CI and review bots, and the owners' own discarded work: a third of the factory's finished pull requests in December were closed unmerged.

## How to read the sources

| Mark           | What it is                                                                                                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Source**     | A file of `pingdotgg/t3code` at commit [`59fc7667`](https://github.com/pingdotgg/t3code/tree/59fc7667fb6c95500af251c9563915728aa4738b) of 28 December 2026, or of another repository on that day |
| **Measured**   | Counted for this note through GitHub's API on 28 December 2026                                                                                                                                   |
| **Transcript** | A machine-made transcript of a video on a third party's page, read through a fetch tool that quotes it. The speaker's words, but a word may be misheard                                          |
| **Summary**    | A third party's summary of a video. It is the weakest source here: no claim rests on it alone without this mark                                                                                  |

The makers' own posts on X could not be read (HTTP 402), nor any video or its captions on YouTube. No video or post of theirs from November or December 2026 turned up: what they _say_ ends on 29 October 2026, and what they _do_ in December comes from the repository.

## Short threads that run alone, many at a time

### What keeps a thread short

- **One task, then a new thread.** Theo Browne, May 2026: "I don't want old context getting in the way." ([Transcript](https://www.usetranscribe.io/yt/xJaMTo2YgO8), 34:50, [video](https://www.youtube.com/watch?v=xJaMTo2YgO8) of 27 May 2026). He started over 100 threads on one project in five days (30:44), many of them a single prompt (31:55), and says a task ends up done in under ten minutes (40:11).
- **The user guide says the same.** "Use a separate thread for each task." (**Source**, [`docs/user/thread-sidebar.md`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/docs/user/thread-sidebar.md)). `AGENTS.md` adds "One request is one PR. Split only when asked."
- **An old thread is opened for its context alone.** "You need the context to fix something else" is the one reason he gives ([Transcript](https://sozai.app/transcript/using-ai-agents-wrong/) of "You're using AI agents wrong", [9 September 2026](https://finance.biggo.com/podcast/3425bc9e507bd8f7)).
- **A thread ends without a decision.** The server settles a thread when its linked pull request merges or closes, or after 7 days without activity; a new message brings it back (**Source**, `thread-sidebar.md`, "Settle, snooze, and archive").
- **A side question gets a side chat** (`/side`, `/btw`): it starts with the thread's context and leaves the thread's history alone (**Source**, same file, "Side chats").

### What carries context over

| Way                                      | What it hands on                                                                                                          |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `@` a thread, or drag it onto the prompt | A reference only. The new agent reads the old thread when it needs it (**Source**, `docs/user/composer.md`)               |
| `/fork`                                  | The conversation up to the last finished reply, in a new thread                                                           |
| `#` a pull request, an issue link        | The item itself; the pull request is the record of the work, not a plan file                                              |
| The `takeover` skill                     | Someone else's pull request, branch or thread: read it, count uncommitted work, treat the handoff "as context, not proof" |
| The `catch-up` skill                     | Back into an old thread: first whether the work is still needed, then a summary to read in 15 seconds with one next step  |

- **No plan or note is committed for the next agent.** "Do not commit implementation plans, research notes, or agent scratch files"; the issue or the pull request is the record (**Source**, `AGENTS.md`, "Plans and work artifacts").
- **Agents fetch context themselves.** Theo lets an agent search other threads rather than pasting between them ([Summary](https://finance.biggo.com/podcast/9cd56007f9f6cd22), 16 September 2026).
- **He turned off Claude Code's memory.** Of 45 memory files on his machine 26 were never read, and he judged about a third useful ([Summary](https://finance.biggo.com/podcast/bb1b56f140ee671f), 25 August 2026).

### What lets a thread run unattended

1. **No approval prompts.** The default permission mode is **Full access**: commands and edits without asking (**Source**, [`docs/user/permission-modes.md`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/docs/user/permission-modes.md)). Agents run on a separate Linux machine and not on the laptop in use ([Transcript](https://sozai.app/transcript/using-ai-agents-wrong/)), so the machine is what bounds the damage (my inference).
2. **Permission said once, in a phrase.** Theo publishes the skills he uses daily as [`t3dotgg/tstack`](https://github.com/t3dotgg/tstack) (first published 24 October 2026, last changed 14 December). ["full send"](https://github.com/t3dotgg/tstack/blob/HEAD/skills/full-send/SKILL.md) (56 lines) grants merging, a force push with lease on the task's branch and any test; ["full stop"](https://github.com/t3dotgg/tstack/blob/HEAD/skills/full-stop/SKILL.md) (58 lines) is the same and stops at a pull request ready to merge.
3. **A finish line the agent can check.** The merge gate of `full-send`: proof for every change in the diff, required checks green, each bot finding fixed or dismissed with a reason, no person asking for changes, branch up to date.
4. **When to ask, and when not.** Blocked means it cannot prove the change, cannot pass the gate, has an ambiguous goal or an action out of scope. Then it asks once, with a link, options and the recommendation first. "Decide everything else yourself and list those calls in the final report."
5. **Proof the agent makes itself.** Reproduce the failure, fix it, show the same steps pass, in the real app for anything visible. `AGENTS.md` has the agent do this pass without asking, on a free provider that replays recorded turns (`Replay (dev)`), so checking costs no model.
6. **The agent does not wait, it is woken.** `watch_pull_request`, "and end your turn. Do not poll or sleep." The server looks every 2 minutes and wakes the agent for a failed check, a review, a conflict or a merge, and gives up after 10 wakes in a row that were only comments (**Source**, `docs/user/source-control.md`, "Watch / babysit a PR").
7. **Review has a budget.** [`sol-loop`](https://github.com/t3dotgg/tstack/blob/HEAD/skills/sol-loop/SKILL.md): one reviewer of another model, at most 3 rounds (5 for security, data loss or concurrency), stop when only nits are left, stop and ask when review makes the pull request grow.
8. **It survives limits and restarts.** Threads go on after an update or a crash (on by default), and can resume when a usage limit resets (**Source**, `docs/user/updating.md`, `thread-sidebar.md`).

**How well it works, by his count:** of 32 threads told "full send", "27 merged without me having to look at them again" ([Transcript](https://viewrankai.com/tools/youtube-transcript/5Bmp9cz1JN8), 19:05, video of [26 October 2026](https://finance.biggo.com/podcast/8e41e2f0b5a7a374)).

### What keeps many threads cheap to oversee

- **The list is an inbox.** "All threads should be working or gone" (same transcript, 13:11). Opening a thread has one goal, to close it: merge, answer, or decide the work is not needed ([Summary](https://finance.biggo.com/podcast/fc37ed5cc8193fef), 29 October 2026).
- **A running thread is out of sight.** It collapses into a **Working** section, also while it waits for a subagent or a watched pull request, and comes back to the top when it finishes, fails or asks (**Source**, `thread-sidebar.md`, "Working section").
- **He does not watch.** An open thread will not finish any faster, so he works on something else until it is done ([Transcript](https://sozai.app/transcript/using-ai-agents-wrong/)). Notifications stay off, and he looks when he chooses ([Summary](https://finance.biggo.com/podcast/edd2a2fc77a07445), 14 October 2026).
- **Agents look first.** "I want you to derisk the merge button": a person opens the pull request only after several agents are fairly sure of it (same transcript).
- **What he reads is the reply, not the diff.** Whoever looks at the code more than at the conversation about it is, in his words, "already behind" ([Transcript](https://www.usetranscribe.io/yt/xJaMTo2YgO8), 46:40).
- **The report is made to be skimmed.** Link, merge commit, proof, decisions made. A pull request leads with the problem in plain words and never with a list of what changed ([`file-pr`](https://github.com/t3dotgg/tstack/blob/HEAD/skills/file-pr/SKILL.md)).
- **Starting is cheap too.** `Cmd+Enter` sends a new thread and opens the next draft; most of his prompts are "two sentences or less" (same transcript as above, 32:58).

**Not found:** how many minutes either maker spends per thread. **Still a problem for them:** "I start too many threads and I get lost sometimes." (Transcript, 9 September 2026).

### What the numbers show

All **measured**; the two makers' rows are samples of their latest merged pull requests, not the whole month.

| Merged pull requests                          | Everyone, 27 Dec | Theo Browne, latest 50 (24 to 27 Dec) | Julius Marminge, 144 (26 and 27 Dec) |
| --------------------------------------------- | ---------------- | ------------------------------------- | ------------------------------------ |
| Merged                                        | 241              | 50                                    | 144                                  |
| Median time from opening to merge             | 14 hours         | 36 minutes                            | 23 minutes                           |
| Merged within the hour                        | 63               | 29                                    | 127                                  |
| Median size, lines added and removed          | 57               | 86                                    | 92                                   |
| Median files changed                          | 2                | 3                                     | 3                                    |
| Merged by its own author                      | 87               | 50                                    | 144                                  |
| Approved by a person                          | 0                | 0                                     | 0                                    |
| Closes an issue                               | 76               | 1                                     | 120                                  |
| Own pull requests open at once, median (most) | not counted      | 4 (11)                                | 3 (8)                                |

From 1 to 27 December Theo merged 452 of his own pull requests and Julius 1,828, of which about 1,412 came from his factory (below). The time from opening to merge leaves out the thread's work before the pull request. The last row is my estimate of parallel work, counted inside the sample, so it is a lower bound; threads themselves are not public.

## 1. What T3 Code is today

T3 Code is an interface over other makers' agents, not a harness: "A harness turns an LLM into an agent", and T3 Code drives those (**Source**, [`docs/user/faq.md`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/docs/user/faq.md)). It is MIT-licensed, at version 0.1.18 of 26 December 2026, with a nightly about every six and a half hours (**measured** from the release list).

- **Agents.** Claude Code, Codex, Cursor, OpenCode, Grok Build, Antigravity, Kiro, Pi, Muse Code, fx, GitHub Copilot and any agent that speaks ACP, each on the user's own subscription or key.
- **Model of work.** An _environment_ is one running server and its machine; a _project_ is a folder in it; a _thread_ is a durable conversation with its work history; a _turn_ is one round. A thread can change its model or agent midway (`docs/internals/00_glossary.md`, `README.md`).
- **Worktrees.** Chosen per thread, or as the default through `defaultThreadEnvMode` in a `t3.json` in the repository. The same file names a setup script for each new worktree and scripts that stop or run when a thread settles. Threads in one checkout share its branch, and T3 Code blocks a branch switch while one runs. Clean-up by age, by merge or by settling is there and off by default (`docs/user/t3-json.md`, `project-settings.md`).
- **Checkpoints and diffs.** A hidden git ref per turn, for a diff of that turn alone and for going back to before a message, with or without the files. Comments on lines of a diff go back to the agent as one message (`docs/user/diffs.md`, `composer.md`).
- **Pull requests.** Commit, push, open, review, merge and stacks inside the app, on GitHub, GitLab and other hosts; watching as described above. The row of git buttons is hidden by default (`docs/user/source-control.md`).
- **Permission modes.** Supervised, Auto-accept edits, Auto (the provider's own review) and Full access, the default. A subagent never has more than its parent (`docs/user/permission-modes.md`, `subagents.md`).
- **Plan mode.** It exists as an _interaction mode_ apart from permissions, for providers that produce a plan card (`docs/internals/00_glossary.md`, `03_providers.md`). The user guide has no page for it.
- **Subagents.** Those a provider starts itself, and `delegate_task`, which hands work to another model, worktree or machine as a thread of its own (`docs/user/subagents.md`).
- **Workflows** (in Labs, off by default). TypeScript files that chain agents, code, schedules, webhooks, issue triggers and questions to a person into one run that survives restarts, with typed results, limits on parallel runs and a list of runs that need the user (`docs/user/workflows.md`; [#38882](https://github.com/pingdotgg/t3code/pull/38882), merged 23 November 2026).
- **Remote and phone.** The agents run where the server runs; desktop, web and phone apps are clients of it, over the local network, Tailscale or T3's tunnel. The phone gets push alerts when an agent finishes, fails or asks (`docs/user/remote-access.md`, `mobile-notifications.md`).

## 2. How its makers and visible users work

### Theo Browne

- **Parallel or not has changed.** In May he ran nearly every thread alone on `main` and said of parallel work "there's no way you're productive" ([Transcript](https://www.usetranscribe.io/yt/xJaMTo2YgO8), 30:44). By September he ran many threads on a Linux machine, at times more than 40 agents ([Transcript](https://sozai.app/transcript/using-ai-agents-wrong/)). In December 43 of his 50 sampled branches carry T3 Code's own `t3/` prefix (**measured**), which is how it names a new worktree's branch.
- **Worktrees are a compromise.** He does not think they are "the best solution to a lot of the problems", but good enough where the file system copes (same September transcript).
- **Prompting.** Short, by voice, with what he wants, what he does not understand and leave to push back; an explicit early exit, such as to stop and say so when a simple fix turns up (same transcript).
- **Planning.** By talking it through first. "Plan mode is a little too restrictive." (May transcript, 21:05).
- **Review.** A second model before the pull request, then bots, then a proof from the running app: "Green mocked tests don't prove the user experience" ([Transcript](https://viewrankai.com/tools/youtube-transcript/5Bmp9cz1JN8), 17:13).
- **Merging.** By the agent, when he said so. "Safety nets, not guard rails": a nightly build, feedback within hours and quick reverts (September transcript). One example (**measured**): [#66778](https://github.com/pingdotgg/t3code/pull/66778) merged at 00:21 on 27 December and its revert [#66815](https://github.com/pingdotgg/t3code/pull/66815) at 00:40, three minutes after it was opened.
- **Models.** Claude Opus writes and GPT reviews: Opus 5.5 is "a much better collaborator", the OpenAI model "grabs onto the problem and doesn't let go" (October transcript, 6:14). In December most of the 50 sampled pull requests name Claude Opus 5.6, some GPT-6.3 Astra, and several say Gemini 4 Neon wrote the text (**measured**).

What he deliberately leaves out or limits:

- **Generated instruction files.** In February he told people to delete them ([video](https://www.youtube.com/watch?v=GcNu6wrLTJc), 23 February 2026, which I could not read). What he keeps is hand-written and about intent: "there are no file paths" in it (May transcript, 25:57).
- **Skills, then few and his own.** "I have almost zero skills installed" in May (25:19); by October a handful he wrote from what he kept repeating, called by saying their name.
- **Nested reviewers.** A reviewer starts no subagents, "otherwise this gets nested real real fast" (October transcript, 5:44).
- **Memory files** and **notifications**, as above.

### Julius Marminge

- **In May he steered and read.** "I mostly like to steer the agents", and of his workflow's bottleneck: "Currently that is like review." ([Kent C. Dodds's podcast](https://kentcdodds.com/chats/07/08/speed-prioritization-and-maintainability-product-engineering-with-julius-marminge), 6 May 2026, with transcript).
- **Since 10 November he runs a factory**, a set of workflows on his own machine whose pull requests end in "Run by the t3code factory" (first: [#33805](https://github.com/pingdotgg/t3code/pull/33805)). It made 136 of the 144 pull requests in his sample (**measured**).
- **What one run does**, as its pull requests show ([#65411](https://github.com/pingdotgg/t3code/pull/65411)): reproduce the issue on `main` with a failing test on a branch of its own, fix it, have two models review each on its own, capture before and after in the real app, let another model check that proof, measure speed, list what is _not_ shown and _not_ in the change, merge.
- **Roles.** In all 136: GPT-6.3 Astra and Claude Opus 5.6 review apart, Astra captures the proof and Opus checks it. Opus 5.6 wrote 120 and Claude Fable 5.2 wrote 16 (**measured**).
- **Its waste is part of it.** In December about 671 factory pull requests were closed unmerged beside the 1,412 merged (**measured** by a text search, so approximate).

The factory's own definition is not in a public repository I could find, so when it asks him, and whether he reads a change before it merges, is unknown.

### Visible users

- **Matt Feroz** (a YouTube creator) manages the top thread and only drops into a subagent's to correct it; he lets some subagents try to break the result ([Transcript](https://www.usetranscribe.io/yt/D1E44MRofVg/t3-code-orchestrator-v2), 10:27 and 13:40, undated).
- **A mod maintainer on his channel** has a daily run triage user comments into threads that check whether each is a bug, answers their questions from the list and merges around midday: "if it's not a decision that requires like human intuition don't bother me" ([Transcript](https://www.usetranscribe.io/yt/3kGtWvHJB0s/t3-code-orchestration), 11:16 and 13:39; the page names no speaker, so who speaks is my reading).

## 3. The repository's own harness

All **Source** at commit `59fc7667` unless marked.

### What is there

| Path                                                                                                       | Lines     | What it holds                                                                                                          |
| ---------------------------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------- |
| [`AGENTS.md`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/AGENTS.md) | 160       | The only instruction file for agents (20.7 KB); `CLAUDE.md` is one line that includes it                               |
| `.agents/skills/`                                                                                          | 30 to 298 | Five skills: `test-t3-app`, `test-t3-mobile`, `record-feature-clip`, `launch-video`, `contribution-triage`             |
| `.claude/skills`                                                                                           | link      | A link to `.agents/skills`. There is no other file in `.claude/`                                                       |
| `apps/mobile-nitro/.agents/skills/`                                                                        | short     | Four skills for one UI library                                                                                         |
| `.cursor/rules/cursor-cloud.mdc`                                                                           | 72        | Notes for one cloud environment, kept out of `AGENTS.md` on purpose                                                    |
| `docs/internals/`                                                                                          | 1,810     | 20 documents of decisions and traps, reached through a table "Read the matching doc before changing code in that area" |
| `.macroscope/check-run-agents/`                                                                            | 41 to 89  | Four review agents: Effect conventions, client parity, test signal, UI consistency, each with a model and a budget     |
| `.coderabbit.config.ts`                                                                                    | 159       | Ties each document of `docs/internals/` to the paths it governs, so the bot reviews against the same text              |
| `evals/`                                                                                                   |           | Eight evals of the product's own model-facing text                                                                     |
| `t3.json`                                                                                                  | 18        | A setup script on each new worktree; the dev server stops when the thread settles                                      |

**What is not there:** `.claude/settings.json`, permission rules, hooks of an agent, subagent files, an MCP file, a `.codex/` folder, instruction files in the packages. The product's own agent text has a budget instead: CI fails a pull request that raises it without a label (`.github/workflows/agent-context-budget.yml`).

### What `AGENTS.md` says

- **It starts with why.** What makes the product special (open, fast, remote, on every client), then "A note from Theo": ambitious ideas, simple systems, "yagni", honour the developer's intent, and rules that are "good defaults" the developer may override.
- **Four ways to hurt yourself.** Killing processes by pattern, writing to the live install, baking in origins, unbounded scripts. The fourth came after two out-of-memory kills in eight minutes ([#65199](https://github.com/pingdotgg/t3code/pull/65199)): a rule is added after an incident.
- **One list for the commonest defect**, a change that works on one client and is missing on the others; a review agent reads the same list.
- **Verifying, pull requests, documentation, taste.** Most code changes need no document: "Agents can read the code."
- **It has grown.** 52 lines before the overhaul of 28 July 2026, 139 after it, 160 today with 1.7 times the bytes of July (**measured**). On 23 November the internal documents were pruned and a bot was set to keep them so ([#41330](https://github.com/pingdotgg/t3code/pull/41330)).

### Checks

- **One command before a push:** `vp run check:changed` ([`scripts/check-changed.ts`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/scripts/check-changed.ts)). It formats, lints and type checks the changed packages and their dependents, and runs the test files beside the changed files. It stops a step after 900 seconds, sizes itself to the machine's cores and memory, prints the last pass again when nothing changed, and has a `--compact` output.
- **Not the whole suite.** "Do not run repo-wide checks unless asked, CI owns the full suite." The reason is in the script: tests related by import pulled in 252 of 406 server test files and took 7 minutes.
- **A commit hook** formats and lints the staged files (`.vite-hooks/pre-commit`, `vite.config.ts`).
- **CI:** a median of 2.1 minutes over the last 60 successful pull request runs, 2.5 at the 90th percentile (**measured**; jobs a change does not touch are skipped).
- **Tests have a bar.** A test stays only when it catches a realistic regression nothing else catches _and_ users would hit it or it guards something grave; otherwise the proof goes into the pull request as `Tests kept: none` ([`docs/internals/15_testing.md`](https://github.com/pingdotgg/t3code/blob/59fc7667fb6c95500af251c9563915728aa4738b/docs/internals/15_testing.md)). 51 of the 241 pull requests of 27 December say so (**measured**).
- **Rules move into lint.** The repository has its own Oxlint plugin, `oxlint-plugin-t3code`; its rules forbid sleeps in tests, comments of little value and React effects without a stated reason, among others.

### Contributions, merging, naming

- **Issues.** Bugs in issues, ideas in discussions. The team's own work needs no issue: 1 of Theo's 50 sampled pull requests closes one.
- **Outside pull requests** (`CONTRIBUTING.md`, 147 lines): bug fixes only, one problem each, at most 3 open per person, evidence and not "tests pass". The team is "much more bottlenecked by review capacity" than by code.
- **Triage is a skill** (`contribution-triage`, 205 lines) that closes what breaks the policy and sends the rest to a review bot; it may not merge.
- **Branch rules on `main`** (**measured**): a pull request, one required check (`Check`), squash or rebase, no approval needed, and the branch need not be up to date.
- **Who merges.** Julius merged 210 of the 241 on 27 December and Theo 27 (**measured**). An agent opens a pull request only when asked (`AGENTS.md`).
- **Review bots advise.** CodeRabbit is configured not to request changes, and `babysit-pr` says "never wait for it or hold a merge on it".
- **Names.** Conventional commit titles in plain language that say what the user gains: `fix(web): new threads no longer spike CPU`. The body ends with the model and harness.

### Their other repositories

| Repository                                                                    | `AGENTS.md`   | In short                                                                                                                                                                                            |
| ----------------------------------------------------------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`t3dotgg/tstack`](https://github.com/t3dotgg/tstack)                         | none          | Theo's ten skills, 42 to 93 lines each. The commit of 14 December dropped the second-model review from `full-send`; [issue 44](https://github.com/t3dotgg/tstack/issues/44) asks whether on purpose |
| [`pingdotgg/t3os`](https://github.com/pingdotgg/t3os)                         | 46 lines      | Who the file is for, four nevers, three check commands                                                                                                                                              |
| [`pingdotgg/lawn`](https://github.com/pingdotgg/lawn)                         | 85 lines      | Product philosophy first, then local development                                                                                                                                                    |
| [`t3dotgg/ademark`](https://github.com/t3dotgg/ademark)                       | 68 lines      | What only the person can do, hard rules, commands                                                                                                                                                   |
| [`pingdotgg/ts-rust`](https://github.com/pingdotgg/ts-rust)                   | 93 long lines | The heavy exception: state files, an implementer, a reviewer and an auditor whose STOP blocks work, a no-questions hook. Each rule names the incident and what it cost                              |
| [`juliusmarminge/agent-tools`](https://github.com/juliusmarminge/agent-tools) | 68 lines      | An older, generic style guide (last push February 2026)                                                                                                                                             |

`ts-rust` holds two findings on long-lived agents: a reviewer and an auditor kept across batches reached 997,000 tokens of context because a reused agent reads it all again each turn, so each batch now starts new ones; and three questions to Theo stopped a goal for 4.3 hours, so a hook denies questions while a goal runs.

`t3-oss/create-t3-turbo` and `t3-oss/create-t3-app` hold no instruction files. `juliusmarminge/simlock`, `t3dotgg/gt` and `pingdotgg/pierre` have large agent set-ups, but are forks of other companies' projects and say nothing about these makers.

## 4. The principles

| Principle                                                                                                 | Evidence                                                                                     | Whose                                        |
| --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **One task gets one thread, and the thread ends with it.**                                                | The user guide; "I don't want old context getting in the way"; settling on merge             | Stated by them                               |
| **A thread needs you only when it is finished, stuck or asking; until then it is out of sight.**          | "All threads should be working or gone"; the Working section                                 | Stated by them                               |
| **Say the finish line and the permissions once, up front, and the agent goes the whole way.**             | `full-send`, `full-stop` and their merge gate                                                | Stated by them                               |
| **The agent decides, and lists what it decided; it asks only when blocked, once, with a recommendation.** | `full-send`, "Asking the user"; the no-questions hook of `ts-rust`                           | Stated by them                               |
| **Agents make a change trustworthy before a person sees it.**                                             | "Derisk the merge button"; proof, second model, bots                                         | Stated by them                               |
| **Proof is the behaviour seen in the real product, and what could not be shown is said.**                 | `15_testing.md`, the pull request template, the factory's "Not shown"                        | Stated by them                               |
| **Review ends: few rounds, one reviewer, no nits, and never a bigger change.**                            | `sol-loop`, `babysit-pr`                                                                     | Stated by them                               |
| **Safety nets, not guard rails: ship early, notice fast, revert fast.**                                   | Theo's phrase; nightlies, a revert within 20 minutes, no approval required                   | Stated by them                               |
| **Waiting belongs to the machine: the agent ends its turn and is woken.**                                 | `watch_pull_request`; "Do not poll or sleep"                                                 | Stated by them                               |
| **Instructions carry intent, taste and traps; the code says the rest.**                                   | "A note from Theo", "Agents can read the code", no file paths                                | Stated by them                               |
| **Check locally what changed, and leave the whole to CI.**                                                | `check:changed`; "CI owns the full suite"                                                    | Stated by them                               |
| **A new rule goes to the cheapest place that enforces it: lint, then a review bot, then text.**           | The Oxlint plugin, CodeRabbit bound to the documents, the pruned documents                   | My inference                                 |
| **A rule is earned by an incident or by a workflow repeated by hand.**                                    | The memory cap after two kills; `ts-rust`; the skills written from repeated prompts          | My inference; for the skills, stated by Theo |
| **Small pull requests are what make the rest possible.**                                                  | Medians of 57 to 92 lines and 2 to 3 files beside merges within the hour                     | My inference                                 |
| **Overseeing is cheaper when throwing work away is normal.**                                              | A third of the factory's December pull requests closed unmerged; the `catch-up` skill's DROP | My inference                                 |
| **Ceremony follows the risk of the work, not a house style.**                                             | Almost none in T3 Code and heavy accountability in `ts-rust`, by the same person             | My inference                                 |

### What these rest on

- **A nightly channel and its users.** Theo's reason not to look is that feedback comes at once when something breaks (October transcript, 19:34). Without users on a nightly that net is missing.
- **Two owners who merge their own work.** No one has to be asked, which is why no approval is needed.
- **Money for models, CI and bots.** Theo says his way of working suits frontier models on plans of 200 dollars a month ([Summary](https://finance.biggo.com/podcast/9cd56007f9f6cd22)).
- **Results are self-reported.** 27 of 32, and two regressions in 150 merges by agents (same summary), are Theo's own counts. I found no independent measure of defects that got through.

## What could not be settled

- **The makers' words from November and December 2026**, their posts on X, and the captions of any video at its source.
- **The factory's definition**, and how much Julius reads before it merges.
- **Minutes of attention per thread**, and how many threads either maker has open: only pull requests can be counted.
- **Which permission mode the makers use themselves.** The default is Full access; neither says so in what I read.
- **Whether the review step left `full-send` on purpose** ([issue 44](https://github.com/t3dotgg/tstack/issues/44), open).
