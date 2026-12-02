# Spec: a generic, configurable hook harness built from every script in Refine Harness

Status: needs-triage

This spec lists every executable feature in this repository. It then maps each one onto a small
set of generic hook primitives that any team can configure in one `harness.yaml`. Each team plugs
in its own tools through adapters. Nothing in the generic form names Jira, Confluence, `twg`,
`rfx`, ayedo, GitHub, a Refine repository, a Refine branch or a Refine board.

The per-script detail lives in `inventory/`. This file holds the synthesis: the engine contract,
the primitives, the adapter contracts, one config example and a coverage matrix.

| File                                      | Covers                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `inventory/01-core-hooks.md`              | the 17 Core hooks and the shared `hooks/lib.sh`                                                              |
| `inventory/02-core-scripts.md`            | `gates-resolve`, `gate-run`, `pr-threads`, `pr-triage`, `claude-review-record`, the review workflow template |
| `inventory/03-tracker-jira.md`            | the 7 Jira hooks and its 8 scripts                                                                           |
| `inventory/04-stacks-backend-frontend.md` | the 18 Backend and Frontend hook scripts                                                                     |
| `inventory/05-ops.md`                     | the Ops hooks, their data lists, and the 5 Ops scripts                                                       |
| `inventory/06-bin-tooling.md`             | every `bin/` command, `bin/lib/`, and `tests/lib.sh`                                                         |

Every inventory entry has the same fields: source and tests, event or invocation, behavior,
decision or outputs, inputs, edge cases with the test that proves them, company coupling, and
the generic form. The edge cases come from the test suites, so they are the regression list for
a rebuild.

Out of scope: skill and agent prose, rules, references and templates without code. Those are
instructions, not scripts. A script a skill calls is in scope.

---

## 1. What the harness does today, in one page

**Session start.** Copies always-on and stack-scoped rule files into the working copy and keeps
them out of git. Names missing tools. Compares pinned tool versions (twg, rfx, Ruby, Node) and
records any skew. Flags a plugin install older than the newest one on disk. Mirrors decision
records from Confluence into the working copy.

**Prompt submit.** Refuses every prompt while a recorded version skew stands, unless an override
env var is set. Starts a keep-awake assertion for the turn.

**Before a shell command.** Parses the command properly: quoting, chains, pipes, `sh -c`,
`eval`, wrappers, heredocs and env prefixes. Then refuses:

- a first commit on a badly named branch or on a protected branch;
- a push onto a protected branch, or onto a branch another open PR uses as its head;
- `git stash pop|drop|clear|branch`;
- `--no-verify`, `core.hooksPath` overrides and `HUSKY=0`;
- shell writes to `.claude/settings.json`;
- a stage, commit, push or forge write from a read-only subagent, and a branch switch from any subagent;
- destructive Rails DB tasks, npm or npx where pnpm rules, and squash merges onto stage branches;
- mutating kubectl and rfx verbs, every verb in a production context, `kubectl apply` and `argocd`;
- merging or approving a PR from an ops working copy.

**Before a file edit.** Refuses edits to generated mirrors and edits outside allowed gitops
paths. Refuses a migration file whose timestamp is not now.

**After a command or an edit.** Formats the edited file. Demands a bare issue link as the first
line of a PR body. Flags a commit subject that repeats an earlier one or only names the issue.
Records which branches the session touched, and which issue the branch carries.

**Turn end (Stop).** Blocks until all of these hold:

- the work branch has a PR;
- every change is committed and pushed;
- the PR is current: pushed, body edited after the last commit, ready once finished, every thread answered;
- the issue status follows the PR state;
- every issue the turn wrote carries its required fields;
- every bare issue or PR reference in the reply is a link;
- lint, scoped to the session's diff, passes.

It releases the keep-awake assertion.

**Commands an agent or person runs.**

- Resolve and run gates, with time limits, a per-repo exclusive lock and finish records.
- List, answer and resolve PR review threads.
- Collect PR triage facts.
- Record a commit-pinned AI review as a status check.
- Fetch, create, link, rank, count and route tracker issues.
- Collect feedback-board triage facts.
- Lint gitops envs, generate gitops envs, and reconcile a customer epic.
- Find kustomize references.

**Maintenance.** `check` enforces governance: owners, evals, plugin manifests, manifest schema,
placeholders, claim marks, hook registration, lib identity, prose limits and shellcheck. Other
commands compare the manifest with the org, find review-workflow drift and rule-home drift,
clone and scaffold repos, run setup, list stale plugin installs and run tests in parallel.

