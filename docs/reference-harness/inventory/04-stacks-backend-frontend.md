# Stack plugins: refine-backend and refine-frontend hooks

Two stack plugins ship 18 hook scripts in total. Each plugin also ships its own byte-identical copy of the 1011-line `hooks/lib.sh`, and `bin/check` refuses copies that differ. Backend (Rails) wires 6 hooks and frontend (pnpm/Next.js monorepo) wires 10 behind one launcher. Four mechanisms exist in both plugins: rule delivery at session start, a pinned-tool version check that refuses prompts, format-on-edit, and per-stack command deny lists. Frontend adds a lint-on-stop gate and macOS power management for the length of a turn.
No skill ships an executable: `backend/skills/local-gems`, `frontend/skills/ship` and `frontend/skills/translate` are SKILL.md prose only. `translate` drives `scripts/translate.ts`, which lives in the consumer repo, not in the plugin. `frontend/agents/translator.md` is an agent definition with no script. The templates (`backend/templates/CLAUDE.{app,engine,gem}.md`, `frontend/templates/CLAUDE.app.md`) are Markdown that `bin/scaffold` reads, out of this section's scope.

Shared conventions across all hooks (from `lib.sh`):

- Payload fields are read with `jq -r` (`payload_field`). Without jq, the command gates match against the raw JSON payload and add `"` as an extra boundary. They over-match on purpose and add a "jq is not on PATH" note to the message.
- Root resolution: `working_copy` = git toplevel of `CLAUDE_PROJECT_DIR`, else payload `.cwd`, else `pwd`. A toplevel equal to `$HOME` is ignored (dotfiles repos). `working_copy_with FILE` = the session folder if it holds FILE, else the repo root.
- Command anchoring (`command_start_anchor`/`command_end_anchor`): a pattern matches only at a command boundary. Boundaries are line start, `;`, `&`, `(`, a backtick (callers can withhold it), and an unescaped `|` (an odd run of backslashes escapes it). Allowed prefixes: `VAR=val`, `sudo`, `time`, `env`, `command`, `do`, `then`, `nohup`, `exec`, `{`, and the shell wrappers `(ba|z|k|da)?sh -…c ['"]`. The end anchor is whitespace, `;&|)`, a quote, or end of string.
- `strip_heredocs` drops heredoc bodies before matching. It masks here-strings `<<<` first, and if a delimiter never arrives it prints the held lines back.
- Exit code 2 plus stderr is the deny mechanism on PreToolUse and UserPromptSubmit. A Stop hook blocks with stdout JSON `{"decision":"block","reason":…}` and exit 0, or with exit 2 plus stderr on fail-closed paths.
- Fail-open/closed is decided per hook. A hook that screens every Bash call fails open when its library is broken. The lint gate and the DB-drop guard fail closed.

---

### Session-start rule delivery (write-rules)

- **Source:** `plugins/backend/hooks/write-rules.sh`, `plugins/frontend/hooks/write-rules.sh` (identical except `stack=backend|frontend`). Tests: `plugins/{backend,frontend}/hooks/tests/write-rules.test.sh` (identical except the marker variables). `plugins/frontend/hooks/tests/hooks-json.test.sh` covers the SessionStart wiring.
- **Event:** SessionStart, no matcher. It is the first of two SessionStart commands. Frontend runs it _without_ the `in-pnpm-copy.sh` launcher, because it decides the stack itself.
- **Behavior:**
  1. Resolve the target folder: `CLAUDE_PROJECT_DIR`, else payload `.cwd` (via jq), else `$1`, else `git rev-parse --show-toplevel`, else `pwd`.
  2. If the target is not a directory: print `<self>: <dir> is not a directory, so no rules were written.` and exit 0.
  3. If the target is the home folder, the Claude config dir (`${CLAUDE_CONFIG_DIR:-$HOME/.claude}`), or below the config dir (compared as physical paths, so symlinks resolve): print one line naming the reason and exit 0.
  4. Delete stale flat copies `<target>/.claude/rules/refine/<name>.md`, one for each `<plugin>/rules/*.md` basename. Only this plugin's own file names are deleted, never another plugin's files.
  5. Resolve the stack with `working_copy_stack(repo_root(target))`. The manifest answers first: the entry's `stack`, else the `stacks[kind]` default. The repo name comes from the basename of the `origin` URL without `.git`, else the directory name. The manifest is found as `REFINE_MANIFEST` → `<plugin>/../../manifest.yaml` → `~/.claude/plugins/marketplaces/refine-harness/manifest.yaml` → `~/.claude/refine/manifest.yaml`, never over the network. It is parsed with `ruby -ryaml`. If the manifest gives no answer, the files decide: a `Gemfile` means backend, else `pnpm-lock.yaml` or `package.json` means frontend, else `kustomization.yaml` within depth 3 means ops.
  6. If the stack is known and differs from this plugin's: `rm -rf .claude/rules/refine/<stack>/`, print `<self>: <target> is a <found> working copy, so the refine-<stack> rules were not written.`, and exit 0.
  7. Otherwise `rm -rf` the own subfolder, `mkdir -p` it, and copy every `<plugin>/rules/*.md` into it. If 0 files were copied, print `no rule files found` and exit 0.
  8. Repo-group variants: `working_copy_group` reads the manifest entry's `group` (it must match `[A-Za-z0-9_-]+`). Every `<plugin>/rules/groups/<group>/*.md` is then copied over the top. A variant replaces the rule of the same name, and a variant with no matching rule is added.
  9. If the target is in a git work tree and `git check-ignore -q .claude/rules/refine/<stack>/probe.md` fails, append `.claude/rules/refine/` to `$(git rev-parse --git-path info/exclude)`, adding a newline first when needed. This happens silently. Core owns the warning.
