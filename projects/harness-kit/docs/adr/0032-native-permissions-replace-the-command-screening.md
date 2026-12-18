# Claude Code's native permissions replace the kit's command screening

- Status: accepted
- Date: 2026-12-18
- Issues: #2220 (#2221 to #2227); narrows the role of [0011](0011-shell-syntax-is-hand-written-on-effect-process.md)

## Context

harness-kit 1.x screened every Bash call itself. Its shell parser (ADR 0011) fed a rule engine for commands (`command-policy`), file guards that worked out every write a shell line could make, through interpreters, evaluated text and failed `cd`s, and asked about whatever they could not resolve (`self-protection`, `protected-paths`, `allowed-paths`, `generated-paths`, `hook-bypass`), and nine git, agent and forge guards (`branch-name`, `push-target`, `stash-safety`, `stage-scope`, `commit-subject`, `merge-method`, `readonly-agents`, `branch-switch`, `forge-guard`). That was a third of the kit's code and most of its maintenance, and it ran on every Bash call.

Claude Code now does that work natively. Permission rules (`permissions.deny` and `ask`) refuse or ask about tools, commands and paths before any hook runs, deny before ask before allow whatever file a rule comes from. The sandbox confines the shell's writes and network to what it allows, whatever the command line looks like. Auto mode's classifier judges commands a text rule cannot read. A forge's branch protection and CI judge what reaches the shared branches. Anthropic's current guidance is to rely on these and keep hooks for what only a hook can do. A guard that duplicates them adds a second, weaker opinion: a hand-written parser, however careful, is one more thing an agent can get around, and every gap in it became a permission prompt for the user.

## Decision

harness-kit 2.0 screens no command itself.

- **The configuration writes Claude Code's own settings.** It gains `permissions` (`deny` and `ask` rules) and `sandbox`, which `harness-kit settings sync` writes into the project's `.claude/settings.json` beside the hook entries. The kit ships deny-rule presets in place of the command tables: `GIT_SAFETY`, `KUBECTL_READ_ONLY`, `HELM_READ_ONLY`, `ARGOCD_READ_ONLY`, `DATABASE_RESETS` and `PUBLISHING`. The sync owns both lists and drops a rule the configuration does not write; `settings check` reports drift.
- **The kit protects itself with native deny rules.** The sync writes `Edit` deny rules for the configuration file, the project's settings files and the kit's state in the git dir, so no Policy has to read a shell line to keep the agent from switching its guardrails off.
- **The git guards go.** Branch names, commit subjects and pull request heads are left to the forge's branch protection, rulesets and CI; the commands that lose work are denied by `GIT_SAFETY`.
- **The kit fails open.** A broken configuration, a missing bin or runtime and an unsupported environment no longer block tool calls: the native rules and the sandbox keep holding, so the kit notes the problem at a session start and with every prompt and lets the session go on.
- **Hooks keep what only a hook can do:** the session-start checks, formatting after an edit, the gates, the stop and hand-off checks, `new-file`, and external Policies. A stop check gives up after blocking three times in a row and says so, so a check that keeps objecting to new states cannot keep a session from ending.
- **Rules are written on sync, not at a session start.** The `rules` Policy runs on `settings sync` and writes the team's rules into `.claude/rules/`, which the repository commits and Claude Code reads natively.
- **The shell parser stays, for reading.** It now only tells which files a command writes (for `new-file` and for a Policy scoped to a stack) and which working copies a `git commit` touched. Everything it worked out only for the guards (hidden code, interpreter runs and their input, evaluated values, where a write lands after a failed `cd`) is removed.

## Considered options

- **Keep the engine and also write native rules.** Rejected: two engines that disagree are worse than one, and the kit's would keep asking about what the native rules already allow.
- **Write the native rules and keep the file guards as a second line.** Rejected: the sandbox is that second line, enforced by the operating system rather than by reading a command's text.
- **Keep the git guards as optional Policies.** Rejected: they read a command's text too, and the forge enforces the same conventions where they matter, on the server.

## Consequences

- A Bash rule matches a command's text only: `sh -c 'git clean -fd'` and `git -C . clean -fd` do not match `Bash(git clean *)`. The presets say so; auto mode's classifier, the sandbox, branch protection and CI cover those forms. The reference harness's context-aware cases (a production context, a branch's name, a push past a pull request's head) are waived in the coverage matrix with this ADR as the reason.
- A configuration that names a removed constructor no longer loads; `harness-kit config check` names it. The docs' "From 1.x to 2.0" guide maps each removed Policy to its replacement.
- A repository that ran an allow-list of commands for an agent type (the 1.x `command-policy` with `agentTypes`) has no native equivalent per agent; it writes the agent's tools in the agent's own definition instead.
- The kit's source shrinks by about a third (458 modules to 350), and the commands it reads are no longer a security boundary: a command the parser misreads costs at most a `new-file` check, never a guard.