---

## 2. The engine contract

The generic harness is one dispatcher, `harness hook <event>`, that the agent runtime calls for
every event. It reads the event payload on stdin, loads `harness.yaml`, resolves the project,
runs every primitive the config enables for that event, and merges their decisions.

### 2.1 Events

| Event           | Today's Claude Code event    | Primitives that use it                             |
| --------------- | ---------------------------- | -------------------------------------------------- |
| `session_start` | SessionStart                 | rules sync, env check, plugin version, docs mirror |
| `prompt_submit` | UserPromptSubmit             | env-skew gate, keep-awake start                    |
| `pre_command`   | PreToolUse `Bash`            | command policies, git guards, agent guards         |
| `post_command`  | PostToolUse `Bash`           | claims, PR body check, commit subject check        |
| `pre_edit`      | PreToolUse `Edit\|Write\|…`  | path policies, new-file validators                 |
| `post_edit`     | PostToolUse `Edit\|Write\|…` | format on edit, work-saved claims                  |
| `pre_tool`      | PreToolUse on any other tool | tracker write detection (MCP tools)                |
| `stop`          | Stop                         | stop checks, keep-awake release                    |

### 2.2 Decisions

A primitive returns one of `allow`, `deny(reason)`, `ask(reason)`, `context(text)` or
`block_stop(reason)`. The dispatcher maps them to the runtime. On Claude Code today, that is
exit 2 with stderr for `pre_*` and `prompt_submit`, and `{"decision":"block","reason":…}` with
exit 0 for `post_*` and `stop`. A session-start notice goes to stdout. The first `deny` wins.
Every `block_stop` reason is joined into one message.

Contract rules every rebuild must keep (all proven by tests today):

1. **Fail mode is per primitive and configurable.** Most screening gates fail open when their
   library, jq, git, gh or the network is missing. A few fail closed: the lint stop check, the
   DB-drop guard, kubectl in a production context, the shared-branch push gate when the folder
   cannot be placed, and the settings-write gate on any mention.
2. **Degraded mode beats silence.** Without jq, a command gate matches the raw payload, so it
   over-blocks rather than misses. It says so in its message.
3. **A stop check blocks once per state.** Each stores a fingerprint of the state it blocked on
   and does not block again until the state changes. `stop_hook_active` is shared by every Stop
   hook, so each check keeps its own marker instead of trusting that flag.
4. **A stop check judges only what the session touched.** Post hooks write `root<TAB>branch`
   claims. A session that touched nothing is never blocked.
5. **A stop check waits for running background subagents** and re-checks at the next Stop.
6. **State files are per session.** Each is named by a sanitized `session_id` (`[A-Za-z0-9_-]`,
   up to 64 chars, `shared` when empty). Each is written atomically (mktemp, then mv) and refused
   when it is a symlink or owned by another user.
7. **Messages name the fix.** Every deny and block reason carries the exact command or step that
   clears it.
8. **Session-start output never blocks.** Prompt-submit hooks print nothing on success, because
   that stdout would enter the context.

### 2.3 Shared command parser

Every shell-screening primitive uses one parser. It is already generic in `hooks/lib.sh`, which
is copied byte for byte into five plugins. Its behavior, with the edge cases from
`inventory/01-core-hooks.md` and `inventory/05-ops.md`:

- **Lift** `tool_input.command`. Drop heredoc bodies, unless the heredoc feeds an interpreter
  (`sh`, `bash`, `python`…). Mask here-strings first. Print the held lines back when a delimiter
  never arrives.
- **Anchor** a match only at a command start: line start, `;`, `&`, `&&`, `||`, `(`, `{`, an
  unescaped `|` (an odd run of backslashes escapes it), and a backtick unless the caller
  withholds it. Withholding it keeps backticked prose in commit messages inert.
- **Skip prefixes**: `VAR=val`, `sudo`, `time`, `nohup`, `env`, `command`, `exec`, `timeout N`,
  `xargs`, `ssh host`, `sh -c '…'`, `bash -c`, `eval`, `$'…'`, `$(…)`, `<(…)`, and a pipe into a
  shell. Substitutions are scanned again.
- **Git invocations**: global options between `git` and the subcommand (`-C dir`, `-c k=v`,
  `--git-dir`, `--work-tree`, `--no-pager`).