- **Decision:** context only. Stdout reaches the agent. Always exit 0.
- **Inputs:** `CLAUDE_PROJECT_DIR`, `CLAUDE_PLUGIN_ROOT`, `CLAUDE_CONFIG_DIR`, `HOME`, `REFINE_MANIFEST`, payload `.cwd`. Root files: `Gemfile`, `pnpm-lock.yaml`, `package.json`, `kustomization.yaml`, `.gitignore`/`info/exclude`. External commands: `git`, `jq`, `ruby`.
- **Edge cases covered:**
  - Working copy of own stack → every rule lands in `<stack>/`, no output ("a working copy of this stack receives every plugin rule…, silently").
  - Nothing is written flat beside the subfolder ("nothing lands beside the subfolder").
  - Files are byte-identical to their sources.
  - A hand edit is overwritten and a dropped rule is deleted on the next start ("a hand edit is overwritten and a rule the plugin dropped is gone").
  - A flat copy of an own rule is deleted while another plugin's `writing.md`/`jira.md` stays.
  - Foreign-stack working copy → exactly one output line, own subfolder and flat copy deleted, the other stack's subfolder and the always-on rules kept.
  - The manifest says the other stack while the files say own → no rules. The manifest says own while the files say other → rules written.
  - Group RefineStudio variant replaces `<sample>.md`, and `studio-only.md` is added (count = expected+1). Another group, or an unlisted repo → stack-wide rules only.
  - No ignore entry → no warning, entry written to `info/exclude`. The assertion `expect_excluded` is **undefined** in both stack test libs (only `tests/lib.sh` at the repo root defines it). It prints "command not found" and does not count as a failure, so this case is effectively untested here.
  - Ignore on parent `.claude/` counts.
  - Payload `{}` → the current repo is the target.
  - A plain dir outside git with no marker gets the rules, no warning.
  - Nonexistent target → "is not a directory", exit 0.
  - Home folder, config folder, a folder below config, config named via a symlink, session in a symlink to config, default `~/.claude` → skipped with one line, no `.claude/` created.
  - A working copy below home still gets the rules.
  - Installed-plugin layout (`~/.claude/plugins/cache/...`, no manifest reachable) → the files decide, own stack written and foreign skipped.
  - Frontend hooks.json: rules written in a pnpm copy (`typescript.md`). No `frontend/` folder in a copy with a `Gemfile`.
- **Company/stack coupling:** the `.claude/rules/refine/` path, the `refine-<stack>` naming, `manifest.yaml` schema (`repos[].name/group/kind/stack`, `stacks`), the hard-coded `refine-harness` marketplace path, Ruby used as the YAML parser, the stack detection heuristics (Gemfile/pnpm/kustomize), and `REFINE_MANIFEST`.
- **Generic form:**
  ```yaml
  rules:
    target_dir: .claude/rules/{plugin}/{layer} # emptied + refilled each start
    sources: [{ from: rules/*.md }]
    variants: { key: group, from: rules/groups/, { group }, /*.md } # overlay by filename
    applies_when: { stack: backend } # stack from project.stack or detect:
    skip_dirs: [$HOME, $CLAUDE_CONFIG_DIR/**]
    ignore: git_info_exclude # or none | gitignore
  project:
    stack: backend # explicit wins
    detect: [{ file: Gemfile, stack: backend }, { file: pnpm-lock.yaml, stack: frontend }, { glob: '**/kustomization.yaml', depth: 3, stack: ops }]
    group: { from: registry, registry: ./repos.yaml }
  ```

### Pinned tool version check with prompt refusal (check-environment + block-env-skew)

- **Source:** `plugins/backend/hooks/check-environment.sh`, `plugins/backend/hooks/block-env-skew.sh`, `plugins/frontend/hooks/check-environment.sh`, `plugins/frontend/hooks/block-env-skew.sh`. Library functions: `env_skew_set/clear/gate`, `skew_path`, `cli_version_notice`, `ruby_version_pin`, `nvmrc_major`, `write_state_file`, `state_file_present`. Tests: `plugins/backend/hooks/tests/check-environment.test.sh`, `plugins/frontend/hooks/tests/check-environment.test.sh`.
- **Event:** check-environment runs on SessionStart (second command). Frontend runs it via `in-pnpm-copy.sh`, so it is inert without `pnpm-lock.yaml`. block-env-skew runs on UserPromptSubmit, with no launcher on either stack.
- **Behavior (common mechanism):** a SessionStart hook cannot refuse a session, because Claude Code ignores `{"continue":false}` and exit codes there (marked ✅ verified in the code comment). The check therefore records the skew in a file and refuses every later prompt.
  - Record path: `${TMPDIR:-/tmp}/refine-env-skew/<session_id>.<key>`. `session_id` must match `^[A-Za-z0-9_-]+$`, and jq is required. Without either there is no record, so the hook fails open.
  - `env_skew_clear KEY` runs first on every start, so a resumed session on a fixed machine is unblocked.
  - `env_skew_set KEY MSG`: if `REFINE_ALLOW_ENV_SKEW=1`, print `MSG REFINE_ALLOW_ENV_SKEW is set, so prompts go on.` and record nothing. Otherwise print MSG to stdout (the agent sees it). The directory must not be a symlink, and is created with `mkdir -p`, must be owned by the user (`-O`), and gets `chmod 700`. The record is written atomically (mktemp beside it plus `mv -f`), so a planted symlink is replaced and never followed.
  - `env_skew_gate INPUT KEY...` (UserPromptSubmit): for each key, if the record is a regular file, not a symlink, and owned by the user → print to stderr the record content plus `If your shell sets the version up in its init file, the hook may misread it: start Claude Code with REFINE_ALLOW_ENV_SKEW=1 to go on.` and `exit 2`. Otherwise exit 0.
- **Per-stack checks:**
  - Backend, key `backend-rfx` (`cli_version_notice rfx <plugin>/references/local-gems.md`):
    - The verified version is parsed from the reference file with `sed -nE 's/.*verified against rfx ([0-9]+(\.[0-9]+)+)\..*/\1/p'`. It is currently `1.41.0`.
    - If the reference has no such line, print "names no verified rfx version, so the rfx version check is down. Reinstall the plugin."
    - If `rfx` is absent → silent.
    - Installed version = first `X.Y.Z` in `rfx --version`. If none is found → "rfx --version printed no version, so the rfx version check is skipped."
    - Exact string inequality → set skew: "rfx A is installed, but local-gems.md was verified against rfx B. … refuses every prompt … Install rfx B, then start a new session."
  - Backend, key `ruby`:
    - The pin is read from `.ruby-version` at `working_copy_with .ruby-version`: whitespace removed, `ruby-` prefix removed, and the pin must contain a digit.
    - If `ruby` is on PATH: parse `ruby -v`. Strip `ruby `, cut at the first space, then strip `p<digits>…` (patch level).
    - Match rule: current == pin, or current starts with `pin.` (a pin `3.3` accepts `3.3.x`, a pin `3.3.6` is exact).
    - On mismatch: "This shell runs Ruby X, but .ruby-version pins Ruby Y. … rewrites Gemfile.lock … Start a new session under the pinned Ruby, through your version manager (rbenv, mise or asdf)…"
    - The hook never sources a version manager.
  - Frontend, key `node`:
    - `nvmrc_major`: `.nvmrc` with `v` and whitespace removed, cut at the first `.`, and it must be numeric (`lts/jod` → nothing to compare).
    - Node absent → exit 0. Otherwise compare the major of `node -v`.
    - On mismatch: "This shell runs Node vX, but .nvmrc pins Node N. A pnpm install under the wrong Node major silently rewrites the lockfile. This session refuses every prompt. Run nvm use, then start a new session."
  - block-env-skew checks `backend-rfx ruby` (backend) and `node` (frontend).
