# Section: plugins/jira (refine-jira v0.6.0)

The Jira plugin ships 7 hooks: SessionStart x3, PreToolUse x2, PostToolUse x2, Stop x1 and UserPromptSubmit x1.
It also ships 8 scripts: adf.jq, count, link, rank, route, ticket, ticket-create and feedback-triage. It holds no product code.
Every network call goes through the `twg` CLI (Atlassian), `gh` (GitHub GraphQL) or `curl` with an OAuth token that twg holds.
Company data is hard-wired in data/fields.json (per-board required fields), data/decisions.json (Confluence site, space, area page ids and mirror paths), references/jira/<board>.md (status words per role), manifest.yaml (repo to group, boards and space), and in feedback-triage's custom-field ids.
A generic rebuild has to move every one of these into `harness.yaml` and put each network call behind a `tracker.*`, `forge.*` or `docs.*` adapter.

Adapter convention used below: `adapter <op>` reads one JSON object on stdin and prints one JSON object on stdout. It exits 0 on success, 1 on a remote refusal (`{"error":{"message":...,"kind":"auth|not_found|invalid|network"}}`) and 2 on a local setup failure (missing tool or credentials).

---

### hooks.json (registration)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/hooks.json
- **Event / Invocation:**
  - SessionStart: write-rules.sh, pull-decisions.sh (timeout 120s), check-environment.sh
  - PreToolUse matcher `Edit|Write|MultiEdit|NotebookEdit`: deny-mirror-edit.sh
  - PreToolUse matcher `Bash`: check-issue-status.sh
  - PostToolUse matcher `Bash|mcp__.*__createJiraIssue|mcp__.*__editJiraIssue|mcp__.*__transitionJiraIssue`: check-jira-fields.sh
  - PostToolUse matcher `Bash`: check-issue-status.sh
  - Stop: check-issue-status.sh
  - UserPromptSubmit: block-env-skew.sh