- **Locate the folder** where a command runs: follow `cd`, `pushd`, `-C` and `GIT_DIR` through
  the chain, relative to the payload `cwd`.
- **Read arguments** of one invocation for flag checks (`--no-verify`, `--context=`, `-n`).
- **Find the root**: the git toplevel of `CLAUDE_PROJECT_DIR`, else the payload `cwd`, else
  `pwd`. A toplevel equal to `$HOME` is ignored, so a dotfiles repo is not a root.
  `working_copy_with FILE` prefers the session folder when it holds FILE.

The generic harness ships this parser as a library and as `harness parse-command`, which prints
JSON (`[{argv, cwd, wrappers, segment}]`), so a policy in any language can reuse it.

### 2.4 Project resolution (replaces `manifest.yaml`)

Today a repository is looked up by the basename of its `origin` URL in `manifest.yaml`. That
gives its group, kind, stack, gates, deploy branches, deprecation, Jira boards, Confluence space,
Slack channels and Sentry project. The schema is in `bin/lib/manifest.rb`. Copies of its logic
sit in `gates-resolve`, `pr-triage` and `hooks/lib.sh`, because a plugin cannot reach `bin/`.

Generic form:

```yaml
projects:
  source: ./projects.yaml # or: {command: "my-cmdb lookup"} returning the same JSON
  identity: origin-basename # or: dirname | git-remote-url | explicit
  unknown: detect # unknown repo → stack detection, no gates, a notice
```

The `project.resolve` operation returns
`{name, group, kind, stack, deprecated, gates[], deploy_branches[], review_gate, tracker:{projects[]}, docs:{space}, notify:{channel}, errors:{project}}`.
An unlisted repo returns a distinct `not_listed` error. Today callers match the error text
instead. Stack detection order, from `working-copy.sh`: `Gemfile`, then `package.json` or
`pnpm-lock.yaml`, then `kustomization.yaml` within depth 3. It becomes `stacks.<name>.detect`.

### 2.5 Adapters

An adapter is an executable named in config: `adapters.tracker: ./bin/jira-adapter`. It runs as
`adapter <operation>`, reads one JSON object on stdin and prints one JSON object on stdout.

- Exit 0 on success.
- Exit 1 on a remote refusal: `{"error":{"kind":"auth|not_found|invalid|network|unsupported","message":…}}`.
- Exit 2 on a local setup failure, such as a missing CLI or credentials.
- `not_found` must stay distinct from other errors. `check-gate-drift` reads a 404 as "missing"
  and every other failure as "cannot run".
- Secrets never go on argv. `link` and `rank` pass the OAuth token on stdin today.
- Every adapter answers `capabilities`. Core falls back when an operation is `unsupported`. For
  example, `count` pages through `search` when `tracker.count` is missing.

The operations are in section 4.

---

## 3. The primitives

Twenty primitives cover every hook and script feature. Each entry names its config keys and the
features it replaces. The defaults reproduce today's behavior.

### P1. Rules sync (`rules`)

Copies rule files into the working copy at session start. Sources are scoped as always, by stack
or by group. A group variant replaces the stack rule of the same name. The harness wipes only its
own subfolder, removes what it wrote for a stack the repo no longer has, skips `$HOME` and the
agent config folder, and adds the target to `.git/info/exclude` or warns when it is not ignored.

```yaml
rules:
  target: .claude/rules/harness
  sources:
    - { from: rules/, scope: always }
    - { from: rules/stacks/, { stack }, /, into: '{stack}', scope: stack }
    - { from: rules/groups/, { group }, /, into: '{stack}', override: true }
  ignore: info_exclude # info_exclude | warn | none
```

Replaces: write-rules in all five plugins. The Jira copy differs today: it writes flat, with no
wipe and no stack check.

### P2. Toolchain pins (`toolchain`)

At session start: name each missing required tool, and compare each pinned tool's version. On a
mismatch, write a per-session skew record. At prompt submit, refuse every prompt while a record
stands, unless `HARNESS_ALLOW_ENV_SKEW=1` is set. A session-start hook cannot refuse a session,
which is why the refusal moves to prompt submit.

