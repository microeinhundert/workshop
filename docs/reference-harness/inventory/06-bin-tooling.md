# Section: bin/ and bin/lib/ (maintainer and developer scripts)

`bin/` holds the CLI scripts a maintainer or developer runs from a clone of the harness. They are never run by a hook, with one exception: `bin/gates` is run by the verify agent. They are bash with `set -uo pipefail` (no `-e`) and stay bash 3.2-clean, and every one has a process-boundary test in `tests/<name>.test.sh`.
Exit codes are uniform: 0 pass, 1 findings or refusal, 2 cannot run (a missing tool, bad args, a missing file).
`bin/lib/` holds the shared pieces:

- `manifest.rb` is the one manifest schema, loader and query CLI. A copy of its logic is also embedded in `plugins/core/scripts/gates-resolve` and `pr-triage`, because a plugin cannot reach bin/.
- `working-copy.sh` holds repo-name and stack/kind detection.
- `prose.awk` is the machine writing-limit linter. `prose-backlog.txt` lists the files grandfathered from it.

The data model is `manifest.yaml`: organisation, six hard-coded repo groups (with Jira, Confluence and Slack metadata), per-kind defaults (gates, stacks, deploy_branches), repos, and excluded.

---

## A. Shared libraries

### manifest.rb validate

- **Source:** /Users/leon/Workspace/harness/bin/lib/manifest.rb
- **Invocation:** `ruby bin/lib/manifest.rb validate <manifest>`. Called by bin/check (the manifest check), bin/check-manifest (indirectly via tsv), bin/setup (before anything else), and bin/clone.
- **Behavior:** loads YAML with `YAML.safe_load` and validates the whole schema. It prints every problem, one line each, prefixed by the manifest path. It exits 1 if there are problems, 0 if clean. A missing file aborts with `path: file not found`. A parse error aborts with `path: YAML syntax error: ...`. A bad sub-command prints the usage and aborts.
  - **Constants (hard-coded):**
    - GROUPS = Happy, Legacy, Gems, Datapool, Gitops, RefineStudio. Every one is required, and no other is allowed.
    - KINDS = app, engine, gem, infra, tool.
    - STACKS = backend, frontend, ops.
    - STACKLESS_KINDS = tool.
    - ENTRY_KEYS = name, group, kind, stack, deprecated, gates, deploy_branches, sentry, claude_review.
    - GROUP_KEYS = jira, confluence, slack.
    - SENTRY_KEYS = organisation, project.
    - SLACK_KEYS = channel, pr_canvas, sentry_canvas.
    - TOP_KEYS = organisation, groups, gates, stacks, deploy_branches, repos, excluded.
  - **Top-level rules:**
    - The top level must be a mapping.
    - `organisation` must be a non-empty string.
    - `groups` must hold exactly the six groups. Missing and unknown groups are both reported.
    - An unknown top-level key is reported.
  - **Group rules:**
    - `jira` is a list of non-empty strings, and may be empty.
    - `confluence` must be present (a string or null).
    - `slack` is optional. When present it must be a mapping. `channel` must be a non-empty string. `pr_canvas` and `sentry_canvas` must both be present, each a string or null. An unknown slack key is reported.
    - An unknown group key is reported.
  - **Per-kind defaults:**
    - `gates`: kind → a non-empty list of non-blank strings. The kind must be known.
    - `stacks`: kind → a known stack. The kind must be known and must not be `tool`.
    - `deploy_branches`: kind → a non-empty list. The kind must be known.
  - **repos and excluded:**
    - `repos` must be an array.
    - `excluded` must be a list of non-empty strings.
  - **Each repos entry:**
    - `name` must be a non-empty string. Messages are labelled `repos[i]` until the name is known, then `repo NAME`.
    - `group` must be a defined group, and `kind` must be a known kind.
    - Stack resolution:
      - A tool must not end up with a stack, from either its own key or a default ("a tool takes no stack").
      - An explicit `stack` must be known.
      - Otherwise the kind default must supply one ("no stack. Add a `stack`...").
    - `deprecated` and `claude_review` must be `true` or absent.
    - A `gates` or `deploy_branches` override must be a non-empty list.
    - `sentry` must be a mapping with a non-empty organisation and project. An unknown sentry key is reported.
    - An unknown entry key is reported.
  - Names are checked for duplicates across repos and excluded together.
- **Inputs:** a manifest path.
- **Outputs:** problem lines on stdout or stderr, and exit 0/1. It aborts on a missing file or bad YAML.
- **Edge cases covered:** via tests/check.test.sh, which runs it through bin/check:
  - a duplicate name is named; a name both in repos and excluded is a duplicate.
  - an unknown group is named; a missing group is named; a group without a confluence key is named.
  - an unknown kind is named; deprecated must be true or absent.
  - gates: a repository gates override that is not a list; a gates default for an unknown kind; a gates default that is not a list; an empty gates override.
  - deploy branches: a list for an unknown kind; a list that is not a list; an empty list; a repository deploy_branches override passes; an override that is not a list; an empty override.
  - stacks: an unknown stack on a repository; a stack on a tool; a stack default for a tool; an unknown stack default; a stack default for an unknown kind; a repository of a kind with no stack default; a stack override from the known stacks passes.
  - sentry: a field without a project; a field that is not a mapping; an unknown key.
  - slack: a field without a channel; a field missing a canvas key; a canvas id that is not a string; an unknown key; a field that is not a mapping.
  - a manifest that does not parse is named; a missing manifest is named.
- **Company coupling:**
  - The six group names (Happy, Legacy, Gems, Datapool, Gitops, RefineStudio) are hard-coded constants.
  - Group keys are Jira- and Confluence-shaped (`jira` board keys, `confluence` space key).
  - `slack` canvases and `sentry` are vendor-named.
  - The stack names (backend, frontend, ops) match the plugin names.
- **Generic form:**
  - `harness.yaml` gets `repos:` (or keeps a separate `repos.yaml` referenced by `harness.yaml: repos_file`) with schema-driven validation.
  - Groups become user-declared, `groups: {<name>: {tracker: {projects: [..]}, docs: {space: ..}, notify: {channel: .., ...}}}`, with no fixed list.
    - Required-ness becomes `groups_required: [..]` (optional).
  - `kinds:` and `stacks:` are declared in config; `stackless_kinds: [tool]`.
  - Per-entry extension keys go under `meta:` (free-form), so sentry and claude_review become e.g. `features: [review_gate]` and `meta.error_tracker`.
  - The validator is a generic JSON-Schema-like check of `harness.yaml`, plus three semantic rules: unique names across repos and excluded, stack resolution, and the tool-takes-no-stack rule.

### manifest.rb tsv

- **Source:** /Users/leon/Workspace/harness/bin/lib/manifest.rb
- **Invocation:** `ruby manifest.rb tsv <manifest>`
- **Behavior:** validates first (a failure gives exit 1 plus the problems), then prints a flat listing:
  - `organisation\t<org>`
  - `repo\t<name>\t<group>\t<kind>\t<true|false deprecated>` per entry, in file order
  - `excluded\t<name>` per excluded name
- **Inputs:** a manifest path.
- **Outputs:** TSV on stdout.
- **Edge cases covered:** indirectly through check-manifest.test.sh ("a manifest that does not parse is named before gh is called") and clone.test.sh.
- **Company coupling:** none beyond the schema. The `organisation` is a GitHub org.
- **Generic form:** `harness repos list --format tsv|json`, reading `harness.yaml`. Consumers are bin/clone (target resolution) and check-manifest (the GitHub comparison).