- **Decision:** SessionStart writes stdout context and always exits 0. UserPromptSubmit exits 2 with the reason on stderr (prompt refused) while a record stands, else exits 0.
- **Inputs:** payload `session_id`, `cwd`. Env: `CLAUDE_PROJECT_DIR`, `TMPDIR`, `REFINE_ALLOW_ENV_SKEW`. Files: `.ruby-version`, `.nvmrc`, `references/local-gems.md` (verified-version line). Commands: `rfx --version`, `ruby -v`, `node -v`, `jq`.
- **Edge cases covered:**
  - Backend: verified rfx → no output. Other rfx → named. ALLOW → notice with no record. rfx printing no number → "skipped" line. rfx absent → silent.
  - Backend Ruby: pinned Ruby `3.3.6` (with `ruby-` prefix in the file) → silent. `2.6.10p210` → "runs Ruby 2.6.10, but .ruby-version pins Ruby 3.3.6". A `3.3` pin accepts 3.3.6 and refuses 2.6.10. No `.ruby-version` → silent. Ruby missing → silent. A session in a subfolder reads the root pin. ALLOW → notice.
  - Backend gate: refuses after an rfx skew (exit 2), passes after a fixed rerun. Same for Ruby.
  - Frontend: pinned major silent. Stale `v20.9.0` vs pin 24 named. Subfolder `apps/web` reads the root `.nvmrc`. ALLOW → notice. `lts/jod` → silent. No `.nvmrc` → silent. Node missing → silent.
  - Frontend gate: refuses the same session (exit 2), lets another `session_id` through, and lets the session through after a fixed rerun.
- **Company/stack coupling:** `rfx` (an internal Refine CLI), the reference-file "verified against" convention, the env var name `REFINE_ALLOW_ENV_SKEW`, Ruby/rbenv/mise/asdf and nvm advice text, the Gemfile.lock/pnpm lockfile rationale, and `/tmp` paths.
- **Generic form:**
  ```yaml
  env:
    on_mismatch: refuse_prompts # or warn
    override_env: HARNESS_ALLOW_ENV_SKEW
    pins:
      - { name: ruby, file: .ruby-version, strip_prefix: 'ruby-', compare: 'ruby -v', extract: 'ruby ([0-9.]+)', match: prefix }
      - { name: node, file: .nvmrc, compare: 'node -v', extract: 'v([0-9]+)', match: major }
      - { name: rfx, expect: '1.41.0', compare: 'rfx --version', extract: '([0-9]+\.[0-9]+\.[0-9]+)', match: exact }
    message: '{name} {actual} differs from pinned {expected}. {hint}'
  ```
  The primitive: a SessionStart check that writes a per-session record, plus a UserPromptSubmit gate that reads it. The pin file is resolved session-folder-first, then repo root. A missing tool or a missing pin is silent.

### Format the edited file (format-file)

- **Source:** `plugins/backend/hooks/format-file.sh`, `plugins/frontend/hooks/format-file.sh`. Tests: `plugins/{backend,frontend}/hooks/tests/format-file.test.sh`. The `hooks-json.test.sh` PostToolUse section also covers it.
- **Event:** PostToolUse, matcher `Edit|Write`. Frontend runs it via `in-pnpm-copy.sh`.
- **Behavior (common):**
  - Lib fails to load → stderr note, exit 0. jq missing → stderr note, exit 0.
  - Read `.tool_input.file_path`. Empty or not a regular file → silent exit 0.
  - Compute the repo root. If the file is not under `<root>/` → silent exit 0 (never format `~/.claude` with the repo config).
  - Run the formatter on the one file only, never repo-wide (latency). Formatter output is discarded and its exit code ignored.
- **Per-stack:**
  - Backend:
    - Extension allowlist: `*.rb`, `*.rake`, `*.gemspec`, `*/Gemfile`, `*/Rakefile`, `*/config.ru`.
    - Root = `working_copy`.
    - Linter choice: `.standard.yml` → `standardrb --fix FILE`, else `.rubocop.yml` → `rubocop --autocorrect FILE`, else silent exit.
    - If `Gemfile.lock` exists, prefix `bundle exec`. `bundle` missing → "bundle is not on PATH…".
    - Without a lockfile the linter itself must be on PATH, else "<linter> is not on PATH and the repository has no Gemfile.lock… gem install <linter>".
    - Runs as `cd root && …`.
  - Frontend:
    - Root = `working_copy_with pnpm-lock.yaml`.
    - Binary is `<root>/node_modules/.bin/prettier`, which must be executable, else "…is missing… (run pnpm install — a fresh worktree has no node_modules). husky + lint-staged still format on commit."
    - Runs `prettier --write --ignore-unknown --log-level warn FILE`. No extension list: Prettier decides, and it honours `.prettierignore`/`.gitignore`, so gitignored files are skipped silently.
- **Decision:** none. Always exit 0, skip notes on stderr.
- **Inputs:** `tool_input.file_path`, `CLAUDE_PROJECT_DIR`, payload `cwd`. Root files: `.standard.yml`, `.rubocop.yml`, `Gemfile.lock`, `pnpm-lock.yaml`, `node_modules/.bin/prettier`. Commands: `bundle`, `standardrb`, `rubocop`, `prettier`, `jq`.
- **Edge cases covered:**
  - Backend: Standard repo → `bundle exec standardrb --fix <file>` recorded exactly. RuboCop repo → `rubocop --autocorrect`, standardrb never runs. No config → nothing runs, no output. `README.md` → ignored. File outside the repo → ignored. Absent path → silent. No jq → message. `Gemfile.lock` without bundle → "bundle is not on PATH". No lock and no standardrb → "standardrb is not on PATH".
  - Frontend: no jq → message and the file unchanged. Normal path → the file is formatted and the args are exactly `--write --ignore-unknown --log-level warn <file>`. Outside the repo → untouched. Absent path → silent. Repo with no node_modules → message mentions `pnpm install`, file unchanged. Broken lib.sh → exit 0, names `/plugin marketplace update refine-harness` and `refine-frontend@refine-harness`.
  - hooks-json: a Rails copy → silent (left to backend). A pnpm copy without Prettier → message.