```yaml
toolchain:
  required: [{ name: jq, hint: 'brew install jq' }, { name: git }, { name: gh }]
  pins:
    - { name: node, version_cmd: 'node -v', expect_from_file: .nvmrc, match: major, blocking: true }
    - { name: ruby, version_cmd: 'ruby -v', expect_from_file: .ruby-version, match: prefix }
    - { name: tracker-cli, version_cmd: 'mycli --version', expect: '1.4.8', match: exact }
  override_env: HARNESS_ALLOW_ENV_SKEW
```

Replaces: check-environment in all five plugins, and block-env-skew in four.

### P3. Plugin freshness (`plugins.version_check`)

Names an installed plugin older than the newest version folder next to it. Ignores folders that
carry an orphan marker. `harness plugin-versions` lists stale installs per project.
Replaces: check-plugin-version and `bin/plugin-versions`.

### P4. Command policy (`command_policies`)

One table-driven guard for any CLI.

```yaml
command_policies:
  - tool: kubectl
    aliases: [k]
    global_value_flags: [--context, -n, --namespace]
    context: { flag: --context, else_cmd: 'kubectl config current-context', unknown: production }
    production: ['^prod-', '-prod$']
    local: [config, version] # allowed even in production
    deny: [delete, apply, edit, patch, scale, drain]
    allow: [get, describe, logs, top]
    default: ask # verbs on no list
    always_deny_tokens: [{ token: apply }, { token: argocd, except_paths: ['docs/'] }]
    user_override_file: ~/.config/harness/kubectl-allow.txt # may only add allow entries
  - tool: rake
    deny_args: ['db:drop', 'db:reset', 'db:schema:load']
    fail: closed
  - tool: npm
    deny: ['*']
    message: 'This repository uses pnpm.'
    exempt_when: cwd_outside_root_or_prefix_flag
```

- Precedence: deny wins, then local in production, then allow, then the default.
- Each list file is one entry per line, with `#` comments, matched as an argv prefix. The kubectl
  and rfx data files in `plugins/ops/hooks/data/` are exactly this.

Replaces: guard-kubectl (kubectl mode, rfx mode, deny tokens, override file), deny-db-drop and
guard-npm.

### P5. Git guards (`git`)

Built-in policies over the parsed command, each switched on and configured on its own.

```yaml
git:
  protected_branches: [main, develop, staging]
  deploy_branches: ['stage/*', 'release/*'] # per kind, from project.resolve
  integration_branches: ['epic/*']
  forge_remote: origin
  branch:
    pattern: '^(feature|fix|chore)/[a-z][a-z0-9]*-[0-9]+(-[a-z0-9]+)*$'
    exempt: ['^release-']
    check_on: first_commit
    allow_on_protected_when: [merge_in_progress, branch_created_in_same_command]
  push:
    refuse_protected: true
    allow_dry_run: true
    unknown_location: refuse
    refuse_foreign_pr_head: { enabled: true, timeout_s: 5, limit: 500, exempt: ['assets/'] }
  stash: { refuse: [pop, drop, clear, branch] }
  commit:
    forbid_no_verify: true
    forbid_hooks_path_override: true
    hook_disable_envs: [{ name: HUSKY, value: '0', only_if_exists: .husky }]
    subject: { rules: [no_repeat_on_branch, not_branch_slug], skip_prefixes: ['fixup!', 'squash!', 'amend!'] }
  merge_method: [{ onto: ['staging', 'stage/*'], forbid: squash }]
  copies: { worktree_suffix: '-[0-9]+$', multi_target_suffix: '-onto-' }
```

Replaces: check-branch-name, check-push-target, check-stash-safety, check-commit-hooks,
check-commit-subject and check-squash-merge. The worktree suffix means `feat-x-2` is treated as a
copy of `feat-x`. The `-onto-<target>` suffix marks a per-target copy of a branch. Both
conventions are hard-coded today.

### P6. Agent guards (`agents`)

```yaml
agents:
  readonly: [Explore, verify]
  readonly_forbid: { git: [add, commit, push], forge_writes: true }
  forbid_branch_switch: subagents # subagents | all | none
```

The `forge_writes` check classifies `gh pr …` and `gh api -X POST|PATCH|…` today. Generically it
asks `forge.classify_command(argv) → {kind: read|write|merge|approve}`.
Replaces: check-readonly-agent-writes and check-branch-switch.

### P7. Protected files (`path_policies`)