- **Behavior:** Every command runs as `bash "${CLAUDE_PLUGIN_ROOT}/hooks/<name>.sh"`.
- **Decision / Outputs:** n/a
- **Inputs:** the Claude Code hook payload on stdin
- **Edge cases covered:** `bin/check` checks hook registration: every hooks/*.sh file is registered and every registered file exists.
- **Company coupling:** The MCP matcher names Atlassian tool names (`createJiraIssue`, `editJiraIssue`, `transitionJiraIssue`).
- **Generic form:** `hooks.tracker_write_matchers: [regex]` in harness.yaml, which the tracker adapter supplies through `tracker.capabilities -> {mcp_write_tools:[...], cli_write_patterns:[...]}`.

### lib.sh (shared infrastructure, not a hook)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/lib.sh. It is byte-identical in all five plugins, `bin/check` enforces that, and it is sourced, never executed.
- **Event / Invocation:** `. "$(dirname "$0")/lib.sh"` from every hook and script. A failed source makes the hook fail open (exit 0); a script exits 2.
- **Behavior (function inventory):**
  - Basic helpers:
    - `have CMD`: is the command on PATH.
    - `payload_field JQPATH`: reads a field from the stdin payload.
    - `hook_session_id`: the payload's `session_id`.
  - State files:
    - `write_state_file PATH`: writes atomically (mktemp in the same folder, then mv).
    - `state_file_present PATH`: a regular file, not a symlink, owned by `$USER`. This guards against a planted /tmp file.
  - Shell-command parsing:
    - `command_start_anchor` / `command_end_anchor`: regex fragments that anchor a command word at a command start.
      - Separators: `;`, `&`, `|`, `(`, and backtick (optional).
      - Pipe parity: an even number of backslashes before a `|` keeps it a pipe.
      - Skipped prefixes: `VAR=val`, `sudo`, `time`, `env`, `command`, `do`, `then`, `nohup`, `exec` and `{`.
      - Shell wrappers: `(ba|z|k|da)?sh -c '...'`.
    - `git_invocation`: matches git with its global options.
    - `strip_heredocs`: removes heredoc bodies, so text inside one never matches.
  - Paths:
    - `plugin_root`: `${CLAUDE_PLUGIN_ROOT}`, else the folder above hooks/.
    - `repo_root`: `git rev-parse --show-toplevel`.
    - `session_dir`: CLAUDE_PROJECT_DIR, else payload `.cwd`, else `pwd`.
    - `working_copy`: the repo root of session_dir, else session_dir.
    - `repo_name`: the basename of the origin remote URL without `.git`, else the basename of the folder.
    - `is_home_or_config_dir DIR`: compares physical paths (`pwd -P`). True for exactly `$HOME`, and for `${CLAUDE_CONFIG_DIR:-$HOME/.claude}` or any folder below it.
    - `exclude_generated`: appends `.claude/rules/refine/` to the file `git rev-parse --git-path info/exclude` names, once.
  - Manifest:
    - `manifest_path` tries in order: `$REFINE_MANIFEST`; then `<plugin>/../../manifest.yaml` (a harness clone); then `gh api repos/refine-studio/harness/contents/manifest.yaml`, cached at `${CLAUDE_CONFIG_DIR:-~/.claude}/refine/manifest.yaml` and refreshed once a day. It returns 1 with a hint when none works.
    - `manifest_entry REPO`: parses with Ruby YAML and prints the TSV `group<TAB>kind<TAB>deprecated<TAB>jira_keys_csv<TAB>confluence_key`.
    - `working_copy_group` / `working_copy_stack`: the stack is the entry's `stack`, else `stacks[kind]`.
  - twg:
    - `twg_json ARGS`: runs `twg ARGS -o json --output-summary stats`. Inline JSON is used as is. If twg wrote a YAML envelope, it reads the file named on the line `  stdout: "<file>"`. It fails unless `.data != null`.
    - `twg_reason`: reruns with `--output-summary none` and prints `.error.message`.
    - `install_hint`: names the twg install URL and `twg login`.
  - `fields_for BOARD`: `(plugin data/fields.json) * (${CLAUDE_CONFIG_DIR:-~/.claude}/refine-jira/fields.json)`, a jq deep merge, then `.defaults * .boards[BOARD]`.
  - Pull-request state:
    - `pull_request_snapshot BRANCH`: one `gh api graphql` call. It returns `{default, pr:{number,url,state,isDraft,baseRefName,headRefOid,createdAt,lastEditedAt,mergedAt,headCommittedAt,finish,threads[]}}`.
      - Cross-repository (fork) PRs are excluded.
      - The newest by CREATED_AT wins.
      - If all 50 PRs fetched are forks and hasNextPage is set, it errors as "truncated".
    - `tracked_snapshot BRANCH`: if `branch-N` has no PR, it retries with `branch`, except for a branch that holds `-onto-`.
  - Version skew:
    - `cli_version_notice TOOL REFERENCE INPUT [KEY]`:
      1. Clears the old skew record for KEY.
      2. Reads the verified version from the reference line `verified against TOOL X.Y.Z.`. If the line is missing, it prints that the check is down.
      3. If the tool is missing, it prints nothing.
      4. If `TOOL --version` holds no semver, it prints "printed no version, … skipped".
      5. On a mismatch, it calls env_skew_set.
    - `env_skew_set KEY MESSAGE`:
      - With `REFINE_ALLOW_ENV_SKEW=1` it only prints MESSAGE plus " REFINE_ALLOW_ENV_SKEW is set, so prompts go on."
      - Otherwise it prints MESSAGE and writes `${TMPDIR:-/tmp}/refine-env-skew/<session_id>.<key>`. The directory gets mode 700 and must be owned by the user and not a symlink. session_id must match `^[A-Za-z0-9_-]+$`, and jq is required.
    - `env_skew_gate INPUT KEY...`: if any record exists for the session, it writes the record plus a hint to stderr and exits 2. The hint: if the shell sets the version up in its init file, start Claude Code with REFINE_ALLOW_ENV_SKEW=1.
- **Decision / Outputs:** see each function.
- **Inputs:** env: CLAUDE_PLUGIN_ROOT, CLAUDE_PROJECT_DIR, CLAUDE_CONFIG_DIR, HOME, TMPDIR, REFINE_MANIFEST, REFINE_ALLOW_ENV_SKEW. Tools: jq, git, gh, ruby, twg.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/core/hooks/tests/lib.test.sh covers the anchors, heredocs, working_copy and the state files. The jira tests exercise twg_json's envelope path: "the envelope is read via the file" (pull-decisions) and "a twg that spills to a file is read through the envelope" (ticket).
- **Company coupling:**
  - The `refine-studio/harness` repo slug.
  - The `~/.claude/refine/` cache path.
  - The `.claude/rules/refine/` folder name.
  - The `REFINE_*` env names.
  - twg-specific envelope parsing.
  - The manifest schema (groups, kinds, stacks, jira, confluence).
  - The GitHub GraphQL shape.
- **Generic form:**
  - Split it in two:
    - `hlib.sh`: payload, state files, anchors, paths and the skew gate, with no vendor.
    - Adapters for everything that touches the network.
  - Config:
    - `harness.rules_dir` (default `.claude/rules/harness`)
    - `harness.cache_dir`
    - `harness.env_prefix` (env names become `HARNESS_ALLOW_ENV_SKEW` etc.)
    - `routing.source: {file|url|command}`
  - `forge.pr_get {branch, fallback_strip_suffix: true}` → `{default_branch, pr:{number,url,state:"OPEN|MERGED|CLOSED",draft,base,head_sha,created_at,merged_at,...}|null}`
  - `routing.resolve {repo}` → `{repo, group, kind, stack, deprecated, tracker:{projects:[...]}, docs:{space}}`

---

### block-env-skew

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/block-env-skew.sh
- **Event / Invocation:** UserPromptSubmit
- **Behavior:**
  1. Sources lib.sh, or exits 0.
  2. Reads the payload.
  3. Runs `env_skew_gate "$input" twg`.
- **Decision / Outputs:**
  - With a record `${TMPDIR:-/tmp}/refine-env-skew/<sid>.twg`: exit 2 and the record text on stderr. The prompt is refused and the user sees why.
  - Otherwise: exit 0 and silence.
- **Inputs:** payload `session_id`, plus the record files.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/check-environment.test.sh
  - Another twg version recorded at start → exit 2 ("the prompt gate refuses a session on another twg version").
  - The record cleared by a later start on the right version → exit 0 ("the prompt gate lets a fixed session through").
  - REFINE_ALLOW_ENV_SKEW=1 at start → no record, so the gate passes ("REFINE_ALLOW_ENV_SKEW records nothing and leaves a notice").
- **Company coupling:** The key `twg` and the env name `REFINE_ALLOW_ENV_SKEW`.
- **Generic form:**
  - One shared `env-gate` hook. Config `env.tools: [{name, key, ...}]`; the gate checks every key of every enabled tool.
  - Override env: `HARNESS_ALLOW_ENV_SKEW=1`.
  - Cross-plugin differences:
    - backend checks keys `backend-rfx` and `ruby`.
    - ops checks `ops-rfx`.
    - frontend checks `node`.
    - core has no gate.
    - The script body is otherwise identical, so one hook driven by a list of keys replaces all four.

### check-environment

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/check-environment.sh
- **Event / Invocation:** SessionStart
- **Behavior:** Runs `cli_version_notice twg "<plugin>/references/jira/mechanics.md" "$input"`. mechanics.md holds "verified against twg 1.4.8."
- **Decision / Outputs:** Always exit 0. The stdout notice becomes session context:
  - Right version: silence.
  - Wrong version: "twg X is installed, but mechanics.md was verified against twg Y. … refuses every prompt … Install twg Y, then start a new session." It also writes the skew record.
  - No semver: a line that the check was skipped.
  - Missing reference line: a line that the check is down.
- **Inputs:** `twg --version`, the reference file, the payload `session_id`, and REFINE_ALLOW_ENV_SKEW.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/check-environment.test.sh
  - Matching version → nothing ("the verified twg version prints nothing").
  - Other version → named plus a record ("another twg version is named at the session start").
  - Allow env → a notice and no record ("REFINE_ALLOW_ENV_SKEW records nothing and leaves a notice").
  - No semver output → "skipped" line ("a twg that prints no version is skipped with a line saying so").
  - No twg → nothing; the install hint belongs to other hooks ("a missing twg prints nothing…").
- **Company coupling:** The tool name twg. The pinned version lives in prose inside references/jira/mechanics.md.
- **Generic form:**
  - Config: `env.tools: [{name: "twg", version_cmd: "twg --version", expect: "1.4.8", match: "exact|prefix|major", key: "tracker-cli", blocking: true}]`. Also `{name: "ruby", expect_from_file: ".ruby-version", match: "prefix"}` and `{name: "node", expect_from_file: ".nvmrc", match: "major"}`.
  - Output: notice lines on stdout plus skew records.
  - Cross-plugin differences:
    - backend checks rfx against references/local-gems.md (key backend-rfx), plus Ruby against `.ruby-version` with a prefix match: a 3.3 pin accepts any 3.3.x.
    - ops checks rfx against references/plumbing.md (key ops-rfx).
    - frontend checks the Node major against the `.nvmrc` major.
    - core only prints notices for missing jq, gh and git. It reads no payload and writes no record.
  - All of these collapse into one `env-check` hook over `env.tools` plus `env.required_tools: [jq, git, gh]`.

### write-rules

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/write-rules.sh
- **Event / Invocation:** SessionStart
- **Behavior:**
  1. root = session_dir.
  2. If `is_home_or_config_dir root`, it prints "refine-jira: <root> is the home folder or inside the Claude config folder, so no rules were written." and exits 0.
  3. It creates `<root>/.claude/rules/refine/` and copies every plugin `rules/*.md` into it flat (today only `jira.md`), overwriting each start.
  4. If root is a git work tree and `git check-ignore .claude/rules/refine/probe.md` fails, it runs `exclude_generated` silently. Core owns the warning.
- **Decision / Outputs:** Always exit 0. Files are written; at most one stdout line.
- **Inputs:** CLAUDE_PROJECT_DIR, payload cwd, HOME, CLAUDE_CONFIG_DIR.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/write-rules.test.sh
  - Normal repo → jira.md written ("the Jira rule is written into the generated rules folder").
  - Unignored folder → no output, but the exclude file gains the entry ("an unignored rules folder raises no warning").
  - A second run → overwrite, silent ("a second start overwrites the rule and an ignored folder stays silent").
  - No CLAUDE_PROJECT_DIR → payload cwd, and no git means no warning ("without CLAUDE_PROJECT_DIR the payload cwd is the working copy…").
  - Home, config folder, below config → one line and nothing written ("a session in the home folder…", "a session in the config folder…", "below the config folder…").
  - No CLAUDE_CONFIG_DIR → `~/.claude` is the config folder ("without CLAUDE_CONFIG_DIR the config folder is ~/.claude").
  - A folder below home → written ("a working copy below the home folder still receives the Jira rule").
- **Company coupling:** The `refine/` folder name and the rule content (jira.md names twg, boards and statuses).
- **Generic form:**
  - One `rules-sync` hook. Config: `rules.target: ".claude/rules/harness"` and `rules.sources: [{from: "<plugin>/rules", into: "", scope: "always"}, {from: "<plugin>/rules/stack", into: "backend", when_stack: "backend"}, {from: "<plugin>/rules/groups/<group>", override: true}]`.
  - Behavior flags: `wipe_own_subfolder`, `warn_if_unignored`, `auto_exclude`.
  - Cross-plugin differences:
    - jira writes flat into refine/. It has no stack check, no group variants, no wipe of its own folder, no "not a directory" or "no rule files" messages, and no positional WORKING_COPY argument. It uses lib session_dir and never warns.
    - The stack copies (backend, frontend, ops) write into `refine/<stack>/`, run only when `working_copy_stack` matches, wipe their own subfolder (in other stacks too), apply `rules/groups/<group>/` overrides, and accept a WORKING_COPY argument.
    - Core copies the harness-root `rules/`, found through REFINE_HARNESS_ROOT, `../..` or the marketplace clone. It is the only copy that warns about an unignored folder.

### deny-mirror-edit

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/deny-mirror-edit.sh
- **Event / Invocation:** PreToolUse `Edit|Write|MultiEdit|NotebookEdit`
- **Behavior:**
  1. Needs jq; without it, exit 0.
  2. path = `tool_input.file_path // tool_input.notebook_path`. If empty, exit 0.
  3. Reads `mirror` (`.claude/rules/refine/decisions`) and `harness_mirror` (`docs/decisions`) from data/decisions.json.
  4. A relative path is prefixed with payload `.cwd`. Then `//` becomes `/` and `/./` becomes `/`, repeated.
  5. The path matches when it contains `/<mirror>/` as whole segments, or contains `/<harness_mirror>/` and `<prefix>/<harness_mirror>/.pulled` exists. The stamp proves it is the generated mirror and not another repo's docs/decisions.
  6. source_url = the value after `source: ` in the existing file's front matter.
- **Decision / Outputs:**
  - On a match it prints `{"hookSpecificOutput":{"hookEventName":"PreToolUse","permissionDecision":"deny","permissionDecisionReason":"<path> is inside the local mirror <mirror>/. The mirror is generated from Confluence and is never edited by hand. Edit the record on Confluence: <url>"}}`.
  - With no source line the reason ends "…The mirror file header names the page in its source line."
  - Always exit 0.
- **Inputs:** payload tool_input, cwd; data/decisions.json; the target file's header; the `.pulled` stamp.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/deny-mirror-edit.test.sh
  - Absolute path in the mirror → deny ("a path inside the mirror is denied").
  - The reason carries the URL ("the denial names the Confluence page from the file header").
  - A new file, no header → deny with the generic text ("a new file inside the mirror is denied without a header to read").
  - Relative path → resolved against cwd and denied ("a relative path … resolved against cwd and denied").
  - `a//b` and `/./` → normalised and denied ("a doubled slash or dot segment does not slip past").
  - notebook_path → deny ("a notebook path inside the mirror is denied").
  - A path outside → silent ("a path outside the mirror passes silently").
  - `decisions-old/` → pass ("a folder that only shares the prefix passes").
  - A look-alike without a slash → pass ("a look-alike segment without the slash passes").
  - docs/decisions with a stamp → deny and name the page ("a path inside the committed mirror with a stamp is denied").
  - A new file there → deny ("a new file inside the committed mirror is denied").
  - docs/decisions without a stamp → pass ("a docs/decisions folder without a stamp belongs to another repository and passes").
  - No path → pass ("a payload without a path passes").
  - No jq → pass ("a missing jq fails open").
- **Company coupling:** The mirror paths in decisions.json, the word "Confluence" in the text, and the `.pulled` stamp name.
- **Generic form:**
  - Hook `protect-generated`. Config: `generated_paths: [{path: ".claude/rules/harness/decisions", stamp: null, source_field: "source", edit_hint: "Edit the record at its source: {source}"}, {path: "docs/decisions", stamp: ".pulled"}]`.
  - It reads the payload and returns a PreToolUse deny JSON with no adapter. Path normalisation and segment matching are generic.

### check-issue-status (record mode: PreToolUse / PostToolUse Bash)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/check-issue-status.sh
- **Event / Invocation:** PreToolUse Bash and PostToolUse Bash (the same script; it branches on `hook_event_name`).
- **Behavior:**
  1. A lib failure gives stderr and exit 0. It needs jq and git.
  2. Only `tool_name == Bash`. It strips heredocs from `tool_input.command`.
  3. Anchors with the backtick withheld:
     - PreToolUse matches `gh pr merge` only. The merge records before it runs, because `--delete-branch` switches the branch away.
     - PostToolUse matches git push (with `git_invocation`) or `gh pr (create|ready|merge)`.
  4. cd to the payload cwd. If not in a repo, exit.
  5. Branch = `git rev-parse --abbrev-ref HEAD`.
  6. `issue_key`:
     - `epic/*` gives none.
     - A branch without `/` gives none.
     - Otherwise the slug after the first `/` matching `^[a-z]+-[0-9]+` is uppercased (`feature/hap-12-foo` → `HAP-12`).
     - No key: exit.
  7. Appends `root<TAB>branch` to `/tmp/claude-issue-status-<sid>.claims` if the line is absent, through write_state_file. No network call.
- **Decision / Outputs:** No stdout; exit 0. Side effect: the claims file.
- **Inputs:** payload session_id, hook_event_name, tool_name, tool_input.command, cwd; git HEAD.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/check-issue-status.test.sh
  - `gh pr ready` → recorded ("gh pr ready records the branch").
  - `git push` → recorded ("a push records the branch").
  - `git log` → nothing ("a read records nothing").
  - No gh or twg call while recording ("recording makes no network call").
  - Pre `gh pr merge` → recorded ("a merge records the branch before it runs, since --delete-branch switches away").
  - Pre push → not recorded ("before it runs, only a merge records").
  - `epic/x` → nothing ("an epic branch records nothing").
- **Company coupling:** The branch-name convention `<type>/<key>-slug`, the lowercase key slug and the `epic/` prefix.
- **Generic form:**
  - Hook `issue-claim`. Config: `tracker.branch_key_pattern: "^[^/]+/([a-z]+-[0-9]+)"`, `tracker.branch_skip: ["^epic/"]`, `issue_claim.triggers: {pre: ["gh pr merge"], post: ["git push", "gh pr (create|ready|merge)"]}`.
  - The forge CLI strings should come from `forge.capabilities.cli_patterns`.
  - The state file goes under `harness.state_dir`.

### check-issue-status (Stop mode)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/check-issue-status.sh
- **Event / Invocation:** Stop
- **Behavior:**
  1. Needs gh and twg, and the claims file present through state_file_present. Otherwise exit 0 without reading anything.
  2. For each claim `root<TAB>branch`, in a subshell:
     - key = issue_key(branch); board = the key prefix.
     - The reference `references/jira/<board lowercased>.md` must exist.
     - `tracked_snapshot branch` gives the PR and the default branch.
  3. Expected rank from the PR:
     - OPEN and draft → 2 (🚀 in-flight).
     - OPEN and ready → 3 (🔍 first review).
     - MERGED with baseRefName == default → 5 (📦 deploy-queue).
     - Anything else (closed, merged into an epic branch, no PR) exits.
  4. `role_word(rank)`: from the "🎭 Role → word" table, the first backticked token of the second cell. "— none" gives empty, and empty exits.
  5. Reads the issue: `twg_json jira workitem get KEY --fields status,issuetype`. Failure exits (fail open). It needs `issuetype.hierarchyLevel == 0`, so epics and subtasks are skipped.
  6. Current rank = the index (1..6) of the role whose word equals the status name, case-insensitive. Otherwise statusCategory `new` → 0, `done` → 7, anything else exits.
  7. Owed when current < expected, or when expected == 2 and current == 3 (a PR moved back to draft).
  8. Fingerprint `KEY|word|status`:
     - Dedupe per KEY within the run, so two worktree claims answer once.
     - Skip fingerprints already in `/tmp/claude-issue-status-<sid>.blocked`.
     - Append fresh ones.
- **Decision / Outputs:**
  - When anything is owed, stdout gets one Stop decision:
    ```
    {"decision":"block","reason":"Pull request #N is open as a draft|is open and ready for review|is merged into `develop`, and KEY still reads `S`. … belongs in the <role>, `<word>` on this board. Move it before the turn ends:\n\n  twg jira workitem transition --id KEY --transition-id \"<word>\"\n\nIf the issue rightly stays where it is, say why in your hand-off and end the turn again."}
    ```
  - Several owed issues are joined into one reason. Exit 0.
- **Inputs:** the claims and blocked files; board references; `gh api graphql`; `twg jira workitem get`.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/check-issue-status.test.sh
  - Silent cases:
    - No claim → no reads ("no claim: nothing is read").
    - Draft PR + In Progress → silent ("a draft request and an issue in flight").
    - Ready + Internal Review → silent ("a ready request and an issue in first review").
    - The issue ahead of the PR → silent ("an issue ahead of the request is left alone").
    - Merged + Done → silent ("a merged request and a closed issue").
    - Merged into epic/x → silent ("a merge into an epic branch owes nothing").
    - Closed PR → silent ("a closed request owes nothing").
    - No PR → silent ("no request owes nothing").
    - An epic issue → skipped ("an epic is skipped").
    - An unknown status in category indeterminate → silent ("a status no role names, in flight, is left alone").
    - No twg → silent ("no twg: fail open"); twg erroring → silent ("Jira unreadable: fail open").
  - Blocking cases:
    - Draft + Next up → block with In Progress ("a draft request and an issue still in pre-work").
    - The same state on a second Stop → silent ("the same state never blocks twice").
    - Ready + In Progress → Internal Review ("a ready request and an issue in flight").
    - Draft + Internal Review → In Progress ("a request back in draft takes the issue back in flight").
    - Merged + Internal Review → Live Deployment ("a merged request and an issue in first review").
    - Unknown status in category new (Selected) → block ("a status no role names, not started, is behind").
    - A merge that ended with HEAD on develop still blocks, because the claim was recorded pre-merge ("a turn that merged and ended on develop still owes the deploy-queue move").
    - Branch `x/hap-1-foo-2` with no PR → uses `x/hap-1-foo` ("a -2 worktree branch answers for the request on the name without the suffix").
    - Two claims, one key → one message ("two worktrees of one issue answer once").
  - Board cases:
    - FB (all roles none) → silent ("a board whose roles read none owes nothing").
    - Board zz with no reference → silent ("a board with no reference owes nothing").
- **Company coupling:**
  - Role ranks and emoji names.
  - The board reference Markdown table as the data source.
  - The twg command line in the message.
  - The literal `develop` (it is the GraphQL default in the message).
  - The /tmp paths.
  - Jira status categories new, indeterminate, done.
  - hierarchyLevel 0.
- **Generic form:**
  - Hook `status-follows-pr`. Config:
    ```
    tracker.projects.<KEY>.roles: {pre_work:"Next up", in_flight:"In Progress", first_review:"Internal Review", stage_verification:"External Review", deploy_queue:"Live Deployment", closing:"Done"}
    ```
    (null switches a role off) and
    ```
    status_follows_pr.map: [{pr:"draft", role:"in_flight"}, {pr:"ready", role:"first_review"}, {pr:"merged_default", role:"deploy_queue"}]
    ```
    with `regress_from: {in_flight: [first_review]}`.
  - Adapter calls:
    - `forge.pr_get {branch}` → `{default_branch, pr:{number,state,draft,base}}`
    - `tracker.get_issue {key, fields:["status","type"]}` → `{key, status:{name, category:"todo|in_progress|done"}, type:{name, level: 0|1|-1}}`
  - The block message offers `tracker.transition {key, to:"<status>"}` as a harness command (`harness tracker transition KEY "<status>"`), not a twg line.

### check-jira-fields

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/check-jira-fields.sh
- **Event / Invocation:** PostToolUse `Bash|mcp__.*__createJiraIssue|mcp__.*__editJiraIssue|mcp__.*__transitionJiraIssue`
- **Behavior:**
  1. Needs jq and twg (fail open). response = `tool_response` as a string.
  2. Haystack by tool:
     - createJiraIssue: the response, where `.key` holds the key.
     - edit/transition: `tool_input.issueIdOrKey`.
     - Bash: the command must match a write form:
       - `jira issue (create|move|edit|assign)` (jira-cli)
       - `pnpm run jira:write`
       - `twg [option tokens] jira workitem (create|create-bulk|update|transition|bulk-transition)`, where only `-x`/`--x [value]` tokens may sit between twg and jira
       - `curl` with `-X PUT|POST` (also `-XPOST`) and `rest/api/<n>/issue`
       - Anchors come from lib, so `CI=1 sudo twg …`, `for …; do twg …`, `$(twg …)` count. Quoted text, commit messages and backticked mentions do not.
       - Create forms also append the response, to catch the printed new key.
  3. Keys: `[A-Z][A-Z0-9]+-[0-9]+`, unique, at most 10. The board of the first key selects `fields_for`.
  4. Query 1: `key in (K…)` with fields status, assignee, issuetype, subtasks, description, `<estimate_field>`, `<sprint_field>`, through `twg_json jira workitem query --jql … --fields … --limit 100 </dev/null`; it reads `.data.issues`.
  5. Only issues with `statusCategory.key == "indeterminate"` count. The gaps:
     - owner: missing when no assignee, owner is on, and not (hierarchy > 0 and epic_owner false).
     - body: missing when description is null and description is on (one word counts).
     - estimate: missing when the estimate field is null and estimate is on. Exempt when the issue is a parent: hierarchy > 0, has subtasks, or is named in the query-2 result.
     - sprint: missing when no sprint has state active and sprint is on. Exempt when hierarchy != 0 (epic > 0, subtask < 0). An issue with children still needs one.
  6. Query 2 (only when estimate gaps exist): `parent in (…)` → the parents of those children are exempt.
  7. Query 3 per project with sprint gaps: `project = P AND sprint in openSprints()` with the sprint field. It takes the first sprint with state active: id and name.
- **Decision / Outputs:** With gaps, exit 2 and stderr:
  ```
  The write landed, but Jira is not true yet. These issues are on the board incomplete.
    KEY: no owner → twg jira workitem update --id KEY --assignee me
         no body → twg jira workitem update --id KEY --description-file body.md --description-format markdown
         no estimate → twg jira workitem update --id KEY --field customfield_10016=<1-8>
         no sprint → twg jira workitem update --id KEY --field customfield_10020=<id>   # <name>
                   | P has no open sprint. Move the issue back off the board.
  Fill them in, or move the issue back off the board…
  ```
  Otherwise exit 0 and silence. Every error (no twg, network, errorMessages, no jq) gives exit 0.
- **Inputs:** payload tool_name, tool_input, tool_response; data/fields.json; the user override `${CLAUDE_CONFIG_DIR:-~/.claude}/refine-jira/fields.json`.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/check-jira-fields.test.sh
  - Gap detection:
    - Complete → silent.
    - Missing estimate, owner or sprint → one fix each.
    - Only a future or closed sprint → still blocks.
    - All three missing → three fixes.
    - Missing description → blocks; a one-word body satisfies.
    - An epic or subtask without a body blocks.
    - No open sprint → the "no open sprint" line.
    - Subtasks, or children linked by parent, exempt the estimate.
    - An ordinary issue with a child still needs a sprint.
    - An epic or subtask is never blocked for a sprint.
    - Category new and done are never checked.
  - Per-board rules:
    - LEG without estimate or sprint passes; LEG blocks on the owner alone.
    - HAPI passes.
    - WH (Datapool) gets the same demands as HAP.
    - RS complete passes; an RS epic without an owner passes; an RS epic without a body blocks on the body alone; an RS task gets three fixes.
    - A HAP epic without an owner blocks.
    - FB is held to nothing.
  - User override:
    - It turns HAP estimate off, and turns description off.
    - The override under CLAUDE_CONFIG_DIR renames the field to customfield_99999.
  - Matching:
    - An MCP transition is matched; an MCP create is matched through tool_response.key.
    - A shell create is matched on the printed key.
    - `twg -o json --output-summary none jira workitem update` (global options) is matched, including a create.
    - Also matched: `--description-file`, `curl -XPOST …/rest/api/3/issue/HAP-1/transitions`, `CI=1 sudo twg …`, a for-loop body, `jira issue move`, `echo $(twg …)`.
  - Never matched:
    - `twg jira workitem get`
    - `git commit -m` naming a write
    - an echo with quotes
    - a commit "HAP-1 - move it"
    - `twg confluence search` with a write in the CQL
    - a backticked mention in a commit
  - Fail open: unreachable, API errorMessages, missing twg, missing jq.
  - The hook and lib source hold no board status word.
- **Company coupling:**
  - Custom field ids customfield_10016 and customfield_10020.
  - The board keys in fields.json.
  - The Jira JQL functions (openSprints, `parent in`).
  - Jira statusCategory keys and hierarchyLevel.
  - The MCP tool names, the CLI patterns (jira-cli, twg, `pnpm run jira:write`, the curl REST path) and the twg fix lines.
- **Generic form:**
  - Hook `tracker-completeness`. Config:
    ```
    tracker.required_fields: {defaults: {owner:true, epic_owner:true, description:true, estimate:true, sprint:true}, projects: {LEG:{estimate:false, sprint:false}, FB:{owner:false, description:false, estimate:false, sprint:false}, ...}}
    ```
    plus a user-level override file deep-merged on top.
  - The field ids move into the adapter: `tracker.fields {project}` → `{estimate:"customfield_10016", sprint:"customfield_10020"}`.
  - The write detection comes from the adapter: `tracker.capabilities` → `{mcp_write_tools:[regex], cli_write_patterns:[regex], create_patterns:[regex], key_pattern:"[A-Z][A-Z0-9]+-[0-9]+"}`.
  - Adapter calls:
    - `tracker.search {query:{keys:[...]}, fields:["status","assignee","type","subtasks","description","estimate","sprint"], limit:100}` → `{issues:[{key, status:{name,category}, type:{level}, assignee|null, description|null, estimate|null, sprints:[{id,name,state:"active|future|closed"}], subtasks:[key]}], next_cursor|null}`
    - `tracker.children {keys}` → `{parents:[key]}`
    - `tracker.active_sprint {project}` → `{sprint:{id,name}|null}`
  - The fix lines become `harness tracker update KEY --assignee me|--description-file|--field estimate=N|--sprint ID`.

### pull-decisions (session mode)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/pull-decisions.sh
- **Event / Invocation:** SessionStart (timeout 120s)
- **Behavior:**
  1. Needs jq and twg. Otherwise it prints the hint or "jq is missing" and exits 0.
  2. root = `working_copy`. If it is the home or config folder, it prints one line "… is the home folder or inside the Claude config folder" and exits 0.
  3. mirror = `<root>/<mirror>`, which is `.claude/rules/refine/decisions`.
  4. repo = `repo_name`. The group comes from `manifest_entry`. Without a manifest it warns "only records that apply to all repositories were pulled" and keeps only `all`.
  5. Areas: Product plus the stack's area (backend → Backend, frontend → Frontend, ops → Gitops) from `working_copy_stack`.
  6. Search per area: CQL `type=page AND space="H3" AND label="decision-record" AND ancestor=<areaId>`, through `twg_json confluence search query --cql … --limit 100 [--cursor C] --timeout-ms 20000`. It follows `.data.nextCursor`, takes `.data.results[].content.{id,title,_links.webui}`, and dedupes by id.
  7. Per page: `twg confluence content get ID --detail full --format md --body-only --output-file F -o json --timeout-ms 20000`. A failure calls keep_previous: it names the page id and keeps the old mirror, reporting "from <pulled_at> and may be stale", or "No local mirror … exists yet."
  8. It skips a Status that starts with superseded, deprecated, rejected or declined, case-insensitive.
  9. Pages without a header table (no `**Applies to**` row) are left out.
  10. fill_dates: an empty `Date` or `Last evaluated` cell is filled from the first `<time datetime="…">` after `<strong>Label</strong>` in the HTML body (`--format html`), fetched once per page.
  11. Applies-to:
      - When the md cell is one uppercase run (several lozenges glued together), it reads the HTML lozenges `data-type="status"` after `<strong>Applies to</strong>`.
      - Otherwise it splits the md cell on `,;·`, strips `*`, backtick, `\` and a trailing `.`, and lowercases.
      - A match is `all`, the repo name or the group name.
  12. Write: `slug(title).md`.
      - slug: lowercase, non-alnum runs become `-`, "page" if empty, `-<id>` added on collision.
      - Front matter: `title`, `source: <site>/wiki<webui>`, `page_id`, `pulled_at`, and `paths:` (a YAML list of globs from a `Paths` row, split on `,;·` and whitespace, backticks removed). The `paths:` key makes the file a path-scoped rule.
      - Then `# <title>` and the body.
  13. Stamp `.pulled`: pulled_at, records, repo, group, `source: H3 label decision-record`.
  14. It builds in a temp folder and swaps it in (rm then mv), so the mirror is rebuilt, not appended.
  15. It removes the legacy `<root>/.claude/decisions`, and runs exclude_generated if the mirror is unignored.
- **Decision / Outputs:** Always exit 0. Warnings on stdout become session context. Files land in the mirror.
- **Inputs:** data/decisions.json (site, space, label, area ids, mirror); the manifest; twg.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/hooks/tests/pull-decisions.test.sh
  - Selection:
    - A Happy repo gets the Happy and all records; other groups or repos and header-less pages are excluded.
    - The file content (URL, id, title, table) and the stamp contents.
    - An unignored mirror gives no warning but the exclude entry.
    - The search asks for the label in the space.
    - Date filled from HTML; a page with a filled Date is read once.
    - A gem matches by repo name; an escaped `bum\_core` still matches.
    - No match → an empty mirror with a stamp.
  - Refresh and failure:
    - The mirror is rebuilt, not appended.
    - Offline → the previous mirror is kept, exit 0, and its age is named.
    - A good pull prints nothing.
    - An unreadable page keeps the previous mirror and names the page.
    - The cursor is followed to page 2; the envelope is read through the file.
    - Outside the manifest only `all` records are pulled; no manifest → a warning.
  - Areas and filters:
    - Backend Happy gets backend and Product, not frontend.
    - Superseded or deprecated records are not pulled.
    - A Paths row gives a `paths` key; no row gives none.
    - The legacy folder is removed.
    - The search is scoped to the Backend and Product areas, never Frontend; frontend gets frontend and Product.
  - Lozenges:
    - A four-lozenge cell reaches a repo of one of its groups.
    - One HTML read per page; a dated page is not read twice.
    - Four-lozenge and one-lozenge records both reach.
  - Folders and tools:
    - Home, config and below-config folders are skipped with one line ("a session in the home folder writes nothing there and says why" etc.).
    - "without CLAUDE_CONFIG_DIR the config folder is ~/.claude".
    - "a folder below the home folder still receives the decision records".
    - Missing twg → exit 0 with the hint; missing jq says so.
- **Company coupling:**
  - The Confluence site bumg.atlassian.net, space H3, label decision-record, and the area page ids 2147745795, 2147778564, 2147254277 and 2147123210.
  - The area names Product, Frontend, Backend and Gitops.
  - The header-table schema (Status, Date, Applies to, Paths, Last evaluated), the lozenge HTML, and twg's Markdown quirks (`\_` escapes, dropped date nodes).
  - The manifest groups.
- **Generic form:**
  - Hook `docs-mirror`. Config:
    ```
    docs.mirror: {target: ".claude/rules/harness/decisions", query: {space: "H3", label: "decision-record"}, areas: {always: ["product"], by_stack: {backend: "backend", frontend: "frontend", ops: "gitops"}}, area_ids: {product: "...", ...}, skip_status: ["superseded","deprecated","rejected","declined"], header_fields: {applies_to: "Applies to", paths: "Paths", status: "Status", dates: ["Date","Last evaluated"]}, match_keys: ["all", "{repo}", "{group}"]}
    ```
  - Adapter calls:
    - `docs.list {space, label, ancestor|null, cursor|null, limit}` → `{pages:[{id,title,url}], next_cursor|null}`
    - `docs.get {id, format:"md|html"}` → `{id, title, url, body}`
    - Optionally `docs.properties {id}` → `{status, applies_to:[...], dates:{...}, paths:[...]}`, so the adapter parses lozenges and dates and the hook stays format-neutral.

### pull-decisions (--all mode, run by bin/mirror-decisions)

- **Source:** /Users/leon/Workspace/harness/plugins/jira/hooks/pull-decisions.sh `--all`
- **Event / Invocation:** `bash pull-decisions.sh --all`, from /Users/leon/Workspace/harness/bin/mirror-decisions
- **Behavior:**
  - Same pipeline, with these differences:
    - The target is `<root>/docs/decisions` (harness_mirror).
    - The search covers the whole space (no ancestor).
    - It keeps superseded and deprecated records, and pages without a header.
    - Every record matches.
    - No per-file `pulled_at` (a stable diff).
    - The stamp says `scope: all`.
    - No legacy cleanup and no ignore warning.
    - It does not refuse a clone below the config folder.
    - The working-copy mirror is untouched.
- **Decision / Outputs:** Exit 0 on success. A failure goes to stderr with exit 1 (offline, with the mirror age). A missing tool or lib gives exit 2.
- **Inputs:** as session mode.
- **Edge cases covered:**
  - Every record is written, with or without a header; the stamp has scope; no ignore warning; the working copy is untouched; no per-file pulled_at.
  - Offline → exit 1 with the age on stderr; missing twg → exit 2.
  - Superseded records are kept and the whole space is searched.
  - "all-records mode still fills a harness clone below the config folder" (5 files).
- **Company coupling:** as session mode.
- **Generic form:** `harness docs mirror --all [--target docs/decisions]`, the same docs adapter with `ancestor: null` and `filter: none`.

---

### scripts/adf.jq

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/adf.jq
- **Event / Invocation:** a jq module/filter, included by `ticket` and `feedback-triage` to render descriptions and comments.
- **Behavior:** Converts Atlassian Document Format to Markdown.
  - Marks: strong `**`, em `_`, code backticks, strike `~~`, link `[t](href)`.
  - Inline nodes:
    - text; hardBreak gives a newline; mention gives `@name`; emoji gives its text.
    - inlineCard gives `<url>`; status gives `[TEXT]`; date gives the epoch ms as YYYY-MM-DD.
  - Block nodes:
    - paragraph; heading (`#`×level).
    - bulletList `- `; orderedList `1.`; taskList `[ ]`/`[x]`.
    - codeBlock (fenced, with its language); blockquote and panel `> `; rule `---`.
    - table: pipe rows with `|` escaped and a header separator.
    - media gives "(attachment)"; expand gives a bold title then its content; layout gives its columns in order.
  - Unknown nodes recurse into their content. null gives "", a string passes through, and a doc joins its blocks with a blank line.
- **Decision / Outputs:** a Markdown string.
- **Inputs:** an ADF JSON value.
- **Edge cases covered:** ticket.test.sh:
  - "a heading in the body renders as Markdown"
  - "a bullet list renders"
  - "a code block keeps its language"
  - "a table renders with the pipe escaped"
  - "strong, code, and link marks render"
  - "an unknown node type still shows its text"
  - feedback-triage "the body is flattened out of its document format"
- **Company coupling:** Atlassian ADF only.
- **Generic form:** It belongs inside the Jira adapter. The adapter returns `description` and comment `body` already as Markdown, so `tracker.get_issue` always yields `description_md`. No core code knows ADF.

### scripts/count

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/count
- **Event / Invocation:** `count '<JQL>'`
- **Behavior:**
  1. Exactly one argument, else usage and exit 2. jq and twg are required (exit 2 with the install hint).
  2. Pages `twg_json jira workitem query --jql Q --fields key --limit 100 [--after TOKEN]`, collecting `.data.issues[].key` while `.data.pageInfo.hasNextPage`.
  3. The cursor is `.data.pageInfo.endCursor`. An empty or repeated cursor gives exit 1 "Jira sent no new page cursor".
  4. Page cap `COUNT_MAX_PAGES` (default 500); reaching it gives exit 1.
  5. A query failure gives exit 1 with `twg_reason` and a pointer to the JQL.
- **Decision / Outputs:** stdout: the integer count of unique keys. A project with no match gives 0.
- **Inputs:** argv, COUNT_MAX_PAGES.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/count.test.sh
  - Paging:
    - Sums across pages ("the count adds up every page").
    - A duplicate key on two pages counts once ("a key Jira sends on two pages counts once").
    - Three pages cost three calls ("three pages cost three calls").
    - The request is keys only and carries the cursor ("the request asks for keys alone and carries the cursor the page named").
    - No match → 0 ("a query that matches nothing prints 0").
  - Cursor and cap:
    - A repeated cursor → exit 1 ("a cursor Jira sends twice stops the run with exit 1").
    - A next page with no cursor → exit 1 ("a next page with no cursor stops the run with exit 1").
    - An endless server → exit 1 at the cap ("a server that never ends stops at the page cap with exit 1").
    - The cap equals COUNT_MAX_PAGES calls ("the page cap is COUNT_MAX_PAGES calls").
  - Errors:
    - A rejected JQL → exit 1 with a JQL pointer ("a query Jira rejects exits 1 with a pointer to the JQL").
    - A twg crash → exit 1 ("a twg that fails outright exits 1").
    - No query or an extra argument → exit 2 ("a missing query exits 2 with usage", "an extra argument exits 2 with usage").
    - No twg or jq → exit 2 ("a missing twg exits 2 with the install hint", "a missing jq exits 2").
- **Company coupling:** JQL and twg.
- **Generic form:**
  - `harness tracker count QUERY`. It uses `tracker.count {query}` → `{count}` when the adapter supports it, else pages `tracker.search {query, fields:["key"], limit:100, cursor}` → `{issues:[{key}], next_cursor|null}`.
  - The core keeps the dedupe, the repeated-cursor guard and the `tracker.max_pages` cap.
  - The query language is opaque, passed through to the adapter.

### scripts/link

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/link
- **Event / Invocation:** `link FROM TO TYPE`, e.g. `link HAP-1 HAP-2 Blocks` means HAP-1 blocks HAP-2.
- **Behavior:**
  1. Three non-empty arguments, else usage and exit 2. jq, curl and twg are required (exit 2).
  2. Body: `{type:{name:TYPE}, inwardIssue:{key:FROM}, outwardIssue:{key:TO}}`. FROM is the subject of the outward verb; a read-back proved this.
  3. It POSTs to `https://api.atlassian.com/ex/jira/<cloudId efad8af8-…>/rest/api/3/issueLink` inside `twg env --exec -- sh -c '…'`, so `TWG_OAUTH_ACCESS_TOKEN` reaches curl through the environment or stdin and never argv or the output.
- **Decision / Outputs:**
  - 201 → stdout `linked: FROM TYPE TO`, exit 0.
  - No token → exit 2 "no OAuth token" with no request.
  - 401 → exit 1 "session expired … twg login --force".
  - Any other status → exit 1 with `errorMessages` and `errors`.
  - A twg or curl failure → exit 1 "out of reach".
- **Inputs:** argv; the twg profile.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/link.test.sh
  - Success and request shape:
    - "a link Jira stores exits 0 and names the direction"
    - "the first issue goes in as the inward issue, so it blocks the second"
    - "the request posts the type by name to the issueLink endpoint"
    - "the token reaches curl alone, and never the twg arguments or the output"
  - No token: "a profile with no OAuth token exits 2", "… sends no request".
  - Remote failures:
    - "an expired session exits 1 and names the repair"
    - "a type Jira does not know exits 1 with Jira's reason"
    - "an issue Jira does not know exits 1 with Jira's reason"
    - "a network failure exits 1"
    - "a twg that fails outright exits 1"
  - Usage and tools:
    - "a missing type exits 2 with usage"
    - "an empty key exits 2 with usage"
    - "a missing curl exits 2"
    - "a missing jq exits 2"
    - "a missing twg exits 2 with the install hint"
- **Company coupling:** The hard-coded Atlassian cloud id, the REST path, twg OAuth and the link direction semantics.
- **Generic form:**
  - `harness tracker link FROM TO TYPE` → `tracker.link {from, to, type}` → `{ok:true}`, or an error with kind auth, not_found or invalid.
  - Config: `tracker.site`, and `tracker.cloud_id` inside the adapter config only.
  - The adapter owns the token handling. Core rule: no secret in argv.

### scripts/rank

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/rank
- **Event / Invocation:** `rank ANCHOR KEY [KEY...]`
- **Behavior:**
  1. At least two keys, none empty (exit 2). jq, curl and twg are required.
  2. It PUTs `/rest/agile/1.0/issue/rank` with `{issues:[chunk], rankAfterIssue:anchor}` in chunks of 50. The first chunk's anchor is ANCHOR; each later anchor is the last key of the previous chunk.
  3. The token goes as a header file on stdin (`-H @-`), through `twg env --exec`.
- **Decision / Outputs:**
  - 204 → stdout `ranked: <all keys>`, exit 0.
  - 207 or another status → exit 1, naming the `entries[]` whose status != 200 with their errors.
  - No token, 401 and a network failure behave as in link.
- **Inputs:** argv.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/rank.test.sh
  - Success and request shape:
    - "an order Jira stores exits 0 and names the keys"
    - "the first key is the anchor, and the other keys follow it in order, in one request"
    - "the request puts the order to the rank endpoint of the Jira Software API"
    - "more than 50 other keys go out in batches of 50, each after the last key of the batch before"
    - "120 keys exit 0"
    - "the token reaches curl on stdin, and never an argument list or the output"
  - Remote failures:
    - "a partial answer exits 1 with the entry that failed"
    - "a refused order exits 1 with Jira's reason"
    - "an expired session exits 1 and names the repair"
    - "a network failure exits 1"
    - "a twg that fails outright exits 1"
  - No token: "a profile with no OAuth token exits 2", "… sends no request".
  - Usage and tools:
    - "one key exits 2 with usage"
    - "an empty key exits 2 with usage"
    - "a missing curl/jq/twg exits 2"
- **Company coupling:** Jira Agile REST, the cloud id and twg OAuth.
- **Generic form:**
  - `harness tracker rank ANCHOR KEY...` → `tracker.rank {after: ANCHOR, keys:[...]}` → `{ok, failed:[{key, error}]}`.
  - The adapter handles batching; it declares `max_batch` in `tracker.capabilities`. Otherwise the core chunks, chaining each chunk's anchor.

### scripts/route

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/route
- **Event / Invocation:** `route [WORKING_COPY]` (default: cwd)
- **Behavior:**
  1. Needs Ruby (exit 2). The path must be a folder (exit 2).
  2. If `manifest_path` fails, exit 2 with a hint (no REFINE_MANIFEST and no gh).
  3. repo = `repo_name`, from the origin remote, else the folder name.
  4. `manifest_entry`; a missing repo gives exit 1: "… is not in the manifest … Frontend repositories are listed under excluded and have no board yet."
- **Decision / Outputs:** stdout lines `repo=… group=… kind=… deprecated=true|false jira=<comma keys> confluence=<space>`, exit 0.
- **Inputs:** REFINE_MANIFEST, CLAUDE_CONFIG_DIR (cache), gh, the git remote.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/route.test.sh
  - Routing:
    - "a Happy repository routes to its boards and space"
    - "the harness routes to the Refine Studio board and space"
    - "a gem has no board of its own, so the jira line is empty"
    - "a deprecated repository is flagged"
    - "a working copy without a remote is named by its directory"
    - "a repository outside the manifest exits 1 and is named"
    - "a path that is not a directory exits 2"
    - "a machine without ruby fails loud"
  - Manifest source:
    - "without REFINE_MANIFEST the manifest is fetched with gh and cached under the config directory"
    - "a fresh cache is reused without a second gh call"
    - "CLAUDE_CONFIG_DIR moves the cache"
    - "without REFINE_MANIFEST and without gh the script exits 2 with the hint"
- **Company coupling:** The manifest schema and location (refine-studio/harness), the Ruby YAML dependency, and the "Frontend … excluded" message.
- **Generic form:**
  - `harness route [DIR]` → `routing.resolve {repo, path}` → `{repo, group, kind, stack, deprecated, tracker:{projects:[...]}, docs:{space}}`.
  - Config: `routing.source` (a local file, URL+cache TTL, or a command) and `routing.missing_hint`.
  - Parse with jq or yq, or let the routing adapter do it, so there is no Ruby.

### scripts/ticket

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/ticket
- **Event / Invocation:** `ticket KEY [--comments]`
- **Behavior:**
  1. KEY must match `^[A-Z][A-Z0-9]*-[0-9]+`, else usage and exit 2. twg and jq are required.
  2. `fields_for <board>` gives estimate_field and sprint_field.
  3. Runs `twg_json jira workitem get KEY [--comments] --fields summary,status,issuetype,assignee,reporter,priority,labels,parent,subtasks,issuelinks,created,updated,description,<est>,<spr>`. A failure gives exit 1, naming the key, the reason, and `twg whoami`.
- **Decision / Outputs:** Markdown on stdout:
  - `# KEY summary`
  - A two-column table. Rows are skipped when empty:
    - Link `<site>/browse/KEY`, Type, Status `name (category)`, Assignee (or "unassigned"), Reporter, Priority, Estimate
    - Sprint `name (state)` for each, Labels, Parent `KEY summary`, Subtasks `KEY summary`
    - Links `<outward verb> KEY` or `<inward verb> KEY`
    - Created and Updated (date part)
  - `## Description` (ADF to md)
  - With --comments: `## Comments`, with `### author · YYYY-MM-DD` and the body for each.
- **Inputs:** argv; data/fields.json plus the user override; the site from decisions.json or the fields config.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/ticket.test.sh
  - Layout:
    - "the heading carries key and summary"
    - "the table opens with the issue link on the organisation's site"
    - "the field table carries status with its category"
    - "the estimate is read from the board field"
    - "the active sprint is read from the board field"
    - "the parent is listed with its summary"
    - "subtasks are listed"
    - "links are listed with their direction"
  - Request:
    - "the request names the fields and leaves the comments out"
    - "comments are left out unless asked for"
    - "with --comments the request asks for the comments"
    - "with --comments the thread renders with author and date"
    - "a twg that spills to a file is read through the envelope"
  - Errors:
    - "a malformed key exits 2 with usage"
    - "a missing issue exits 1 and names the key and the repair"
    - "a missing issue carries the reason Jira gave"
    - "a failing twg exits 1 with a pointer to twg whoami"
    - "a missing twg exits 2 with the install hint"
  - ADF rendering: the rows listed under adf.jq.
- **Company coupling:** The custom field ids, the bumg.atlassian.net site, ADF and twg.
- **Generic form:**
  - `harness tracker show KEY [--comments]`:
    - `tracker.get_issue {key, fields:"all-standard", comments:bool}` → `{key, url, summary, type:{name,level}, status:{name,category}, assignee|null, reporter|null, priority|null, estimate|null, sprints:[{id,name,state}], labels:[], parent:{key,summary}|null, subtasks:[{key,summary}], links:[{direction:"inward|outward", verb, key, summary, status, category, type, link_type_id}], created, updated, description_md, comments:[{author, author_email|null, created, body_md}], comments_total}`
  - The core renders the Markdown table.

### scripts/ticket-create

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/ticket-create
- **Event / Invocation:** `ticket-create BOARD "SUMMARY" [twg create options…]`
- **Behavior:**
  1. BOARD must start with an uppercase letter and SUMMARY must be non-empty, else usage and exit 2. jq and twg are required.
  2. Title rule: if the first word has no alphanumeric character (an emoji prefix) and more than 6 words follow, exit 2 naming the count, before any twg call. A summary with no leading emoji is not counted.
  3. `--space` or `--summary` among the options → exit 2.
  4. found_key (idempotency):
     - JQL `project = B AND summary ~ "<escaped \" and \\>" AND created >= -1h ORDER BY created ASC`, then an exact summary match in jq. A summary that only contains the given one counts as absent.
     - A failed search gives exit 1 "Create nothing until the search works".
     - A match prints the key on stdout and "already holds this summary" plus the link on stderr ("nothing was created"), exit 0.
  5. Project id: `twg_json jira space get B` → `.data[0].id`. A failure gives exit 1.
  6. Create: `twg -o json --output-summary none jira workitem create --space ID --summary S "$@"`. The key is at `.data.issue.key` (never `.data.key`) when exit is 0 and `.error` is null.
  7. On success: stderr "created KEY. Link: <site>/browse/KEY", stdout the key, exit 0.
  8. No key (a failed or odd answer): search again.
     - Found → "the create answer held no key, but …" plus the key, exit 0.
     - Otherwise exit 1 with Jira's reason and "Never retry a create blind": search before you create again.
- **Decision / Outputs:** stdout: one issue key. stderr: the human report.
- **Inputs:** argv; the site.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/ticket-create.test.sh
  - Create path:
    - "a board with no such summary gets the create and the key from .data.issue.key"
    - "the create carries the project id, the summary, and the options as given"
    - "the report names the creation"
    - "the report carries the issue link"
  - Idempotency search:
    - "an issue with the same summary is returned, not created again"
    - "a found issue is reported with its link"
    - "the report names the issue the search found"
    - "the report says that nothing was created"
    - "the search asks for the summary on the board within the last hour"
    - "a quote and a backslash in the summary are escaped in the JQL"
    - "a summary that only contains the given one counts as absent"
    - "a search that fails stops the run with exit 1"
  - Recovery after a create:
    - "a create answer with no key at the verified path ends in a search, not a failure"
    - "a failed create that the board holds anyway returns the issue"
    - "no key and no issue on the board exits 1"
    - "a refused create exits 1 with Jira's reason"
    - "the failure tells the agent to search before it runs a create again"
  - Title rule:
    - "an emoji-led summary over six words exits 2 and names the count"
    - "an emoji-led summary of exactly six words is created"
    - "a summary with no leading emoji is not counted"
    - "a summary over the limit reaches no twg call"
  - Usage and tools:
    - "--space in the options exits 2"
    - "--summary in the options exits 2"
    - "a missing board exits 2 with usage"
    - "a missing summary exits 2 with usage"
    - "a missing jq exits 2"
    - "a missing twg exits 2 with the install hint"
- **Company coupling:** The emoji-plus-six-words title convention, JQL, twg flags, the project-id lookup and the site.
- **Generic form:**
  - `harness tracker create PROJECT SUMMARY [--field k=v…]`. Config: `tracker.title_rule: {emoji_prefix_max_words: 6}` and `tracker.dedupe_window: "1h"`.
  - Adapter calls:
    - `tracker.find_recent {project, summary_exact, since:"1h"}` → `{issues:[{key,url}]}`
    - `tracker.create_issue {project, summary, fields:{...}, passthrough_args:[...]}` → `{key, url}`. An error without a key makes the core run find_recent again.
  - The core enforces "never retry blind".

### scripts/feedback-triage

- **Source:** /Users/leon/Workspace/harness/plugins/jira/scripts/feedback-triage
- **Event / Invocation:** `feedback-triage [--limit N] [--item KEY]... [--out PATH] [--help]`
- **Behavior:**
  1. Arguments:
     - `--limit` is a positive integer, default 500.
     - `--item` may repeat and is uppercased; it must match `FB-[0-9]+`, else exit 2.
     - A flag without its value, an unknown option, or a limit of 0 or not a number gives exit 2.
     - `--help` prints the usage and exits 0.
  2. Needs jq and twg (exit 2 with the hint).
  3. `twg_json user get` → `.data.email // .data.name`. A failure gives exit 1 with a pointer to `twg whoami` and the reason Jira gave.
  4. JQL:
     - Standing: `project = FB AND (cf[11195] not in (Done, Abandonned) OR cf[11195] is EMPTY) AND (cf[10332] is EMPTY OR cf[10332] != "Yes") ORDER BY updated DESC`.
     - With items: `key in (A, B) ORDER BY updated DESC`.
  5. Fields: summary, issuetype, reporter, created, updated, description, comment, issuelinks, plus the custom fields state cf11195, archived cf10332, prio cf11125, domain cf11126, projects cf11127, note cf11128 and epic cf11229.
  6. Paging: `--limit min(100, remaining) [--after cursor]`, max 50 pages. Stop reasons:
     - complete
     - unmarkedLastPage (hasNext without a cursor)
     - itemLimit
     - repeatedToken
     - pageCeiling
     - Overshoot is cut to the limit. A refused search gives exit 1 with the repair.
  7. Dedupe by key, first wins.
  8. delivery: inward links with type id 10006 that carry fields → `{key, summary, status, statusCategory, type, resolved: category=="done"}`. Links of another type are left out.
  9. Option fields come from `.value`. projects is an array of values. The note may be plain text or ADF. archived is `== "Yes"`.
  10. Comments are sorted by created, oldest first. commentsTruncated = total > shown.
- **Decision / Outputs:** One JSON document on stdout, or in `--out` with "✓ Wrote N feedback items to PATH." on stderr; a write failure gives exit 2.
  ```
  {generatedAt, jiraAccount|null, board:"FB", jql, itemLimit, truncated, stopReason, warnings:[...],
   items:[{key, url, summary, type, reporter|null, created, updated, daysSinceUpdate, description, prio, domain, projects:[], epic, note, state, archived:bool,
           delivery:[{key,summary,status,statusCategory,type,resolved}], comments:[{author,authorEmail|null,created,body}], commentsTruncated}]}
  ```
  - Warnings: each non-complete stop reason, an empty standing query, an item key missing (it reads "unknown" when truncated, else "not an issue on the FB board"), a delivery link without fields, and truncated comments.
  - A jq build failure gives exit 1.
- **Inputs:** argv; twg.
- **Edge cases covered:** /Users/leon/Workspace/harness/plugins/jira/tests/feedback-triage.test.sh
  - Help:
    - "--help prints the usage and exits 0"
    - "--help names the limit and its default"
    - "--help names the item flag and what it takes"
    - "--help names the file flag"
  - Argument errors:
    - "a flag without its value exits 2"
    - "an unknown option exits 2 and names it"
    - "a limit of zero exits 2"
    - "a limit that is not a number exits 2"
    - "an item key from another board exits 2"
  - Item queries:
    - "--item accepts a key in lower case"
    - "--item builds a key query instead of the standing one"
    - "two --item flags name both keys in one query"
    - "a named item the board does not hold is named in a warning"
    - "a named item missing from a truncated run says it is unknown"
  - Standing query and request:
    - "the standing query holds both halves of the lane test"
    - "the standing query tolerates an absent archive flag"
    - "one call asks for every field the board reference names"
  - Paging and stop reasons:
    - "a board that fits one page costs one search call"
    - "a second page is reached through the token the first named"
    - "the second call carries the token the first page named"
    - "an item Jira sends on two pages appears once"
    - "a run that stops at its item limit reads as truncated"
    - "a run that stops at its item limit says so"
    - "the item limit warns that the board holds more"
    - "a complete run is not truncated"
    - "a complete run reports itself complete"
    - "a board that never ends stops at the page ceiling"
    - "the page ceiling is what ends the run, at fifty pages"
    - "the page ceiling names itself in the warning"
    - "a token Jira sends twice stops the run and names its cause"
    - "a repeated token warns that the items are a part of the board"
    - "a page with no token and no last marker names its cause"
    - "an unmarked last page warns that the answer may hold less"
    - "an empty answer warns rather than reading as a settled board"
    - "an empty board still emits a document"
  - Account and auth:
    - "the run names the account it authenticated as"
    - "an account with no email is named by its name"
    - "the run names the board it read"
    - "an expired session exits 1 and names the repair"
    - "an expired session carries the reason Jira gave"
    - "a search Jira refuses exits 1 and names the repair"
    - "a twg that fails outright exits 1 with a pointer to twg whoami"
  - Tools: "a machine without jq fails loud instead of reporting nothing"; "a machine without twg exits 2 with the install hint".
  - Item fields:
    - "the item carries its key"
    - "the item carries its browse URL"
    - "the item carries its type"
    - "the item carries its reporter"
    - "the item carries whole days since its last update"
    - "the body is flattened out of its document format"
    - "the lane is read off the state field"
    - "the triage band is read off the board's own priority field"
    - "the domain is read off the board's own field"
    - "the theme bucket is read as a plain value"
    - "the customer list is read as an array of values"
    - "every customer in the list is carried"
    - "the note is read as the free text it is"
    - "the archive flag is read as a boolean"
    - "an item nobody archived reads false"
  - Delivery links:
    - "the delivery link names the issue it implements"
    - "the delivery row carries the status category"
    - "the delivery row carries its issue type, because a Frontend or Backend type names the team"
    - "a delivery issue in the done category reads resolved"
    - "a link that is not a delivery link is left out"
    - "a delivery link Jira sent with no fields is named in a warning"
  - Comments:
    - "the comments arrive oldest first"
    - "a comment author with no e-mail carries null"
    - "a held-back comment list says so on the item"
    - "a held-back comment list warns for itself"
  - Output file: "--out writes the document to the named file"; "--out reports what it wrote".
- **Company coupling:**
  - Board FB, the custom field ids 11195, 10332, 11125, 11126, 11127, 11128 and 11229.
  - The lane values Done and Abandonned (sic) and the archive value "Yes".
  - Link type id 10006, the site and JQL.
- **Generic form:**
  - `harness tracker export --profile feedback [--limit N] [--item KEY]… [--out PATH]`. Config:
    ```
    exports.feedback: {project: "FB", query: "<opaque standing query>", item_key_pattern: "^FB-[0-9]+$", fields: {state: "customfield_11195", archived: "customfield_10332", prio: "customfield_11125", domain: "customfield_11126", projects: "customfield_11127", note: "customfield_11128", epic: "customfield_11229"}, field_kinds: {projects: "multi", note: "text", archived: "flag:Yes"}, delivery_link_type: "10006", limit: 500, page_size: 100, max_pages: 50}
    ```
  - Adapter calls:
    - `tracker.whoami {}` → `{account}`
    - `tracker.search {query, fields:[...named...], limit, cursor}` → `{issues:[{key, url, summary, type, reporter, created, updated, description_md, custom:{<name>: value}, links:[...], comments:[...], comments_total}], next_cursor|null, has_next:bool}`
  - The core keeps the stop reasons, the dedupe, the warnings and the document shape.

---

## Minimal tracker adapter surface (derived from what the scripts consume)

| Op                         | Request                                            | Response                                                                                    | Used by                                           |
| -------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `tracker.capabilities`     | `{}`                                               | `{key_pattern, mcp_write_tools[], cli_write_patterns[], create_patterns[], max_rank_batch}` | check-jira-fields, rank                           |
| `tracker.get_issue`        | `{key, fields[], comments:bool}`                   | the issue shape under `ticket`                                                              | check-issue-status, ticket                        |
| `tracker.search`           | `{query, keys?, fields[], limit, cursor?}`         | `{issues[], next_cursor, has_next}`                                                         | check-jira-fields, count, feedback-triage         |
| `tracker.count` (optional) | `{query}`                                          | `{count}`                                                                                   | count                                             |
| `tracker.children`         | `{keys[]}`                                         | `{parents[]}`                                                                               | check-jira-fields                                 |
| `tracker.active_sprint`    | `{project}`                                        | `{sprint:{id,name}\|null}`                                                                  | check-jira-fields                                 |
| `tracker.fields`           | `{project}`                                        | `{estimate, sprint, ...}` (logical name to field id)                                        | check-jira-fields, ticket                         |
| `tracker.find_recent`      | `{project, summary_exact, since}`                  | `{issues:[{key,url}]}`                                                                      | ticket-create                                     |
| `tracker.create_issue`     | `{project, summary, fields{}, passthrough_args[]}` | `{key, url}`                                                                                | ticket-create                                     |
| `tracker.transition`       | `{key, to}`                                        | `{ok}`                                                                                      | the check-issue-status hint                       |
| `tracker.link`             | `{from, to, type}`                                 | `{ok}`                                                                                      | link                                              |
| `tracker.rank`             | `{after, keys[]}`                                  | `{ok, failed[]}`                                                                            | rank                                              |
| `tracker.whoami`           | `{}`                                               | `{account}`                                                                                 | feedback-triage                                   |
| `forge.pr_get`             | `{branch}`                                         | `{default_branch, pr:{number,state,draft,base}\|null}`                                      | check-issue-status                                |
| `docs.list` / `docs.get`   | `{space,label,ancestor,cursor}` / `{id,format}`    | `{pages[],next_cursor}` / `{id,title,url,body}`                                             | pull-decisions                                    |
| `routing.resolve`          | `{repo}`                                           | `{group,kind,stack,deprecated,tracker.projects[],docs.space}`                               | route, pull-decisions, write-rules (stack copies) |

Every error shares one shape: `{"error":{"kind":"auth|not_found|invalid|network|unsupported","message":"..."}}`. Kind `auth` maps to the "session expired, log in again" repair; `network` maps to fail-open in hooks and exit 1 in commands.
Status roles, required fields, mirror areas and export field maps are config (`harness.yaml`), not adapter concerns.