- **Company/stack coupling:** the choice of Standard/RuboCop/Bundler and Prettier/node_modules layout, the husky + lint-staged fallback note, `brew install jq` advice, and plugin/marketplace names in the messages.
- **Generic form:**
  ```yaml
  format:
    on_edit:
      - { glob: ['*.rb', '*.rake', '*.gemspec', 'Gemfile', 'Rakefile', 'config.ru'], when_file: .standard.yml, run: 'standardrb --fix {file}', wrap_if: { file: Gemfile.lock, prefix: 'bundle exec' } }
      - { glob: ['*.rb', ...], when_file: .rubocop.yml, run: 'rubocop --autocorrect {file}', wrap_if: { file: Gemfile.lock, prefix: 'bundle exec' } }
      - { glob: '*', run: '{root}/node_modules/.bin/prettier --write --ignore-unknown {file}', require: '{root}/node_modules/.bin/prettier', missing_hint: 'run pnpm install' }
    scope: repo_only # skip files outside root
    first_match_wins: true # standard before rubocop
    on_error: ignore # always exit 0, announce skips on stderr
  ```

### Deny destructive DB tasks (deny-db-drop) — backend only

- **Source:** `plugins/backend/hooks/deny-db-drop.sh`. Test: `plugins/backend/hooks/tests/deny-db-drop.test.sh`.
- **Event:** PreToolUse, matcher `Bash`.
- **Behavior:**
  - Fail closed: if lib.sh fails to load → stderr message and **exit 2 on every Bash call**.
  - `lift_command`: `.tool_input.command` via jq. Without jq, the raw payload with `"` as an extra anchor.
  - Empty command → exit 0.
  - Regex is `${start}(bundle\s+exec\s+|bin/)?(rails|rake)\s+(-\S+\s+)*([^\s;&|]+\s+)*db:(drop|reset|purge|migrate:reset|schema:load|structure:load|setup)(:all)?${end}`. It allows flags between the runner and the task, and the task can sit at any position in a task list.
  - Heredocs are not stripped here.
- **Decision:** exit 2 with stderr "Blocked: this command drops or reloads a database. An agent never destroys local data. Ask the developer to run the task by hand… Use a migration or a targeted fixture reload instead." plus the jq note.
- **Inputs:** `tool_input.command`. Command used: `jq`.
- **Edge cases covered:**
  - Blocked: `rails db:drop`, `bin/rails db:drop`, `bundle exec rake db:drop:all`, `rake db:reset`, `RAILS_ENV=test bin/rails db:reset`, `rails db:migrate:reset`, `bin/rails db:schema:load`, `rake db:create db:drop`, `git pull && bin/rails db:setup`, `bundle exec rails -f Rakefile db:purge`.
  - Allowed: `bin/rails db:migrate`, `rake db:create`, `bundle exec rspec`, `git commit -m "rails db:drop no longer needed"`, `echo rails db:drop`, `bin/rails db:seed`, `rails db:drop_table_helper` (the end anchor rejects the suffix).
  - No jq: drop still blocked with the jq note, migrate still passes.
  - Wrappers blocked: `sh -c 'bin/rails db:drop'`, `zsh -ic "bundle exec rake db:reset"`, `{ bin/rails db:drop; }`, `nohup bin/rails db:drop &`, `exec bin/rails db:drop`.
- **Company/stack coupling:** the Rails task names and runners (rails/rake/bin/bundle exec).
- **Generic form:**
  ```yaml
  commands:
    deny:
      - id: db-drop
        runner: '(bundle exec |bin/)?(rails|rake)'
        args_any: ['db:(drop|reset|purge|migrate:reset|schema:load|structure:load|setup)(:all)?']
        message: 'Drops local data. Ask the developer to run it by hand.'
        on_hook_error: deny # fail closed
  ```
  The primitive is a command matcher that is anchored at command boundaries and sees through wrappers.

### Migration timestamp must be "now" (check-migration-version) — backend only

- **Source:** `plugins/backend/hooks/check-migration-version.sh`. Test: `plugins/backend/hooks/tests/check-migration-version.test.sh`.
- **Event:** PreToolUse, matcher `Write` (not Edit).
- **Behavior:**
  1. Lib fails to load or jq is missing → stderr note, exit 0 (fail open).
  2. `file_path` must match `db/migrate/*.rb` or `*/db/migrate/*.rb`. Relative paths are fine. If the path already exists → exit 0 (rewrite of an existing migration).
  3. Version = basename up to the first `_`. It must be exactly 14 digits, else exit 0.
  4. Moved or restored migration: walk up from `dirname` to the nearest existing dir. The check uses the whole file name, not the version alone. Exit 0 if `git -C dir ls-files --cached --others --exclude-standard --full-name -- ':(top,glob)**/<name>'` or `git log --all -1 -- ':(top,glob)**/<name>'` finds the same file name. Outside git → checked.
  5. Parse the version as UTC epoch: BSD `date -u -j -f %Y%m%d%H%M%S`, else GNU `date -u -d`. Round-trip it back with `date -r`/`-d @`. If it does not reprint identically (BSD rolls invalid fields over), the version is invalid.
  6. Valid and |now − version| ≤ 900 s → exit 0. Otherwise deny.
- **Decision:** exit 2 with stderr "Blocked: the migration version V is not the current UTC time, which is NOW. … Create the migration with `bin/rails generate migration NAME`, or run `date -u +%Y%m%d%H%M%S` and write the file again under that version."
- **Inputs:** `tool_input.file_path`. Commands: `git`, `date`, `jq`. Known limit: migrations created via Bash (`cat >`, `git mv`) are unseen.
- **Edge cases covered:**
  - Pass: versions 0, −300 and +300 s from now.
  - Deny: yesterday's date with `120000`, +3600 s (local time instead of UTC), −1800 s, a stale version under `packs/rewards/db/migrate/`, a stale version at a relative path, month 13 (`20261399120000`).
  - Pass: write over an existing file. An untracked migration moved into a pack keeps its version. A deleted migration restored from history. A known name moved into a pack folder that does not exist yet.
  - Deny: a known version reused under another name (both the untracked and the history case). An unknown stale version beside known ones. A stale version outside a git repo.
  - Pass (not a migration): `db/schema.rb`, `db/migrate/README.md`, `db/migrate/add_index.rb`, `app/models/<14digits>_note.rb`, `db/seeds/<14digits>_seed.rb`.
  - No jq → passes with the "jq is not on PATH" note.