```yaml
path_policies:
  - { paths: [.claude/settings.json], deny_shell_writes: true } # redirect, tee, sed -i, cp, mv, dd…
  - { paths: [docs/decisions/**, .claude/rules/harness/decisions/**], generated: true, hint: 'Edit the record at its source: {source}' }
  - { stack: ops, allow_only: ['apps/**', 'clusters/**'], resolve_symlinks: true, outside_repo: allow, fail: closed_in_scope }
```

Replaces: check-settings-write, deny-mirror-edit and guard-manifest-edits. In the Ops case, a
check-time test keeps the allow globs equal to a rule's `paths:` frontmatter.

### P8. Forge verdict guard (`forge_guard`)

```yaml
forge_guard:
  - { stack: ops, refuse: [merge, approve], unreadable: refuse }
```

Uses `forge.classify_command`. Replaces: guard-merge.

### P9. New-file validators (`files.on_create`)

```yaml
files:
  on_create:
    - glob: 'db/migrate/*.rb'
      name_regex: '^(\d{14})_'
      check: timestamp_within: 15m        # UTC
      exempt: tracked_by_git
```

Replaces: check-migration-version.

### P10. Format on edit (`format.on_edit`)

Runs a formatter on the one edited file, only inside the repo. It never blocks, and skip notes go
to stderr.

```yaml
format:
  on_edit:
    - { glob: '*.rb', when_file: .standard.yml, run: 'bundle exec standardrb --fix {file}' }
    - { glob: '*.rb', when_file: .rubocop.yml, run: 'bundle exec rubocop -a {file}' }
    - { glob: '*.{ts,tsx,js,json,css,md}', run: 'node_modules/.bin/prettier --write {file}' }
```

The `bundle exec` prefix applies only with a `Gemfile.lock`. Replaces: format-file in Backend
and Frontend.

### P11. Stop checks (`stop.checks`)

A command run at turn end, scoped to what changed. Changed means committed since the session
start, plus uncommitted, plus untracked. The session start is the first transcript timestamp,
else the merge base.

```yaml
stop:
  checks:
    - id: lint
      when_changed: ['apps/**', 'packages/**']
      diff_base: [session_start, { merge_base: origin/main }]
      run: 'pnpm exec turbo run lint --filter=...[{diff_base}]'
      fallback_run: 'pnpm run lint'
      require: { file: node_modules/.bin/turbo, hint: 'pnpm install' }
      env_setup: 'source "$NVM_DIR/nvm.sh" && nvm use'
      retry_on_exit: [130, 143]
      output: { max_lines: 120, max_line_chars: 300, dedupe: tsc }
      fail: closed
```

Replaces: run-lint.

### P12. Work saved (`work_saved`)

At turn end, every branch the session touched must be committed and pushed. Skips branches in a
merge, rebase, cherry-pick or revert. Skips protected and deploy branches.
Replaces: check-work-saved.

### P13. PR exists and PR current (`pr`)

```yaml
pr:
  require_open: true
  create_hint: 'gh pr create --draft --base {base} --title "{title}" --body-file -'
  currency:
    checks: [ahead, stale_body, open_threads, ready_when_finished]
    finish_marker: '<!-- harness-finish -->'
  body:
    first_line: '^{tracker.issue_url}$'
    enforce_on: [create, edit]
```

- `ahead`: local commits are not pushed.
- `stale_body`: the body was last edited before the newest commit.
- `open_threads`: an unresolved thread has no reply marker.
- `ready_when_finished`: a finish marker exists but the PR is still a draft.

Replaces: check-pr-exists, check-pr-current and check-pr-jira-link.

### P14. Reference links (`references`)

At turn end, every bare `KEY-123`, `#123`, `owner/repo#123` or "PR 123" in the final reply must
be a link. Fenced code, inline code and quotes are skipped. Tracker key prefixes come from
`project.resolve` or `tracker.capabilities`.
Replaces: check-references.

### P15. Status follows the PR (`status_sync`)

```yaml
status_sync:
  branch_key: '^[^/]+/([a-z]+-[0-9]+)'
  skip_branches: ['^epic/']
  roles: { in_flight: 'In Progress', first_review: 'In Review', deploy_queue: 'Deploying' }
  map:
    - { pr: draft, role: in_flight }
    - { pr: ready, role: first_review }
    - { pr: merged_into_default, role: deploy_queue }
  regress_from: { in_flight: [first_review] }
```