### manifest.rb repo

- **Source:** /Users/leon/Workspace/harness/bin/lib/manifest.rb
- **Invocation:** `ruby manifest.rb repo <manifest> <name>`
- **Behavior:** validates, then prints the resolved facts of one repo as `key\tvalue` lines in a fixed order:
  - `name`, `group`, `kind`
  - `stack`: resolved, empty for a tool
  - `deprecated` and `claude_review`: true or false
  - `jira`: the group's board keys, space-joined
  - `confluence`: the group space
  - `sentry_organisation`, `sentry_project`
  - `slack_channel`, `slack_pr_canvas`, `slack_sentry_canvas`
  - one `gate\t<command>` per gate. The entry's own `gates` win, then the kind default, then none.
  - An unknown name aborts with ``repository X is not in `repos` ``. Callers string-match this text to mean "unlisted".
- **Inputs:** a manifest and a repo name.
- **Outputs:** key/value TSV.
- **Edge cases covered:** via scaffold.test.sh (unlisted, tool, deprecated, gates filling) and check-gate-drift.test.sh (an opted-out repository is skipped).
- **Company coupling:** the key names jira, confluence, slack and sentry. Group-level metadata is inherited by the repo.
- **Generic form:** `harness repo resolve <name> --json` returns `{name, group, kind, stack, deprecated, features[], gates[], deploy_branches[], tracker:{projects}, docs:{space}, notify:{...}, meta:{...}}`. Group fields merge into the repo. The "not listed" condition should be a distinct exit code (e.g. 3), not a string match.

### working-copy.sh: repository_name

- **Source:** /Users/leon/Workspace/harness/bin/lib/working-copy.sh (sourced by bin/scaffold)
- **Invocation:** `repository_name DIR`
- **Behavior:**
  - Reads `git -C DIR remote get-url origin`.
  - Strips a trailing `/` and a trailing `.git`, then takes the text after the last `/` and after the last `:`. This handles https and scp-style SSH URLs.
  - With no origin, it falls back to `basename DIR`.
- **Inputs:** a directory.
- **Outputs:** the name on stdout.
- **Edge cases covered:** tests/lib.sh `working_copy` makes the origin a local bare repo `NAME.git` whose dir name differs from the folder. scaffold.test.sh therefore proves the name comes from the remote.
- **Company coupling:** none.
- **Generic form:** a built-in `repo_identity` helper. Config option `harness.yaml: identity: origin|dirname`, plus `remote: origin`.

### working-copy.sh: detected_stack / detected_kind

- **Source:** /Users/leon/Workspace/harness/bin/lib/working-copy.sh
- **Invocation:** `detected_stack DIR`; `detected_kind DIR STACK`
- **Behavior:**
  - detected_stack:
    - a `Gemfile` → backend
    - else `pnpm-lock.yaml` or `package.json` → frontend
    - else a `kustomization.yaml` within maxdepth 3 → ops
    - else empty
    - The order mirrors `working_copy_stack` in the plugins' `hooks/lib.sh`, so two copies of the logic must agree.
  - detected_kind:
    - backend with a `*.gemspec` plus a `lib/**/engine.rb` → engine
    - backend with a gemspec alone → gem
    - other backend → app
    - frontend → app
    - ops → infra
- **Inputs:** a directory.
- **Outputs:** the stack or kind name.
- **Edge cases covered:** scaffold.test.sh: "a gemspec with an engine.rb is a backend engine"; "the detected stack is printed and Enter confirms it"; "with no marker, the typed stack is taken"; "an unlisted repository with no stack marker and no answer is refused".
- **Company coupling:** the stack names. Rails/pnpm/kustomize are assumed as the only ecosystems.
- **Generic form:** `harness.yaml: stacks: {<name>: {detect: [{file: Gemfile}, {file: package.json}, {glob: "**/kustomization.yaml", maxdepth: 3}], kinds: [{when: {all: ["*.gemspec","lib/**/engine.rb"]}, kind: engine}, {when: {any: ["*.gemspec"]}, kind: gem}, {default: app}]}}`. The first stack that matches wins. One implementation serves both bin/ and the hooks.

### prose.awk (writing-limit linter)