- **Company/stack coupling:** the Rails migration naming and `db/migrate` layout, packwerk-style `packs/*/db/migrate`, the 15-minute window, and the RS-2496 incident rationale.
- **Generic form:**
  ```yaml
  files:
    on_create:
      - id: timestamped-migration
        glob: '**/db/migrate/*.rb'
        new_only: true # path absent and name unknown to git index/history
        extract: '^(\d{14})_'
        assert_timestamp: { format: '%Y%m%d%H%M%S', tz: UTC, max_skew: 15m }
        message: 'Use `date -u +%Y%m%d%H%M%S` or the generator.'
  ```
  The primitive: a PreToolUse Write validator for a new file whose name carries a timestamp, with a "known file name → exempt" rule.

### pnpm-only guard (guard-npm) — frontend only

- **Source:** `plugins/frontend/hooks/guard-npm.sh`. Test: `plugins/frontend/hooks/tests/guard-npm.test.sh`. The `hooks-json.test.sh` PreToolUse 0 section also covers it.
- **Event:** PreToolUse, matcher `Bash`, via `in-pnpm-copy.sh`.
- **Behavior:**
  1. Lib fails → stderr note, exit 0 (fail open: it screens every Bash call).
  2. Command from jq, else the raw payload with a `"` anchor and the jq note. Empty → exit 0.
  3. Join backslash-newline continuations into one line.
  4. Subcommands: `install|isntall|add|i|in|ins|ci|clean-install|install-clean|update|up|upgrade|uninstall|unlink|un|remove|rm|r|dedupe|ddp|prune|link|ln`.
  5. Flags allowed between the manager and the subcommand: the value-taking `-w|-C|--workspace|--filter|--dir|--prefix|--registry|--cache|--userconfig|--globalconfig <val>`, or any `-x`.
  6. Pattern: `${start}(npm\s+(flags)*(subcmd)${end} | npx\s+(-\S+\s+)*shadcn([@\s;&|)]|$))`. The start anchor withholds the backtick, so a backticked mention is prose. The anchor also keeps `pnpm` from matching `npm`.
  7. For **every** match (up to 50, then fail closed), decide `runs_outside_this_repo(offset)`:
     - dir = payload `.cwd` (else `$PWD`).
     - The text before the match must be a chain of plain `cd WORD` joined by `&&`/`;` only, else the command counts as inside the repo.
     - The separator before npm must be `;` or `&&`. A `||`, `|`, single `&`, or a newline means inside.
     - Apply each `cd` hop (`~` expands, relative or absolute), then a `--prefix` taken from the npm segment only.
     - The target dir must exist and be a git repo whose `--git-common-dir` differs from this repo's. A worktree of the same repo still counts as this repo.
     - Earlier npm segments are rewritten to a same-length `cd .`, so later matches still see one chain. Offsets are in bytes (multibyte safe).
  8. All matches outside → pass. Any match inside → block.
  9. The Node version is no part of this gate.
- **Decision:** exit 2 with stderr "Blocked: this repo is pnpm-only — npm and npx are not supported here. Re-run the same command with pnpm (`pnpm install`, `pnpm add …`, `pnpm dlx shadcn …`)…" plus the jq note.
- **Inputs:** `tool_input.command`, payload `.cwd`, `HOME`. Commands: `git`, `grep -Eob`, `jq`.
- **Edge cases covered:**
  - Blocked: `npm install` under both a pinned and a stale Node. `npx shadcn add button`. `nvm use && npm install`.
  - Pass in a sibling checkout: `npm ci` with cwd=sibling, `cd sibling && npm ci`, `npm --prefix sibling ci`.
  - Blocked: `npm ci` in the repo. `cd repo/apps/web && npm install` from the sibling. `npm install; cd sibling`. `npm ci && cd sibling`.
  - Pass: `cd sibling && npm install`, `cd sibling; npm install`, `cd repo && cd sibling && npm install`.
  - Spoofs that stay blocked: `echo <60 é>; npm install; cd sibling` (multibyte), `(cd sibling && true); npm install`, `false && cd sibling; npm install`, `cd sibling || true; npm install`, `cd sibling | cat; npm install`, `cd sibling & npm install`, `echo --prefix sibling; npm install`.
  - Multi forms that stay blocked: `cd sib && npm install && cd repo && npm install`, `npm install --prefix sib && npm install`, `cd sib && npm install;cd repo;npm install`, `npm \<newline>install`, `cd sib<newline>npm install`, `cd sib && npm run y && npm install`, `(cd sib && npm install)`.
  - Pass: `cd sib && npm install && npm ci`, `git status`, `pnpm install` on a stale Node.
  - No jq: `npm install` blocked with the note, `git status` passes.
  - Broken lib → exit 0 with the plugin repair text.
  - hooks-json: inert in a Rails copy, blocks in a pnpm copy, and without `CLAUDE_PROJECT_DIR` the cwd decides.
- **Company/stack coupling:** the pnpm-only policy, the shadcn special case, the npm-using v1 sibling checkout exemption, and plugin repair text.
- **Generic form:**
  ```yaml
  commands:
    deny:
      - id: wrong-package-manager
        runner: npm
        subcommands: [install, i, ci, add, update, uninstall, remove, dedupe, prune, link, ...]
        value_flags: [-C, --prefix, --filter, --workspace, --dir, --registry, ...]
        also: [{ runner: npx, first_arg: shadcn }]
        exempt_if_cwd_outside_repo: true # resolve `cd` chains / --prefix; fail closed on doubt
        message: 'Use pnpm.'
        on_hook_error: allow
  package_manager: pnpm # sugar that generates the rule above for npm/yarn
  ```

### No squash merge onto protected branches (check-squash-merge) — frontend only