Post-command hooks record the branch's issue after a push, a PR create, a ready mark or a merge.
At stop, the hook compares `tracker.get_issue` with `forge.pr_get` and names the
`harness tracker transition` call that fixes a mismatch.
Replaces: check-issue-status (record and Stop modes).

### P16. Tracker completeness (`tracker.required_fields`)

Detects tracker writes through MCP tool names and CLI patterns that the adapter provides. At
stop, it checks every written issue for owner, description, estimate and sprint. An epic is
checked for its owner. Each project can switch fields off. A user override file is deep-merged
on top.
Replaces: check-jira-fields.

### P17. Docs mirror (`docs.mirror`)

At session start, pulls the decision records that apply to this stack into the rules folder.
Skips superseded, deprecated, rejected and declined records. Each mirrored file carries its
source URL. `harness docs mirror --all` writes the full set into `docs/decisions/` and commits
it.
Replaces: pull-decisions (both modes) and `bin/mirror-decisions`.

### P18. Gates (`gates`, `harness gate`)

`harness gates resolve` reads the repo's own list, then the kind default, then the derived
gates. `harness gate run NAME [--exclusive] [--timeout S] -- CMD` writes a one-line finish
record:

| Outcome              | Exit  |
| -------------------- | ----- |
| `exited N`           | N     |
| `died (signal N)`    | 128+N |
| `stopped (signal N)` | 128+N |
| `timeout`            | 124   |
| `timeout (queued)`   | 124   |

It holds a lock per repo root. A lock counts as stale only when both the runner PID and the
command's process group are dead. `harness gate await` exits 75 while the run is going and 125
when the run ended without a record.

```yaml
gates:
  defaults: { app: [{ name: test, run: bin/test, exclusive: true, timeout: 3600 }, { name: lint, run: bin/lint }] }
  derived: [{ when: { file: package.json, jq: '.scripts["check:translations"]' }, run: 'pnpm run check:translations' }]
gate_runner: { state_dir: '${TMPDIR}/harness-gate-run', poll_s: 5 }
```

Replaces: gates-resolve, gate-run and `bin/gates`.

### P19. Review threads and AI review gate (`review`)

- **Threads.** `harness threads list|reply|resolve` works on top of `forge.pr_threads`,
  `forge.pr_reply` and `forge.pr_resolve`. Each reply carries a state marker
  (`<!-- harness-thread: open|fixed -->`) that P13 reads.
- **Review record.** `harness review record` posts a review pinned to one commit, with inline
  comments only on lines the diff covers. It sets a commit status and re-runs the required check.
  It refuses unless the remote matches, the PR is open, the head matches the local head and the
  tree is clean.
- **Review gate.** `harness review-gate check` is the forge-neutral evaluator that the CI
  workflow calls. A writer's review or status on the head commit passes it. A waiver label
  applied by a trusted writer passes it. Drafts are skipped. A PR with only bot-authored commits
  passes.

Replaces: pr-threads, claude-review-record, the claude-review-gate workflow, the scaffold copy
of that workflow, and `bin/check-gate-drift`.

### P20. Keep awake (`power`)

```yaml
power: { keep_awake_during_turn: true, command: 'caffeinate -i -t 3600', rearm_on_stop_block: true }
```

- A per-session PID file holds the PID.
- A prompt replaces the previous assertion rather than stacking.
- Release kills the PID only when it is the keep-awake process.

Replaces: prevent-sleep and allow-sleep. They sit in Frontend only by history.

### Stack scoping (applies to every primitive)

Any primitive entry takes `stack:` or `when_file:`. The dispatcher resolves one root per stack
(`nearest_with_file_or_repo_root`) and exports it to every hook. This replaces the
`in-pnpm-copy.sh` launcher and the `working_copy_stack` checks in every stack hook. A primitive
whose fail mode is `closed` stays closed even when the dispatcher degrades. Today, run-lint is
still executed when lib.sh is broken.

---

## 4. Adapter operations

These are the operations the scripts call today, in their minimal form. The full JSON shapes are
in the inventory entries that use them.

### `tracker`