- **Source:** /Users/leon/Workspace/harness/bin/lib/prose.awk
- **Invocation:** `LC_ALL=C awk -f bin/lib/prose.awk FILE`. Called by bin/check's prose check.
- **Behavior:** prints `PATH:LINE: [rule] detail` per violation.
  - **Rules:**
    - `sentence`: more than 25 words in one sentence.
    - `paragraph`: more than 6 sentences in a paragraph. List items are exempt.
    - `semicolon`: any `;` in prose.
    - `phrase`: a banned phrase, with its suggested replacement.
  - **Skipped:** headings, table rows (`|`), blockquotes, HTML comments, horizontal rules, YAML frontmatter, and fenced blocks (``` and ~~~).
  - **Masking:** `[text](url)` → text, `<http...>` → "url", inline code → "code".
  - **Sentence splitting:**
    - A split happens at `.`, `!` or `?` followed by whitespace. Closing marks `"'*_)]` may sit between.
    - No split after the abbreviations al, approx, cf, e.g, etc, fig, i.e, no, vs.
    - No split when the next char is lowercase or punctuation.
    - Each `·` segment counts as its own sentence for the word limit.
  - **Banned phrases:** quoted text is excluded from the match.
    - landed; landed on/in develop|main|staging|production
    - blew up; is/are/was/were flaky; flaky tests/specs/suites
    - a rider on; growing this/the change set; under the hood
    - sentence-initial Unfortunately; there seems to be
    - great question; let me know if
    - as discussed/described/mentioned above; see the thread
- **Inputs:** one Markdown file.
- **Outputs:** violations on stdout. bin/check turns them into failures.
- **Edge cases covered:** check.test.sh:
  - "a 26-word sentence is named with its line"
  - "a semicolon in prose is named"
  - "a 7-sentence paragraph is named"
  - "a banned phrase is named"
  - "a heading, a table row, a blockquote and a code block are skipped"
- **Company coupling:** none technical. The limits and phrase list encode the house style of `rules/writing.md`.
- **Generic form:** `harness.yaml: prose: {paths: ["rules/**/*.md", ...], max_words: 25, max_sentences: 6, forbid_semicolon: true, abbreviations: [...], banned: [{pattern: "...", suggest: "..."}], backlog_file: ...}`.

### prose-backlog.txt

- **Source:** /Users/leon/Workspace/harness/bin/lib/prose-backlog.txt
- **Behavior:** a list of 25 repo-relative paths grandfathered from the prose check: docs/adr/0001–0005, plus some plugin references, skills and rules. `#` lines and blank lines are ignored. It is a ratchet: a listed file that now reads clean must be removed.
- **Edge cases covered:** check.test.sh: "a file on the backlog is held back"; "a backlog entry whose file reads clean is named"; "a backlog entry that names no file is named".
- **Company coupling:** none.
- **Generic form:** `prose.backlog: [paths]` in harness.yaml, or a separate file. Keep the ratchet semantics: a clean file must leave the list, and an entry must name a file.

---

## B. bin/check: governance checks (one entry per check)

Common frame for every check below:

- **Source:** /Users/leon/Workspace/harness/bin/check
- **Invocation:** `bin/check [ROOT]`. ROOT defaults to the repo root.
- **Frame:**
  - It needs `ruby`, `shellcheck` and `cmp`. A missing tool or a root it cannot enter exits 2 ("a machine without ruby/shellcheck fails loud instead of skipping...", "a root that does not exist exits 2 and names it").
  - It collects every failure as `✗ <category>: <msg>` on stderr. It ends with `✗ check: N problem(s)` and exit 1, or `✓ check: owners, evals, plugins, manifest, placeholders, marks, hooks, commands, prose, lib, shell` and exit 0.
  - The file walk prunes `./.git`, `./docs/decisions` and `node_modules`.
  - The fixture is tests/fixtures/check/valid: plugins alpha and beta, a skill `greet`, an agent `verify`, a reference `plumbing.md`, a root hook `hooks/harness-guard.sh`, and two `lib.sh` copies. "the valid tree passes with exit 0".

### check: owners

- **Behavior:**
  - Scope: instruction Markdown files (`rules/*.md`, `plugins/*/skills/*/SKILL.md`, `plugins/*/agents/*.md`, `plugins/*/rules/*.md`, `plugins/*/references/*.md`). Each must open with `---` frontmatter on line 1 holding a non-empty `owner:`.
  - Each `plugins/*/.claude-plugin/plugin.json` needs a non-empty `name`, `description` and `version`, and a non-blank `author.name`.
- **Inputs:** the tree.
- **Outputs:** `✗ owners: <file> ...`
- **Edge cases covered:**
  - "a skill without frontmatter is named"
  - "an agent with an empty owner is named"
  - "a root rule without an owner is named"
  - "a plugin rule without an owner is named"
  - "a reference without an owner is named"
  - "a plugin manifest without author.name is named"
  - "a placeholder owner passes the owner check and fails the placeholder check"
- **Company coupling:** none. It rests on the plugin layout convention.
- **Generic form:** `checks.owners: {globs: [...], frontmatter_key: owner, plugin_manifest_required: [name, description, version, author.name]}`.

### check: evals

- **Behavior:** every SKILL.md frontmatter needs `eval:` matching `YYYY-MM-DD ...` (a dated eval) or `🧪 unproven YYYY-MM-DD`. Agents are exempt.
- **Edge cases covered:**
  - "the unproven eval shape passes"
  - "a skill without an eval is named"
  - "an eval without a date is named"
  - "an unproven eval without a date is named"
  - "an agent needs no eval"
- **Company coupling:** none.
- **Generic form:** `checks.evals: {globs: ["plugins/*/skills/*/SKILL.md"], key: eval, pattern: '^(🧪 unproven )?\d{4}-\d{2}-\d{2}'}`.

### check: plugins (marketplace consistency)

- **Behavior:** one Ruby process reads `.claude-plugin/marketplace.json`.
  - The marketplace needs a `name`, an `owner.name`, and a `plugins` array. Each entry needs a `name` and a `source` string starting with `./`, and each source dir must contain `.claude-plugin/plugin.json`.
  - Every `plugins/*/` dir needs a plugin.json, an entry in the marketplace, and a plugin.json `name` equal to the marketplace entry's name.
  - Invalid JSON is reported. A JSON value that is not an object makes Ruby raise, reported as "cannot read the plugin manifests".
- **Edge cases covered:**
  - "a plugin manifest that does not parse is named"
  - "a plugin manifest that is no JSON object fails the check"
  - "a marketplace that is no JSON object fails the check"
  - "a plugin directory missing from the marketplace is named"
  - "a plugin directory without a manifest is named"
  - "a marketplace entry whose source is missing is named"
  - "a name that differs between manifest and marketplace is named"
  - "a marketplace without an owner is named"
  - "a missing marketplace is named"
- **Company coupling:** none. It is Claude Code marketplace format.
- **Generic form:** `checks.plugins: {marketplace: .claude-plugin/marketplace.json, plugin_glob: "plugins/*"}`.

### check: manifest

- **Behavior:** runs `manifest.rb validate manifest.yaml`. Each output line becomes `✗ manifest: ...`.
- **Edge cases covered:** all the manifest cases listed under "manifest.rb validate".
- **Company coupling:** see manifest.rb.
- **Generic form:** `harness validate`, the schema validation of harness.yaml's `repos`, `groups` and `defaults`.

### check: placeholders

- **Behavior:** greps every walked file for `\{\{[A-Z][A-Z0-9_]*\}\}`, excluding `plugins/*/templates/` (the scaffold fills those) and `docs/decisions`. Each hit is reported with its line.
- **Edge cases covered:**
  - "a placeholder token is named with its line"
  - "a token inside the committed decision record mirror passes"
  - "a placeholder inside a plugin's templates is the scaffold's to fill and passes"
- **Company coupling:** none. docs/decisions is the Confluence mirror path.
- **Generic form:** `checks.placeholders: {pattern: '\{\{[A-Z][A-Z0-9_]*\}\}', exclude: ["plugins/*/templates/**", <docs.mirror_dir>]}`.

### check: marks (plumbing claims)

- **Behavior:**
  - Scope: `plugins/*/references/*.md`. Each top-level `- ` or `* ` bullet, with its indented continuation lines, is one claim. Fenced blocks are skipped.
  - A claim must hold exactly one `✅ verify:` or `🧪 unproven:` mark. The failures: no mark (with its line); "more than one mark"; "✅ verify: names no command".
- **Edge cases covered:**
  - "a bullet without a mark is named with its line"
  - "a bullet with two marks is named"
  - "a partly proven claim split into two bullets passes"
  - "a verify mark without a command is named"
  - "bullets outside references are not claims"
- **Company coupling:** none.
- **Generic form:** `checks.claim_marks: {globs: ["plugins/*/references/*.md"], marks: {verified: "✅ verify:", unproven: "🧪 unproven:"}, verified_requires_command: true}`.

### check: commands (skill hand-off prefix)

- **Behavior:**
  - Skill names come from the SKILL.md directory names.
  - The scan covers plugins and rules `*.md`, skipping frontmatter.
  - It flags `(run|type|types|typing) `?/<skill>`(case-insensitive), followed by a char outside`[a-z0-9:/-]`or by end of line. In other words: a bare`/skill`hand-off without its`plugin:` prefix.
  - `/plugin:skill` passes, and a non-harness command passes.
- **Edge cases covered:**
  - "a hand-off without its plugin prefix is named with its line"
  - "a backticked hand-off with a capital Run is named"
  - "a skill the operator types, in a rule, is named"
  - "a skill started by typing it is named"
  - "a hand-off with its plugin prefix passes"
  - "a command that names no harness skill passes"
- **Company coupling:** none.
- **Generic form:** `checks.command_prefix: {enabled: true, verbs: [run, type, types, typing]}`.

### check: prose

- **Behavior:** runs prose.awk under `LC_ALL=C` over `plugins/**/*.md`, `rules/**/*.md` and `docs/adr/*.md`, with the backlog applied (see prose.awk and prose-backlog.txt).
- **Edge cases covered:** see those entries.
- **Generic form:** `checks.prose` (see above).

### check: hooks (registration)

- **Behavior:**
  - Scope: `hooks/*.sh` and `plugins/*/hooks/*.sh`, excluding `lib.sh`.
  - A plugin hook must appear as `hooks/<basename>` in that same plugin's `hooks/hooks.json`. A root hook must appear in `.claude/settings.json` or `settings.local.json`.
  - Otherwise the script header needs `# unregistered: <reason>`, and an empty reason is reported.
- **Edge cases covered:**
  - "a hook under no event is named"
  - "an unregistered hook that says why passes"
  - "an unregistered mark without a reason is named"
  - "a hook dropped from its hooks.json is named"
  - "the harness hook needs .claude/settings.json to list it"
  - "a hook wired in one plugin does not vouch for the same name in another"
  - "a sourced lib.sh is no entry point and needs no event"
- **Company coupling:** none.
- **Generic form:** `checks.hook_registration: {plugin_hooks_json: "plugins/*/hooks/hooks.json", root_settings: [".claude/settings.json", ".claude/settings.local.json"], opt_out_marker: "# unregistered:", libs: ["lib.sh"]}`.

### check: lib (shared hook library identity)

- **Behavior:** every `plugins/*/hooks/lib.sh` must be byte-identical (`cmp`) to the first in path order. Plugins cannot share files, so the library is copied, and this check enforces the copies.
- **Edge cases covered:** "a second lib.sh copy that differs is named"; "a tree with one copy has nothing to compare and passes".
- **Company coupling:** none.
- **Generic form:** `checks.identical_copies: [{glob: "plugins/*/hooks/lib.sh"}]`. Better still, the rebuild has a single source and a build/sync step.

### check: shell (shellcheck)

- **Behavior:**
  - Scope: every `*.sh` file, plus every file whose shebang matches `^#!.*[/ ](ba)?sh\s*$`.
  - shellcheck runs as `shellcheck -x -P SCRIPTDIR -S warning -f gcc`, through `xargs -n 8 -P <ncpu>`. Findings are reported with file:line.
- **Edge cases covered:**
  - "a shell script with a shellcheck warning is named with its line"
  - "a script with a bash shebang and no .sh suffix is linted too"
  - "a finding below warning severity passes"
  - "a machine without shellcheck fails loud instead of skipping the lint"
- **Company coupling:** none.
- **Generic form:** `checks.shellcheck: {severity: warning, extra_args: ["-x"]}`.

### check: bash 3.2 case-in-substitution guard

- **Behavior:**
  - An awk scan flags `case WORD in` inside `$( ... )`, on the same line or on the line after a line ending in `$(`. This guards the bash 3.2 parser bug, since stock macOS ships bash 3.2.
  - Comment lines and single-quoted text are ignored.
  - Reported as a shell failure with its line.
- **Edge cases covered:**
  - "a case inside a command substitution on one line fails and names the line"
  - "a case that opens the line after the substitution fails"
  - "a case in a function and a case in a comment pass"
  - "the word case in a command substitution's arguments or quotes passes"
- **Company coupling:** none. It is macOS-specific.
- **Generic form:** `checks.bash32_compat: true`. A rebuild that runs in another language can drop it.

---

## C. Repository fleet scripts

### check-manifest (manifest vs. GitHub org)

- **Source:** /Users/leon/Workspace/harness/bin/check-manifest
- **Invocation:** `bin/check-manifest [MANIFEST]`
- **Behavior:**
  - It needs ruby and gh (exit 2 if missing). It reads `manifest.rb tsv`. An invalid manifest exits 1 before gh is called.
  - It runs `gh repo list <org> --limit 1000 --json name,isArchived`. A failure exits 2 with a pointer to `gh auth status`.
  - Findings, sorted, on stderr:
    - **unlisted:** on GitHub but in neither repos nor excluded. Comes with a paste-ready stub `    - { name: X, group: , kind:  }`.
    - **removed:** a repos entry gone from GitHub.
    - **removed-excluded:** an excluded name gone from GitHub.
    - **archived:** archived on GitHub but not `deprecated: true`.
  - It ends with `✗ check-manifest: N problem(s) against ORG` and exit 1, or `✓ check-manifest: manifest matches ORG`.
  - Running it on `repos: []` makes it a stub generator.
- **Inputs:** the manifest, plus the GitHub org listing.
- **Outputs:** findings and exit 0/1/2.
- **Edge cases covered:**
  - "a manifest that matches the listing passes"
  - "gh is asked for the organisation named in the manifest"
  - "a repository missing from the manifest is named"
  - "a missing repository comes with a YAML stub to paste"
  - "an entry gone from GitHub is named"
  - "an excluded name gone from GitHub is named"
  - "an archived entry without the deprecated flag is named"
  - "an empty listing reports every entry and excluded name as gone"
  - "a failing gh exits 2 and points at gh auth status"
  - "a machine without gh fails loud"
  - "a manifest that does not parse is named before gh is called"
  - "gh is not called when the manifest is invalid"
  - "a missing manifest is named"
- **Company coupling:** GitHub via `gh`. The org is taken from the manifest `organisation`.
- **Generic form:** the adapter op `forge.list_repos {owner}` → `[{name, archived}]`. Config `harness.yaml: forge: {adapter: <cmd>, owner: <org>}`, with `repos`/`excluded` as above. The command becomes `harness repos audit`.

### check-gate-drift (Claude review workflow drift)

- **Source:** /Users/leon/Workspace/harness/bin/check-gate-drift
- **Invocation:** `bin/check-gate-drift [MANIFEST]`
- **Behavior:**
  - It needs ruby, gh, and the template `plugins/core/templates/claude-review-gate.yaml` (exit 2 if one is missing). An invalid manifest exits 2.
  - For each non-deprecated repo it runs `manifest.rb repo`. A rejected entry counts as an error. A repo without `claude_review true` is skipped.
  - It fetches `gh api repos/ORG/NAME/contents/.github/workflows/claude-review-gate.yaml --jq .content`, decodes it with `base64 -d` (falling back to `-D`), and compares it with the template using `cmp`.
  - Results:
    - **Differs:** prints `drift\tNAME\t<diff hint>`.
    - **gh failure:** if stderr names no 404, or the repo itself is unreadable, it prints `error\tNAME\tgh could not read...`, which counts as an error. Otherwise it prints `missing\tNAME\tno ... Run bin/scaffold`.
  - Summary:
    - errors → "gh failed for N repositories", exit 2
    - drift or missing → "N of M opted-in repositories differ", exit 1
    - clean → `✓ check-gate-drift: M opted-in repositories match the template`
  - The reason it exists: bin/scaffold copies the template once, so a template fix reaches no older copy by itself.
- **Inputs:** the manifest, the template, and the remote file contents.
- **Outputs:** TSV findings and a summary.
- **Edge cases covered:**
  - "a copy that differs is reported as drift and the script exits 1"
  - "a repository without the workflow is reported as missing"
  - "a matching copy and an opted-out repository are not listed"
  - "the summary counts the opted-in repositories"
  - "a gh failure that is not a 404 exits 2 and does not say missing"
  - "no scaffold advice on a gh failure"
  - "an unreadable manifest exits 2, not 1"
  - "every copy matching exits 0"
- **Company coupling:** GitHub contents API, the `claude_review` manifest flag, and a fixed workflow path and template name.
- **Generic form:**
  - Config: `harness.yaml: synced_files: [{template: templates/review-gate.yaml, path: .github/workflows/review-gate.yaml, when_feature: review_gate}]`.
  - Adapter op `forge.workflow_file {repo, path}` → `{content|null, error}` (or a generic `forge.file_get`).
  - Command `harness drift`. The "missing vs error" split needs the adapter to return a distinct not-found status.

### check-rule-homes (migration table vs. source repo headings)

- **Source:** /Users/leon/Workspace/harness/bin/check-rule-homes
- **Invocation:** `bin/check-rule-homes [ROOT]`
- **Behavior:**
  - It needs gh. The source repo is hard-coded as `refine-studio/engineering-rules`.
  - **Table parsing:** it reads `docs/rule-homes.md` table rows `| file | heading | home | ... |`. Cells are trimmed and backticks stripped. It skips the header row (a cell reading "File"), separator rows, and rows with an empty cell. A missing table, or one with no data rows, exits 1 before gh is called.
  - **Fetching:**
    - It lists `.md` blobs via `gh api repos/SRC/git/trees/HEAD?recursive=1` (exit 2 on failure).
    - It fetches each file via `contents/<path>`, base64-decoded.
    - It extracts `#{1,6} ` headings outside fenced blocks.
  - **Findings:**
    - **unmapped:** a heading with no row, unless a `*` wildcard row covers its file.
    - **stale:** a row whose heading is gone, or a wildcard row whose file is gone.
    - **missing:** a `home` that is neither `dropped` nor an existing harness file.
  - It ends with "N problem(s) against refine-studio/engineering-rules" and exit 1, or "✓ ... N headings in M files have a home".
  - It is a one-off migration tool: archiving the source repo waits until this passes.
- **Edge cases covered:**
  - "a source whose every heading has a row passes"
  - "a heading without a row is named with its file"; "the failure counts one problem"
  - "a new heading in a file covered by a wildcard row passes"
  - "a heading inside a fenced code block is not a rule"
  - "a new file without any row names every heading"; "the second heading of the new file is named too"
  - "a home that is not a file in the harness is named"
  - "a row whose heading is gone from engineering-rules is stale"
  - "a wildcard row whose file is gone is stale"
  - "a table without a row fails before gh is called"; "gh is not called for an empty table"
  - "a missing table is named"
  - "a failing gh exits 2 and points at gh auth status"
  - "a machine without gh fails loud"
  - "a root that does not exist exits 2 and names it"
- **Company coupling:** a hard-coded org/repo, GitHub API, and the table location.
- **Generic form:** `harness.yaml: migrations: rule_homes: {source_repo: owner/name, table: docs/rule-homes.md, dropped_marker: dropped}`. Adapter ops `forge.tree {repo}` and `forge.file_get {repo, path}`. It is optional and probably not worth rebuilding beyond a generic "headings coverage" check.

### clone (populate the umbrella folder)

- **Source:** /Users/leon/Workspace/harness/bin/clone
- **Invocation:** `bin/clone [--manifest F] [--umbrella DIR] [--remote BASE] [--include-deprecated] TARGET...`
- **Behavior:**
  - **Defaults:** the umbrella is `$here/../..` (the folder around the harness clone), created with `mkdir -p`. The remote is `https://github.com/<organisation>`, with a trailing `/` stripped.
  - **Requirements and usage:**
    - It needs ruby and git.
    - Exit 2: no target (prints the usage), an unknown option, a flag without its value, a missing manifest.
    - `-h` prints the usage and exits 0.
  - **Targets:** a target matches a repo name or a group name. A target that matches neither prints "❌ ... neither a repository nor a repo group", counts as failed, and the run continues.
  - **Per repo:**
    - A deprecated repo without `--include-deprecated` prints "➖ ... deprecated. Skipped. Pass --include-deprecated" and counts as skipped.
    - An existing dir prints "already in" and counts as present. It is still scaffolded.
    - Otherwise it runs `git clone -q REMOTE/NAME.git DIR </dev/null`. A failure prints "❌ clone of ... failed".
    - A deprecated repo is never scaffolded.
    - Scaffold runs as `bash bin/scaffold --manifest M DIR </dev/null`, with output indented 4 spaces. A scaffold failure counts as failed.
  - **Summary:** "✅ clone: N cloned, N already present, N skipped", or ❌ with "N failed" and exit 1. A rerun is idempotent.
- **Inputs:** the manifest, targets, and the remote base.
- **Outputs:** cloned working copies, scaffold side effects, and a summary.
- **Edge cases covered:**
  - "a repository is cloned into <umbrella>/<name>"
  - "a group clones every repository that is not deprecated"; "and the skip names the flag that includes it"
  - "--include-deprecated clones the deprecated repository"; "and leaves it unscaffolded"
  - "a second run clones nothing and exits 0"; "and names each repository already present"
  - "an unknown target is named and fails"
  - "a failed clone is named and fails"
  - "a missing manifest exits 2"
  - "no target prints the usage and exits 2"; "--help prints the usage and exits 0"
  - "a machine without ruby fails loud"
- **Company coupling:** the GitHub URL default and the umbrella layout convention (ADR-0007).
- **Generic form:** `harness.yaml: workspace: {umbrella: "..", layout: "<umbrella>/<name>"}, forge: {clone_url: "https://github.com/{owner}/{name}.git"}`. Command `harness clone TARGET...`. A `forge.clone_url {repo}` adapter op could replace the template. Each clone runs `harness scaffold` after it.

### gates (print or run the gates of a working copy)

- **Source:** /Users/leon/Workspace/harness/bin/gates
- **Invocation:** `bin/gates [--manifest F] [--run] [WORKING_COPY]`. The verify agent calls it.
- **Behavior:**
  - It delegates resolution to `plugins/core/scripts/gates-resolve --manifest F DIR` and passes its exit code and message through:
    - exit 1: unknown repo, deprecated repo, or missing manifest ("does not exist")
    - exit 2: a bad dir or missing ruby
  - Without `--run` it prints one gate command per line.
  - With `--run` it runs each gate as `(cd DIR && sh -c "$gate")`:
    - It prints `→ gate` before each, then `✓ gate` or `✗ gate (exit N)`.
    - Every gate runs, even after a failure.
    - Failures end with "✗ gates: N gate(s) failed in DIR" and exit 1. Success ends with "✓ gates: every gate passed in DIR".
  - An unknown option exits 2.
- **Edge cases covered:**
  - "a repository outside the manifest is named and exits 1"
  - "a deprecated repository is refused and exits 1"
  - "a missing manifest is named and exits 1"
  - "a working copy that does not exist exits 2"
  - "a machine without ruby fails loud"
  - "an unknown option is a usage error"
- **Company coupling:** none beyond the manifest. It is distinct from `plugins/core/scripts/gate-run`, which writes finish records.
- **Generic form:** `harness gates [--run] [DIR]`. Gates come from `repos[].gates` or `defaults.gates[kind]` in harness.yaml. Optionally, `gates` entries become objects `{name, run, timeout, exclusive}`.

### mirror-decisions (commit a mirror of decision records)

- **Source:** /Users/leon/Workspace/harness/bin/mirror-decisions
- **Invocation:** `bin/mirror-decisions [WORKING_COPY]`. A maintainer runs it locally.
- **Behavior:**
  - **Preflight:**
    - It needs git, jq and twg, and the root must be a git toplevel.
    - The mirror dir comes from `jq -r .harness_mirror plugins/jira/data/decisions.json` (= `docs/decisions`).
    - A missing piece exits 2.
  - **Pull:**
    - It runs `printf '{"cwd":"ROOT"}' | CLAUDE_PROJECT_DIR=ROOT bash plugins/jira/hooks/pull-decisions.sh --all`. In other words, it reuses a SessionStart hook in "all records" mode. The hook swaps the folder atomically.
    - A pull failure exits 1 with "the pull failed. The mirror in X is untouched".
  - It reads the `pulled_at:` and `records:` lines from `MIRROR/.pulled`.
  - **Change detection:** `git status --porcelain --untracked-files=all -- MIRROR`, ignoring a lone ` M .../.pulled` line.
    - Unchanged: it runs `git checkout -- MIRROR/.pulled` to revert the timestamp, prints "✓ ... N records, unchanged since T", and exits 0.
    - Changed: it runs `git add -A MIRROR` and `git commit -q -m "Mirror the decision records pulled at $when" -- MIRROR`, then prints "✓ ... committed N records pulled at T". A commit failure exits 1.
  - Test shims for twg answer `confluence search query` and `confluence content get ID --output-file`. Superseded records keep their status, and a pull failure names "Confluence is unreachable".
- **Edge cases covered:**
  - "the run reports the count and the pull time"
  - "the unchanged run says so and names the last pull"
  - "the failure names the reason"; "the failure names the mirror"
  - "a machine without twg fails loud"
  - "a directory that is not a git working copy fails loud"
  - "a working copy that does not exist is named"
- **Company coupling:**
  - Confluence via the `twg` CLI.
  - `plugins/jira/data/decisions.json`: site bumg.atlassian.net, space H3, label decision-record, entry page id, four area page ids (Product/Frontend/Backend/Gitops), mirror `.claude/rules/refine/decisions`, harness_mirror `docs/decisions`.
  - The jira plugin's hook does the pull.
- **Generic form:**
  - Config: `harness.yaml: docs: {adapter: <cmd>, decisions: {query: {label: decision-record, space: ...}, areas: {...}, mirror: .claude/rules/<ns>/decisions, committed_mirror: docs/decisions}}`.
  - Adapter ops `docs.list {query}` → `[{id, title, status, updated}]` and `docs.export {id, format: md}` → `{markdown}`.
  - Command `harness docs mirror --commit`. Keep the atomic swap, the timestamp-only-change revert, and the commit message template `commit_message: "Mirror the decision records pulled at {when}"`.

### plugin-versions (stale installs)

- **Source:** /Users/leon/Workspace/harness/bin/plugin-versions
- **Invocation:** `bin/plugin-versions [--registry FILE]`. The default registry is `~/.claude/plugins/installed_plugins.json`.
- **Behavior:**
  - **Newest versions:** the newest per plugin is read from `plugins/*/.claude-plugin/plugin.json`, numeric versions only. A broken manifest exits 2.
  - **Registry shape:** it must hold `.plugins` as a Hash of arrays. Anything else prints "not an install registry" and exits 2.
  - **Filtering:**
    - Only refs `<name>@refine-harness` with a known plugin name are considered.
    - Entries with a non-numeric or missing version are skipped.
  - **Output:**
    - Each stale entry prints `name ver < newest projectPath|(user)`.
    - Stale entries end with stderr "N stale install(s). Run `claude plugin update <plugin>`" and exit 1.
    - Otherwise it prints "every harness plugin install is current" and exits 0.
  - An unreadable registry or missing ruby exits 2.
  - Why it matters: a stale `refine-core` runs a `finish-pr` with no Claude review phase.
- **Edge cases covered:**
  - "a stale install is named with its versions and path, and exits 1"
  - "a current install and a foreign marketplace are not listed"
  - "current installs exit 0"
  - "a missing registry exits 2"
  - "a non-numeric or missing version is skipped, not reported stale, with no traceback"
  - "a registry of another shape exits 2 with no traceback"
- **Company coupling:** the marketplace name `refine-harness` is hard-coded.
- **Generic form:** `harness.yaml: marketplace: {name: <marketplace>, repo: owner/name}`. Command `harness plugins stale [--registry]`. It depends on the Claude Code registry format, not on a company tool.

---

## D. bin/scaffold (seed a working copy), one entry per behavior

Common frame:

- **Source:** /Users/leon/Workspace/harness/bin/scaffold (sources bin/lib/working-copy.sh)
- **Invocation:** `bin/scaffold [--manifest F] [--templates DIR] [--stack NAME] WORKING_COPY`
- **Hard-coded values:** marketplace `refine-harness`, repo `refine-studio/harness`, stacks backend/frontend/ops, ignore entry `.claude/rules/refine/`.
- **Exit 2:**
  - an unknown `--stack`, or no working copy (prints the usage)
  - a missing ruby, manifest or templates dir
  - a dir it cannot enter
  - a missing CONTEXT template or gate template
  - a settings write failure, including a non-object settings JSON

### scaffold: identity and stack resolution

- **Behavior:**
  - It takes the name from `repository_name` and runs `manifest.rb repo`. An error text containing "is not in `repos`" means unlisted. Any other error exits 1.
  - **Listed repo:**
    - deprecated → exit 1 "Nobody starts work on it"
    - an empty stack (a tool) → exit 1 "is a tool and takes no stack plugin, so there is nothing to scaffold."
    - a `--stack` that contradicts the manifest → exit 1
    - group, kind, jira, confluence, gates and claude_review come from the manifest
  - **Unlisted repo:**
    - It prints "X is not in the manifest."
    - Without `--stack` it runs detection and prompts "Use it? [Y/n]". Empty, y, Y or yes accepts. EOF → exit 1 "no answer". Anything else → exit 1 "stack X refused", naming `--stack`.
    - With no detection, it prompts "Which one? (backend/frontend/ops)". An invalid answer or EOF → exit 1 "no stack chosen". Nothing is written before this point.
    - Then group=none, kind=`detected_kind`, empty jira, confluence and gates, claude_review=false.
- **Edge cases covered:**
  - "an unlisted repository with no stack marker and no answer is refused"
  - "a tool, which takes no stack, is refused"
  - "an unknown --stack exits 2"
  - "a --stack that contradicts the manifest is refused"
  - "end of input does not confirm a detected stack"
  - "a refused stack names --stack and exits 1"
  - "the detected stack is printed and Enter confirms it"; "and the run asks for a manifest entry"
  - "a gemspec with an engine.rb is a backend engine"
  - "with no marker, the typed stack is taken"
  - "a deprecated repository is refused"
  - "no working copy prints the usage and exits 2"
  - "a missing templates directory exits 2"
  - "a machine without ruby fails loud"
- **Company coupling:** the stack names and the manifest.
- **Generic form:** `harness scaffold [--stack] DIR` reads `harness repo resolve`, falling back to `stacks.*.detect`. Prompts take `--yes`/`--stack` for non-interactive use.

### scaffold: instruction files (CLAUDE.md, CONTEXT.md, AGENTS.md)

- **Behavior:** runs only when `CLAUDE.md` is absent.
  - It picks `TEMPLATES/CLAUDE.<kind>.md` from the stack plugin's `templates/`. Backend has app, engine and gem; frontend has app; ops has infra. A missing template exits 1.
  - It fills `{{NAME}} {{GROUP}} {{KIND}} {{JIRA}} {{CONFLUENCE}} {{GATES}}`. An empty value becomes "none".
  - `{{GATES}}` becomes lines of ``- `cmd` ``. With no gates it reads "- No gates are defined for kind K in the manifest." for a listed repo, or "- No gates: NAME is not in the manifest yet." for an unlisted one.
  - It writes `CONTEXT.md` from `plugins/core/templates/CONTEXT.md` if absent, and symlinks `AGENTS.md → CLAUDE.md` if absent.
  - An existing CLAUDE.md is kept, and then no CONTEXT.md or AGENTS.md is written either.
- **Edge cases covered:**
  - "an app is scaffolded and the run ends with the next step"
  - "a frontend repository is scaffolded from the frontend plugin"
  - "a repository with a CLAUDE.md keeps it and exits 0"
  - "a second run on a scaffolded repository is a no-op"
- **Company coupling:** the token names JIRA and CONFLUENCE, and the template paths per stack plugin.
- **Generic form:**
  - Config: `harness.yaml: scaffold: {templates: {"<stack>/<kind>": path}, context_template: path, symlinks: {AGENTS.md: CLAUDE.md}, skip_if_exists: CLAUDE.md}`.
  - Template variables come from the resolved repo JSON (`{{repo.name}}`, `{{tracker.projects}}`, `{{docs.space}}`, `{{gates}}`), each with an `empty: "none"` default.

### scaffold: .gitignore entry

- **Behavior:** creates `.gitignore` if absent, adds a newline if the last byte is not one, and appends `.claude/rules/refine/` once (idempotent).
- **Edge cases covered:** "a second run on a scaffolded repository is a no-op".
- **Company coupling:** the `refine` namespace in the path.
- **Generic form:** `scaffold.gitignore: [".claude/rules/<namespace>/"]`, with `namespace` taken from `harness.yaml: namespace:`.

### scaffold: review-gate workflow copy

- **Behavior:**
  - Runs only for a `claude_review` repo.
  - It copies `plugins/core/templates/claude-review-gate.yaml` to `.github/workflows/claude-review-gate.yaml` if absent.
  - An existing file is kept. If it differs, it prints a diff hint and points at check-gate-drift.
- **Company coupling:** GitHub Actions path, plus the manifest flag.
- **Generic form:** `synced_files` (see check-gate-drift), copy-if-absent at scaffold time.

### scaffold: plugin enablement in .claude/settings.json

- **Behavior:** merges via Ruby, keeping every other key.
  - It sets `extraKnownMarketplaces["refine-harness"] = {source: {source: "github", repo: "refine-studio/harness"}}`.
  - It sets `enabledPlugins`: `refine-jira@refine-harness`, `refine-core@refine-harness` and `refine-<stack>@refine-harness` → true. The other two stack plugins → false.
  - Invalid or non-object JSON exits 2.
- **Company coupling:** the marketplace name, the GitHub repo, and the plugin names.
- **Generic form:** `harness.yaml: marketplace: {name, source: {source: github, repo}}, plugins: {always: [core, tracker-plugin], per_stack: {backend: backend-plugin, ...}}`. Unselected stack plugins are written false explicitly.

### scaffold: git branch.autoSetupMerge

- **Behavior:**
  - Runs only when the git toplevel equals the dir and git ≥ 2.37.
  - It runs `git config branch.autoSetupMerge simple`.
  - An older git prints a stderr hint and changes nothing.
- **Company coupling:** none.
- **Generic form:** `scaffold.git_config: {branch.autoSetupMerge: simple}`, with `min_git: "2.37"`.

### scaffold: placeholder guard and final messages

- **Behavior:**
  - If files were written, it greps CLAUDE.md and CONTEXT.md for leftover `{{TOKEN}}` and prints "❌ scaffold: CLAUDE.md:3: unfilled placeholder {{X}}". The file is kept, and the run exits 1.
  - Final lines:
    - an unlisted repo gets "add X to manifest.yaml"
    - success prints "✅ ... is scaffolded. Answer the questions in CLAUDE.md, then commit." (or the variant "Commit .gitignore and .claude/settings.json." when CLAUDE.md pre-existed)
    - the last line is always "scaffold: optional: /grill offers to record a term in CONTEXT.md when a conversation settles one."
- **Edge cases covered:**
  - "a token the manifest cannot fill is named with file and line, and the run fails"
  - "the run ends with the optional hint to record terms through /grill"
- **Company coupling:** none.
- **Generic form:** a generic post-render check for unresolved template variables. The closing hints come from `scaffold.next_steps: [...]`.

---

## E. bin/setup (setup wizard), one entry per step

Common frame:

- **Source:** /Users/leon/Workspace/harness/bin/setup
- **Invocation:** `bin/setup [--umbrella DIR] [--clone TARGET...] [--yes|-y] [--manifest F] [--remote BASE] [-h]`
- **Argument handling:**
  - `--clone` consumes arguments until the next `-` option.
  - An unknown argument exits 2 with the usage. A missing ruby or manifest exits 2. An invalid manifest exits 1.
- **Questions:** `ask` prints `prompt [default]: `. `--yes` echoes the default. EOF or an empty answer takes the default.
- **Styling:**
  - Colour appears only on a TTY without `NO_COLOR`. Paths under home print as `~`.
  - ✅ marks ok, ❌ marks a gap (required), ➖ marks skip or note.
- **Exit:** 0, or 1 if a gap was hit. A rerun is byte-identical.

### setup step 1: tool checks

- **Behavior:** `check NAME NEED PROBE INSTALL READY`. A missing tool shows "install: ...", and a failed probe shows "run: ...". Probes run with stdin closed and mutate nothing.
  - Required tools (a miss is a gap):
    - `gh`: probe `gh auth status`, hint `gh auth login`
    - `twg`: probe `twg whoami`, hint `twg login`
    - `jq`: probe `jq --version`
  - Optional tools (a note only):
    - `slopo` ("the duplication skills only"): probe `slopo --version`, install hint names uv and the site
    - `rfx` ("cluster work only"): probe `test -f ~/.rfx/config.yaml`, hint `rfx init`
    - `kubectl` ("cluster work only"): probe `kubectl auth whoami`, hint `rfx kc`
- **Edge cases covered:**
  - "the run completes with no gaps"; "$tool reads as ready" (per tool)
  - "a missing tool names its install hint and the run continues"
  - "a tool that fails its probe names its login hint"
  - "a missing slopo says why it is optional"; "and names the uv command and the site"
  - "rfx without a configuration names rfx init"
  - "kubectl without a cluster names the context command"
  - "an optional tool names why it is optional"
  - "the summary lists every gap"; "only the required tools reach the summary"
- **Company coupling:** twg (Atlassian CLI), rfx (company cluster CLI), ayedo-like cluster tooling via kubectl, and slopo.
- **Generic form:** `harness.yaml: setup: tools: [{name, required: bool, probe: "cmd", install: "hint", login: "hint", why: "..."}]`. The adapters declare their own required tools, so a tracker adapter brings its CLI.

### setup step 2: twg skills install

- **Behavior:**
  - The step is skipped unless twg is ready.
  - `twg_version` is the first number in `twg --version`. The recorded version lives in `~/.config/refine-harness/twg-skills-version`.
  - **If `~/.claude/skills/twg` exists:**
    - With a matching or unknown current version, it prints "already in".
    - With a recorded version that differs, or none recorded, it prints "twg is on X, and the skills came with Y|an unknown version." and reinstalls without asking.
  - **If absent:** it asks "Install the twg skills for Claude Code? (y/n) [y]".
  - **Install:** runs `(cd $HOME && twg skills install -y --agent claude) </dev/null`, then records the version. A failure is a gap and sets failed=1.
- **Edge cases covered:**
  - "an absent skill set asks first, and the default is yes"
  - "an installed skill set is reported and left alone"
  - "a run after a twg update names both versions"; "and reinstalls the skills"
  - "a set installed by hand names an unknown version"
  - "--yes answers the skills question with its default"
- **Company coupling:** entirely twg-specific.
- **Generic form:** `setup.vendor_skills: [{name, installed_path: ~/.claude/skills/<x>, version_cmd, install_cmd, state_file}]`. It is a generic "install versioned third-party skills, reinstall on version change" step.

### setup step 3: umbrella folder

- **Behavior:**
  - The default is `dirname(harness root)`. A leading `~` is expanded.
  - An existing dir is resolved and marked ok. A missing one gets the note "bin/clone creates it".
  - A harness clone outside the umbrella gets a note.
- **Edge cases covered:** "the umbrella question defaults to the folder around the harness clone"; "a path in the home folder reads with ~".
- **Company coupling:** none.
- **Generic form:** `workspace.umbrella` (see clone).

### setup step 4: user-level plugin enablement

- **Behavior:**
  - `write_settings` runs on `${CLAUDE_CONFIG_DIR:-~/.claude}/settings.json`.
  - It sets the marketplace source to github `refine-studio/harness` and enables `refine-jira` and `refine-core`.
  - It deletes any user-level stack plugin entries (backend, ops, frontend), because those belong per repo.
  - It writes only on change and prints "enabled" or "already enabled". A failure exits 2.
- **Edge cases covered:** "a second run with the same options exits 0"; "and reports the plugins as already enabled".
- **Company coupling:** the marketplace and plugin names.
- **Generic form:** `plugins.always` enabled in the user scope. `plugins.per_stack` is removed from the user scope.

### setup step 5: clone repos

- **Behavior:**
  - It asks "Clone which repositories or repo groups? (... or none) [none]".
  - It runs `bash bin/clone --manifest M --umbrella U [--remote R] TARGETS </dev/null`, with output indented.
  - A failure is a gap and sets failed=1.
- **Edge cases covered:**
  - "the clone question defaults to none"; "and none clones nothing"
  - "a repo group named as the answer is cloned"
  - "a target bin/clone refuses is a gap and fails the run"
  - "--yes, --umbrella and --clone finish with no gaps"
- **Generic form:** `harness clone`.

### setup step 6: summary

- **Behavior:**
  - It prints "⚠️ N gap(s) to close before you start" plus the list, or "✅ Ready. No gaps."
  - Next steps: open Claude Code in the umbrella, "Clone more: <path>/clone NAME", and "Scaffold ... <path>/scaffold PATH".
  - It exits with `failed`.
- **Edge cases covered:**
  - "the next step names the umbrella folder, bin/clone, and bin/scaffold"; "and names bin/clone and bin/scaffold with their paths"
  - "a second run exits 0"
  - "--yes says every question takes its default"
  - "--help prints every option and exits 0"
  - "end of input takes every default and finishes"
  - "an unknown argument prints the usage"
  - "a missing manifest exits 2"
  - "a machine without ruby fails loud"
- **Generic form:** `harness setup [--yes]`.

---

## F. bin/test (parallel test runner)

### test

- **Source:** /Users/leon/Workspace/harness/bin/test
- **Invocation:** `bin/test [SCOPE...]`. A scope is a path prefix, and a trailing `/` is tolerated.
- **Behavior:**
  - **Collect:** it collects `tests/*.test.sh`, `plugins/*/hooks/tests/*.test.sh` and `plugins/*/tests/*.test.sh`, then filters them by scope prefix. No suites → exit 1 "no suites found[ in scopes]".
  - **Run:** it runs `xargs -n1 -P <ncpu>`.
    - Each suite writes `<path with / → _>.out` and `.code` to a temp dir.
    - It prints `✓ path` or `✗ path` the moment a suite ends, as live progress.
  - **Report:**
    - It replays `== suite` plus each log in suite order. A missing `.code` file (from a killed runner) counts as failed.
    - Summary: "✓ test: N suite(s) passed", or "✗ test: F of N suite(s) failed:" plus an indented list and exit 1.
  - CI runs one job per scope.
- **Edge cases covered:**
  - "two suites that wait for each other both pass, because they run at the same time"
  - "the output of each suite stays together under its name"
  - "a plugin hook suite is found and its output stays together"
  - "a failed suite makes the command exit 1"
  - "the summary names the failed suite at the end"
  - "each suite gets a progress line when it ends"; "a failed suite gets a failing progress line"
  - "the progress line of a suite prints while another suite still runs"
  - "a suite whose runner is killed counts as failed"
  - "the scopes select the hook and script suites of their plugins"
  - "the tests scope runs the suites under tests/ alone"
  - "a scope without suites exits 1 and names the scope"
  - "a tree without suites exits 1"
- **Company coupling:** none.
- **Generic form:** `harness.yaml: test: {globs: ["tests/*.test.sh", "plugins/*/hooks/tests/*.test.sh", "plugins/*/tests/*.test.sh"], parallel: ncpu}`.

### tests/lib.sh (test harness library, shared by every bin/ and hook suite)

- **Source:** /Users/leon/Workspace/harness/tests/lib.sh
- **Behavior:**
  - `path_without CMD...` builds a synthetic PATH dir of exec wrappers, never symlinks, so a redirect can't truncate a real binary. Ruby is resolved through version-manager shims. This is how "machine without X" is simulated.
  - `shim DIR NAME BODY` writes a fake command that logs its args to `DIR/NAME.args`.
  - `run_script` sets `$out` and `$code`. The assertions are `expect` (ERE), `expect_text`, `expect_exact`, `check` and `expect_excluded`.
  - The others:
    - `write_manifest`: org example-org plus the six required groups
    - `working_copy`: origin is a bare `NAME.git`
    - `bare_remotes`: fake GitHub
    - `snapshot`: idempotency proof
    - `make_tmpdir` / `register_cleanup`: one EXIT trap
    - `summary`: prints a diff hint when run from a copy outside git
- **Company coupling:** none, apart from the six group names baked into `write_manifest`.
- **Generic form:** keep it as the test kit. Any adapter is testable by shimming the adapter command, since adapters are JSON-in/JSON-out commands.

---

## G. manifest.yaml (actual data, for the data model)

- **Source:** /Users/leon/Workspace/harness/manifest.yaml
- **organisation:** refine-studio
- **Groups:**

  | Group        | jira      | confluence | slack                                   |
  | ------------ | --------- | ---------- | --------------------------------------- |
  | Happy        | HAP, HAPI | H3         | channel C0C1Y22G3T8, both canvases null |
  | Legacy       | LEG       | B          | none                                    |
  | Gems         | (empty)   | null       | none                                    |
  | Datapool     | WH        | Warehouse  | none                                    |
  | Gitops       | OP        | Operations | none                                    |
  | RefineStudio | RS        | RS         | none                                    |

- **Kind defaults:**
  - gates:
    - gem and engine: rspec plus standardrb
    - app: also `pks check`
    - infra: a kustomize build loop
  - stacks: gem, engine and app → backend; infra → ops.
  - deploy_branches.app: `stage/*`, `release/*`, `hotfix/*`, `ship-main/*`, `ship-develop/*`.
- **Notable entries:**
  - happy_engine overrides gates (parallel_rspec).
  - happy-next-v2: stack frontend, pnpm gates, `claude_review: true`, `sentry`.
  - customers and container-images are kind tool.
  - harness is a tool with gates `bin/check` and `bin/test`.
  - atlas and tick are frontend, with gates and deploy_branches overrides.
  - Several entries are `deprecated: true`. About 37 names are `excluded`.
- **Company coupling:** all of it is company data.
- **Generic form:** this becomes the `repos`/`groups`/`defaults` sections of `harness.yaml`:

  ```yaml
  forge: { adapter: ./adapters/github, owner: <org> }
  tracker: { adapter: ... }
  docs: { adapter: ... }
  notify: { adapter: ... }
  groups: { <G>: { tracker: { projects: [] }, docs: { space }, notify: { channel } } }
  defaults:
    gates: { <kind>: [] }
    stacks: { <kind>: <stack> }
    deploy_branches: { <kind>: [] }
  repos: [{ name, group, kind, stack?, deprecated?, gates?, deploy_branches?, features?: [review_gate], meta?: {} }]
  excluded: []
  ```