- **Source:** `plugins/frontend/hooks/check-squash-merge.sh`. Test: `plugins/frontend/hooks/tests/check-squash-merge.test.sh` (uses a fake `gh` that answers `pr view` from a file). The `hooks-json.test.sh` PreToolUse 1 section also covers it.
- **Event:** PreToolUse, matcher `Bash`, via `in-pnpm-copy.sh`.
- **Behavior:**
  1. Lib fails → stderr note, exit 0. Get the command (jq, or raw plus anchor). Then `strip_heredocs`. Protected refs: `^(staging|stage/.+)$`. The start anchor withholds the backtick.
  2. **gh path:**
     - Match `${start}gh( -R X| --repo X| --repo=X)* pr\s+merge${end}`.
     - The argument slice comes from `invocation_arguments`, which cuts from the matched text, stops at `;&|`)`, a newline, or the fence `"`, and gives no args if the match ended on a separator.
     - Tokens are unquoted (quotes and backslashes removed). `--squash`/`-s` sets squash. Value flags (`-A --author-email -b --body -F --body-file -t --subject --match-head-commit -R --repo`) skip their value. The first positional token is the PR.
     - If squash is set: `gh pr view [PR] --json baseRefName --jq .baseRefName`.
     - Empty answer (gh missing or failing) → block "a squash merge is refused until its base branch is known…" with `gh pr view <pr> --json baseRefName` and the `--merge` alternative.
     - Base protected → refuse with the suggestion `gh pr merge <pr> --merge`.
  3. **git path:**
     - Match `${start}git(<git_options>)\s+merge${end}`. Git options include the value-taking `-c/-C/--git-dir/--work-tree/--namespace/--exec-path/--config-env`.
     - In the arguments: `--squash` sets squash (`-s` is a strategy here). Value flags `-s --strategy -X --strategy-option -m --message -F --file -S --gpg-sign --into-name` are skipped. The first positional token is the merged ref.
     - Target = `git branch --show-current`, unless the command contains `git … (checkout|switch) [-flags] ['"]*REF`. The last such switch wins. The ref token excludes whitespace, `;&|()'"\`<>`, and quotes are stripped.
     - Target protected → refuse with the suggestion `git merge --no-ff <ref>`.
  4. Only the first invocation of each kind is read (a known limit). `gh pr merge` without a method flag is left alone.