| Operation       | In → out                                                                                                                 | Used by                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| `capabilities`  | → `{key_pattern, issue_url_template, mcp_write_tools[], cli_write_patterns[], create_patterns[]}`                        | P14, P16, hooks wiring           |
| `get_issue`     | `{key, fields[]}` → `{key, title, status:{name,category}, type:{name,level}, assignee, description_md, parent, links[]}` | P15, `ticket`                    |
| `search`        | `{query, fields[], limit, cursor}` → `{issues[], next_cursor}`                                                           | P16, `count`, `feedback-triage`  |
| `count`         | `{query}` → `{count}` (optional)                                                                                         | `count`                          |
| `children`      | `{keys[]}` → `{parents[]}`                                                                                               | P16                              |
| `create_issue`  | `{project, type, title, description_md, parent, fields}` → `{key, url}`                                                  | `ticket-create`, `customer-epic` |
| `find_recent`   | `{project, title, since}` → `{issues[]}`, the dedupe before a retry                                                      | `ticket-create`                  |
| `update`        | `{key, fields}` → `{}`                                                                                                   | `customer-epic`                  |
| `transition`    | `{key, to}` → `{status}`                                                                                                 | P15 hint                         |
| `link`          | `{from, to, type}` / `{remove: id}` → `{}`                                                                               | `link`, `customer-epic`          |
| `rank`          | `{keys[], before\|after}` → `{}`                                                                                         | `rank`, `customer-epic`          |
| `active_sprint` | `{project}` → `{sprint\|null}`                                                                                           | P16                              |
| `fields`        | `{project}` → `{estimate: id, sprint: id, …}`                                                                            | P16                              |
| `whoami`        | → `{account_id, name}`                                                                                                   | P16 hint                         |