- **Decision:** exit 2 with stderr "Blocked: this would put a squashed commit on <ref>. Staging keeps one merge commit per change… Squash stays the normal way onto develop…" plus the jq note. Otherwise exit 0.
- **Inputs:** `tool_input.command`. Commands: `gh`, `git`, `jq`. State read: the current branch.
- **Edge cases covered:**
  - Blocked when base=staging: `gh pr merge 123 --squash`, `--squash 123`, `123 -s`, `--delete-branch`, a URL form, a branch-name form. Also no argument (current branch's PR), and a `stage/*` base.
  - The same commands are allowed when base=develop.
  - Slice not moved by an earlier `merge`: `echo merge && gh pr merge 123 --squash`, `git config merge.tool vimdiff && …`, `git log --oneline | grep merge; gh pr merge 123 -s` → blocked on staging and allowed on develop.
  - Allowed: `echo merge --squash && gh pr merge`, `echo merge --squash; gh pr merge 123 --merge`. On staging, `--merge`, `--rebase`, `gh pr view`, `gh pr list --base staging`.
  - `gh pr merge --squash --body staging 123` → the message names PR 123. An empty gh answer → block naming `--json baseRefName`. No gh on PATH → block.
  - git, blocked: HEAD=staging or a `stage/*` branch, and the message names `git merge --no-ff feature/x`. Also `git switch staging && git merge --squash x`, the checkout form, `checkout -b stage/…`, a `zsh -ic` wrapper, quoted `"staging"`/`'staging'`/`"stage/…"`, `switch -c "stage/…"`, and git options before the switch (`-c advice…`, `-C .`, `--no-pager`, `--git-dir .git`).
  - git, allowed: on develop `merge --squash`, `--no-ff`, `--squash -s ours`, `switch "develop" && …`, `git rebase staging`, `git status`.
  - git, blocked on staging with git options on the merge itself: `-c core.pager=cat`, `-C .`, `--no-pager`.
  - Look-alike branches allowed: `staging-mirror`, `stagingx`, `stage-old`.
  - No-space separators blocked: `git switch staging&& …`, `staging;git …`, `"staging"&&git …`. `checkout -b stage/hap-9-x&& …` → the refusal names `stage/hap-9-x.`, not the operator.
  - Allowed: `git switch develop && git merge --squash`. On staging, `--no-ff`, a plain merge, `git fetch origin staging`.
  - Wrappers blocked: `zsh -ic`, `sh -c "…"`, `bash -lc '… -s'`, `zsh -i -c`. Also a squash chained after `&&` and one inside `$(…)`.
  - Inert: `echo 'gh pr merge 123 --squash'`, a commit message quoting it, `grep -r 'git merge --squash' .claude`, backtick prose, and a commit message quoting a squash followed by a real `--no-ff`.
  - Heredoc: a real squash after a heredoc is blocked, so is one after a here-string `<<<`, and so is one after a `<<` inside a quoted string.
  - No jq: the gh squash, the git squash, `echo merge && gh pr merge --squash` and `git -c core.pager=cat merge --squash` are all blocked with the jq note. Unrelated commands are allowed.
  - Broken lib → allowed, names the repair.
  - hooks-json: inert in a Rails copy, refuses in a pnpm copy.
- **Company/stack coupling:** the branch names `staging`/`stage/*`, the `/ship` skill, the weekly `reset-staging.yaml` rebuild, and the GitHub `gh` CLI.
- **Generic form:**
  ```yaml
  git:
    protect_merge_method:
      - branches: ['staging', 'stage/*']
        deny_methods: [squash]
        sources: [git_merge, gh_pr_merge] # gh: resolve base via `gh pr view --json baseRefName`
        unknown_target: deny # fail closed when base cannot be read
        suggest: { git: 'git merge --no-ff {ref}', gh: 'gh pr merge {pr} --merge' }
  ```

### Lint on stop, scoped to the change (run-lint) — frontend only

- **Source:** `plugins/frontend/hooks/run-lint.sh`. Test: `plugins/frontend/hooks/tests/run-lint.test.sh` (pnpm shim, fake caffeinate, fixed commit dates). The `hooks-json.test.sh` Stop 0 section also covers it.
- **Event:** Stop, the first Stop group. It runs in parallel with allow-sleep, via `in-pnpm-copy.sh`. The launcher still runs it when lib.sh is broken.
- **Behavior:**
  1. Lib fails → exit 2, stderr "Blocked: hooks/lib.sh failed to load… Ask the user to update the refine-frontend plugin…" (fail closed).
  2. `stop_hook_active` is read via jq, or via grep `"stop_hook_active"\s*:\s*true` without jq. If true → exit 0 (loop guard).
  3. No jq → exit 2, stderr "Blocked: jq is not on PATH… brew install jq… lint by hand: pnpm exec turbo run lint \"--filter=...[origin/develop]\"". Re-arm caffeinate.
  4. Background-helper deferral: read `transcript_path`. Agent ids with `"status":"async_launched"` minus ids seen in `<task-id>…</task-id>` tags. Any left over → exit 0. This defers to the next Stop and does not silence the check.
  5. `cd` to `working_copy_with pnpm-lock.yaml`. If `$NVM_DIR/nvm.sh` exists (default `~/.nvm`): source it with `set +u` and run `nvm use`.
  6. Scope:
     - If `origin/develop` exists:
       - diff_base = the session-inherited commit: the first `.timestamp` in the first 50 lines of the transcript, shape-checked `YYYY-MM-DDTHH:MM:SS*`, then `git rev-list -1 --before=<ts> HEAD`.
       - Else `git merge-base origin/develop HEAD`. Else `origin/develop`.
       - Changed = `git diff --name-only <base>` plus untracked files from `git ls-files --others --exclude-standard`, filtered to `^(apps|packages)/`. None → exit 0.
       - Command = `pnpm exec turbo run lint --filter=...[<base>]`.
     - Without `origin/develop`: `pnpm run lint`.
  7. No `node_modules/.bin/turbo` → re-arm, stdout `{"decision":"block","reason":"Workspace files changed, but this checkout has no node_modules… pnpm install — then end the turn again."}`, exit 0.
  8. Run with output to `mktemp $TMPDIR/happy-lint.XXXXXX`.
     - Exit 130 or 143 (SIGINT/SIGTERM) → rerun once. Still 130/143 → block "…was interrupted twice (exit status N), so nothing was measured… Run it by hand…" with the log path and the Node-skew note.
     - 137 (SIGKILL/OOM) is not retried.
  9. Nonzero exit → block "`<cmd>` failed. Fix these issues:\n\n<bounded output>\n\nThe output above is shortened. The full output is in <log><node note>". The bound comes from `bound_lint_output`:
     - Lines shaped like tsc `path(l,c): msg`, optionally behind a turbo `pkg:task: ` prefix, are keyed on the message. Repeats are dropped along with their indented continuation lines, and the first one gets `[+N more locations, same message]`.
     - Other lines (ESLint stylish) are kept.
     - Each line is cut at 300 chars (`... [N more characters cut]`). The report holds at most 120 lines, the last one `(N further lines hidden)`.
     - Node note: if the major of `node -v` ≠ the `.nvmrc` major → "Note: the hook ran under Node X but .nvmrc pins N (nvm install N) — the failure above may be the Node skew, not the code."
  10. Success → remove the log and exit 0.
  - Every blocking path re-arms the wake assertion by piping the payload to `prevent-sleep.sh`, because the parallel allow-sleep released it.
- **Decision:** a Stop block via stdout JSON `{"decision":"block","reason":"…"}` with exit 0. Fail-closed infrastructure errors use exit 2 plus stderr.
- **Inputs:**
  - Payload: `stop_hook_active`, `transcript_path`, `session_id`, `cwd`.
  - Env: `NVM_DIR`, `TMPDIR`, `CLAUDE_PROJECT_DIR`.
  - Files: `.nvmrc`, `pnpm-lock.yaml`, `node_modules/.bin/turbo`, the transcript JSONL.
  - Commands: `git`, `pnpm`, `turbo`, `node`, `nvm`, `jq`, `awk`, `comm`.
- **Edge cases covered:**
  - Loop guard: a continuation is never blocked again, with or without jq.
  - No jq → exit 2, names `brew install jq`, still re-arms caffeinate.
  - Scope: no workspace change → passes without running anything, no wake assertion left. A changed workspace without node_modules → block naming the install, and the assertion is re-armed.
  - The lint command is exactly `turbo run lint --filter=...[<base>]`. A failed lint blocks and hands back the output.
  - Interrupts: one interruption then a pass → passes. Two interruptions → reports interrupted plus the manual command, and names the Node skew when `.nvmrc` differs. 137 is not retried. A real error blocks after one run.
  - No `origin/develop` → `pnpm run lint` on the whole tree.
  - A branch sitting on its merge base while develop moved on → passes, with and without a dated transcript, no assertion held.
  - A commit inherited before the session start → not linted. A commit during the session → gate fires. An uncommitted edit → fires. An unparseable start date → falls back (fires).
  - A branch cut from a non-develop parent → turbo is scoped to its own fork point.
  - A live async helper → quiet, no assertion. The helper finished → normal behaviour.
  - Bounding: a 5000-char diagnostic ×9 is cut and listed once, distinct ones survive, and the log path is named. 17 tsc locations collapse with a count, also behind a turbo prefix with continuations. 200 distinct lines → 119 plus the hidden count. Identical stylish lines under different headings all survive.
  - Broken lib → exit 2, "Ask the user" plus the repair.
  - hooks-json: a Rails copy is never blocked. An uninstalled pnpm copy blocks with "no node_modules".
- **Company/stack coupling:** `origin/develop` as the base, `apps/|packages/` workspace layout, turbo plus the pnpm filter syntax, nvm, the tsc/ESLint output shapes, the `happy-lint` tmp prefix, Claude Code transcript internals (`async_launched`, `<task-id>`), and the macOS caffeinate re-arm.
- **Generic form:**
  ```yaml
  stop:
    checks:
      - id: lint
        when_changed: ['apps/**', 'packages/**'] # committed since session start ∪ uncommitted ∪ untracked
        diff_base: [session_start, merge_base: origin/develop]
        run: 'pnpm exec turbo run lint --filter=...[{diff_base}]'
        fallback_run: 'pnpm run lint' # when base ref missing
        require: node_modules/.bin/turbo
        missing_hint: 'pnpm install'
        env_setup: 'source $NVM_DIR/nvm.sh && nvm use' # optional
        retry_on_exit: [130, 143]
        output: { max_lines: 120, max_line_chars: 300, dedupe: tsc }
        defer_while_subagents_running: true
        on_hook_error: block
  ```

### Hold the Mac awake during a turn (prevent-sleep + allow-sleep) — frontend only

- **Source:** `plugins/frontend/hooks/prevent-sleep.sh`, `plugins/frontend/hooks/allow-sleep.sh`, and the lib functions `wake_assertion_pid_file`, `release_wake_assertion`, `hook_session_id`, `write_state_file`. Tests: `plugins/frontend/hooks/tests/prevent-sleep.test.sh`, `plugins/frontend/hooks/tests/allow-sleep.test.sh`, the hooks-json sleep section, and the run-lint re-arm cases.
- **Event:** prevent-sleep runs on UserPromptSubmit (second command). allow-sleep runs on Stop (second group, parallel with run-lint). Both go via `in-pnpm-copy.sh`.
- **Behavior:**
  - PID file is `/tmp/claude-caffeinate-<sid>.pid`. `sid` = `session_id` via jq, or a grep fallback without jq, sanitised to `[A-Za-z0-9_-]`, max 64 chars, `shared` when empty.
  - prevent-sleep:
    1. `caffeinate` absent → exit 0 silently.
    2. Release the previous assertion.
    3. `nohup caffeinate -i -t 3600 &`: idle sleep only, capped at 1 h so an orphan dies.
    4. Write `$!` atomically via `write_state_file` (mktemp plus `mv`, so it replaces a planted symlink).
  - allow-sleep: release only.
  - `release_wake_assertion`:
    1. If the file exists: read its digits, then `rm -f` it unconditionally.
    2. Probe `ps -p PID -o args=` up to 5× at 0.1 s until the args contain `caffeinate`. No such process → return. Never pipe `ps` to `grep -q` (SIGPIPE under pipefail).
    3. A PID that is not caffeinate → leave it alive.
    4. `kill`, confirm the exit up to 10× at 0.1 s, then `kill -9`.
  - Both always exit 0 with no output, since UserPromptSubmit stdout would enter the context.
- **Decision:** none. Side effect only.
- **Inputs:** payload `session_id`. Commands: `caffeinate` (macOS), `ps`, `nohup`, `kill`.
- **Edge cases covered:**
  - prevent: no caffeinate → silent, nothing written. A prompt starts caffeinate and records the PID. The args show `-t` (time-bounded). A second prompt replaces the first rather than stacking. A recorded PID that is no longer caffeinate is left alive. A dangling-symlink plant at the PID path is replaced, not written through. Without jq the PID file is still session-scoped.
  - allow: no caffeinate → silent. A session with no assertion → silent. Release kills it and removes the file. A concurrent session's caffeinate survives. A file whose process is gone is removed. A non-caffeinate PID is left alive and the file is cleaned. Release works without jq.
  - hooks-json: in a Rails copy no PID file and no output. In a pnpm copy both are silent.
- **Company/stack coupling:** macOS `caffeinate`, `/tmp` PID path. There is no frontend reason for it at all; it sits in the frontend plugin only because that is where it was moved from.
- **Generic form:**
  ```yaml
  power:
    keep_awake_during_turn: true
    command: 'caffeinate -i -t 3600' # platform default; linux: systemd-inhibit ...
    max_duration: 1h
    rearm_on_stop_block: true # when a stop check blocks, the turn continues
  ```

### Stack launcher guard (in-pnpm-copy) — frontend only

- **Source:** `plugins/frontend/hooks/in-pnpm-copy.sh`. Test: `plugins/frontend/hooks/tests/in-pnpm-copy.test.sh`. Every wired command in `hooks-json.test.sh` goes through it.
- **Event:** a wrapper around every frontend hook except write-rules and block-env-skew. Usage: `in-pnpm-copy.sh hooks/<name>.sh` (only the basename counts; the prefix lets `bin/check` see the wiring).
- **Behavior:**
  1. Source lib.sh. If that fails: only for `run-lint.sh`, check `$CLAUDE_PROJECT_DIR/pnpm-lock.yaml` or `<git toplevel>/pnpm-lock.yaml` and, if found, `exec` run-lint so its fail-closed block survives. All other hooks → exit 0.
  2. Named hook missing → stderr "in-pnpm-copy.sh: X names no hook beside this launcher.", exit 0.
  3. Read stdin. root = `working_copy_with pnpm-lock.yaml`. No `$root/pnpm-lock.yaml` → exit 0.
  4. `exec bash hook` with the payload on stdin and `CLAUDE_PROJECT_DIR=$root`, so the hook and the launcher agree on one root. The exit code is the hook's.
- **Decision:** passes the hook's exit code through, else 0.
- **Inputs:** `CLAUDE_PROJECT_DIR`, payload `cwd`, root file `pnpm-lock.yaml`.
- **Edge cases covered:**
  - Runs at the root. From `apps/web` it runs with the root as the project dir. The payload is handed through on stdin.
  - A lockfile in the session subfolder `web/` keeps that folder as root.
  - No lockfile → inert. A missing hook → named, exit 0.
  - Broken lib: run-lint still runs and blocks (exit 2) in a pnpm copy, the launcher is inert in a Rails copy, and every other hook fails open.
- **Company/stack coupling:** pnpm-lock.yaml as the stack marker.
- **Generic form:** a per-hook or per-plugin `when` predicate in config instead of a launcher script:
  ```yaml
  stacks:
    frontend: { when_file: pnpm-lock.yaml, root: nearest_with_file_or_repo_root }
  hooks:
    - { use: stop.checks.lint, stack: frontend }
  ```
  The engine resolves one root per stack and exports it to every hook. A hook whose own policy is fail-closed stays fail-closed even when the dispatcher degrades.

### Hook wiring and plugin-level contract (hooks.json)

- **Source:** `plugins/backend/hooks/hooks.json`, `plugins/frontend/hooks/hooks.json`. Test: `plugins/frontend/hooks/tests/hooks-json.test.sh` (frontend only; it asserts the event set is exactly PostToolUse, PreToolUse, SessionStart, Stop, UserPromptSubmit).
- **Event map:**
  - Backend:
    - SessionStart → write-rules, check-environment.
    - PreToolUse `Bash` → deny-db-drop.
    - PreToolUse `Write` → check-migration-version.
    - PostToolUse `Edit|Write` → format-file.
    - UserPromptSubmit → block-env-skew.
  - Frontend:
    - SessionStart → write-rules, in-pnpm(check-environment).
    - PreToolUse `Bash` → in-pnpm(guard-npm), in-pnpm(check-squash-merge).
    - PostToolUse `Edit|Write` → in-pnpm(format-file).
    - UserPromptSubmit → block-env-skew, in-pnpm(prevent-sleep).
    - Stop → [in-pnpm(run-lint)], [in-pnpm(allow-sleep)] as two groups that run in parallel.
- All commands are `bash "${CLAUDE_PLUGIN_ROOT}/hooks/<x>.sh"`. There are no timeouts in hooks.json, so Claude Code defaults apply. The only explicit time bounds are caffeinate `-t 3600`, the 900 s migration window, and the ps probe loops.
- **Company/stack coupling:** the `${CLAUDE_PLUGIN_ROOT}` layout. The byte-identical `lib.sh` copies in each plugin are enforced by `bin/check`.
- **Generic form:** one engine binary registered once per event. It reads `harness.yaml` and dispatches the configured primitives (`rules`, `env.pins`, `format.on_edit`, `commands.deny`, `files.on_create`, `git.protect_merge_method`, `stop.checks`, `power`), each gated by `stack`/`when_file`.