The adapter converts rich-text formats (Jira's ADF) to Markdown, so core never sees them.
`adf.jq` moves into the Jira adapter.

### `forge`

| Operation                                                                                                 | Used by                       |
| --------------------------------------------------------------------------------------------------------- | ----------------------------- |
| `pr_get {branch\|number}`: state, draft, base, head_sha, body, edited_at, threads[], finish marker        | P13, P15, threads, review     |
| `pr_list {state, head?, limit}`                                                                           | P5 push gate, triage          |
| `pr_threads`, `pr_reply`, `pr_resolve`                                                                    | P19                           |
| `pr_files`, `pr_diff_lines`, `compare`, `pr_commits`                                                      | triage, review record         |
| `checks`, `check_rerun`, `statuses`, `status_set`, `reviews`, `review_post`, `label_events`, `permission` | P19                           |
| `classify_command {argv}` → read/write/merge/approve                                                      | P6, P8                        |
| `repo_get`, `whoami`, `list_repos`, `file_get {repo,path,ref}`                                            | triage, drift, manifest check |

### `docs`

`list {space, label, ancestor, cursor}`, `get {id, format: md}` and
`properties {id} → {status, applies_to[], paths[], dates}`. The adapter parses Confluence
lozenges and dates, so P17 stays format-neutral.

### `notify` and `errors`

The skills read Slack channels, canvases and the Sentry project through `pr-triage --facts`. In
the generic form, these are `project.resolve` fields, `notify.*` and `errors.*`. No script calls
them directly today.

---

## 5. Domain scripts that become recipes

These are company workflows built on generic engines. The engine belongs in the generic harness.
The recipe stays with the consumer.

| Script                 | Generic engine                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------- |
| `ayedo-check`          | a check runner over a set of env folders, with pass, warn and fail findings                          |
| `ayedo-setup`          | template scaffold: render a template folder with derived values, roll back on failure                |
| `customer-epic`        | idempotent tracker-plan reconciler (below)                                                           |
| `customer-epic app-id` | ID allocator: next free ID across a set of files                                                     |
| `customer-values`      | one `values.derive` source, read by both the generator and the tracker renderer, so they never drift |
| `where-used`           | reverse-reference graph over kustomize folders                                                       |
| `feedback-triage`      | fact collector over a tracker query, judging nothing                                                 |
| `pr-triage`            | fact collector over open PRs, judging nothing                                                        |
| `route`                | `project.resolve` by repo name                                                                       |

The reconciler behaviors worth keeping, from `inventory/05-ops.md`:

- It creates every issue first, then writes the bodies.
- Stable step IDs keep checkboxes ticked across reruns, with a text fallback.
- It keeps table cells a person filled in.
- It replaces only the section it owns, and refuses a lossy copy.
- It removes only the links its plan owns.
- It ranks only when the order differs.
- It reads facts only from the remote default branch.

---

## 6. Maintenance commands

| Command                | Generic form                                                                                                                                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bin/check`            | `harness check`: a list of pluggable checks. Owners, plugin manifest vs marketplace, config schema, placeholder tokens, claim marks (`✅ verify:` / `🧪 unproven:`), hook registration, lib identity, prose limits (`prose.awk` plus a backlog), shellcheck, the bash 3.2 guard. |
| `bin/check-manifest`   | `harness projects diff`: `forge.list_repos` vs `projects.source`. Unlisted, unknown and archived repos are reported.                                                                                                                                                             |
| `bin/check-gate-drift` | `harness scaffold drift`: each scaffolded file vs its template, through `forge.file_get`.                                                                                                                                                                                        |
| `bin/check-rule-homes` | dropped. A one-off migration check against one company's source repo.                                                                                                                                                                                                            |
| `bin/clone`            | `harness clone TARGET…`: clone a project or group into the umbrella folder, then scaffold it.                                                                                                                                                                                    |
| `bin/scaffold`         | `harness scaffold`: instruction files from stack templates, ignore entries, plugin enablement, `branch.autoSetupMerge`, workflow copies. Keeps an existing `CLAUDE.md`. Asks for the stack of an unknown repo.                                                                   |
| `bin/setup`            | `harness setup`: `toolchain.required`, the umbrella folder, plugins in the user config, clone. Every question has a flag, and a second run changes nothing.                                                                                                                      |
| `bin/plugin-versions`  | P3.                                                                                                                                                                                                                                                                              |
| `bin/test`             | `harness test`: parallel suites, one per CPU, scoped by folder, failed suites named.                                                                                                                                                                                             |

---

## 7. Company coupling to remove

Each item moves into `harness.yaml`, an adapter, or a consumer recipe.

1. **Branch names.** `develop|main|staging` is hard-coded in five hooks. `epic/`, `assets/`,
   `stage/*`, `release-`, the `-N` and `-onto-` suffixes and the `origin` remote are hard-coded
   too. They move to P5 config.
2. **Issue keys.** The key format and the board keys come from the manifest groups, read through
   Ruby. They move to `tracker.capabilities` and `project.resolve`.
3. **Atlassian data.** The cloud ID is in `link` and `rank`. Custom field IDs are in
   `fields.json` and `feedback-triage`. Link type 10006, the space H3, decision page IDs, status
   words per board and the twg command lines in hook messages are hard-coded. All of it moves to
   the tracker and docs adapters plus config.
4. **GitHub.** `gh` REST and GraphQL calls sit in eight scripts. The comment markers
   `<!-- finish-pr -->`, `<!-- refine-thread: … -->` and `<!-- claude-review <sha> -->` and the
   label, status and workflow names are hard-coded. They move to `forge.*` and `markers.*`.
5. **Names.** `refine-harness`, `refine-studio/harness`, `.claude/rules/refine/`, the
   `REFINE_*` env vars, the six repo groups in `manifest.rb`, and the `happy-lint` tmp prefix move
   to `harness.name` and config.
6. **Stack tools.** turbo, the `apps|packages` layout, nvm, standardrb or rubocop, Prettier,
   caffeinate, kubectl contexts, and the rfx, ayedo and argocd paths become entries in P4, P10,
   P11 and P20.

---

## 8. Known gaps found during the inventory

These are not part of the spec. A rebuild should not copy them.

1. The stack plugins' `tests/lib.sh` never defines `expect_excluded`. The write-rules case for an
   `info/exclude` entry prints "command not found" and still counts as passed, so that case is
   untested.
2. Callers detect an unlisted repo by matching the error text "is not in `repos`". The generic
   form needs a distinct exit code or error kind.
3. The manifest schema exists four times: `manifest.rb`, `gates-resolve`, `pr-triage` and
   `hooks/lib.sh`. Stack detection exists twice. P2.4 makes `project.resolve` the one source.
4. `hooks/lib.sh` is copied byte for byte into five plugins, and `bin/check` guards the copies.
   One dispatcher removes the copies.
5. Fail modes for a missing lib.sh differ for no documented reason. For example, guard-kubectl
   fails closed while guard-merge fails open. In the generic form, every primitive states its
   fail mode in config.
6. No hook sets a timeout in `hooks.json`. Network calls rely on their own watchdogs, such as the
   5-second one in the push gate. The dispatcher should set a timeout per primitive.
7. `check-pr-jira-link` exits 2 from PostToolUse, where every other post hook uses the JSON
   block. The generic form uses one decision mechanism per event.
