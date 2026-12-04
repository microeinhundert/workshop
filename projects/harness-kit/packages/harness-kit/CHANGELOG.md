# @microeinhundert/harness-kit

## 1.1.2

### Patch Changes

- 7148f5c: The recipes' "Try it" sections in the docs now follow one pattern: what to ask the agent for, the command it leads to, what the agent reads and what passes. They introduce the example project's files, branches and issues as examples (`src/cart.ts`, `feat/shop-142-cart`, `SHOP-142`), and the recipes overview says the messages name your own. Every page uses one stand-in path, `/work/repository`, and the Jira adapter page says to use your own issue key in place of `SHOP-142`.

## 1.1.1

### Patch Changes

- b7cd5a2: `@microeinhundert/harness-kit/effect/platform-node` now exports only `@effect/platform-node`'s local-process modules (`NodeServices`, `NodeRuntime`, `NodeFileSystem`, `NodePath`, `NodeChildProcessSpawner`, `NodeStdio`, `NodeTerminal`, `NodeSink`, `NodeStream` and `NodeCrypto`), so the package no longer bundles `undici`, `ws` and the Redis client, about 1.5 MB no hook or configuration used.
- e41edb3: A plugin's hook that blocks a tool call because the kit is not built now lets through the install aimed at the plugin's folder, `npm ci --prefix <plugin folder>`, and names that command, instead of a bare `npm ci` in the project the session works in, which cannot install the plugin; run `settings sync --plugin` again to rewrite its `hooks/hooks.json`. The `worktree-health` Policy also warns at a session start when a checkout's `node_modules` is half installed, a package of `package-lock.json` without its `package.json`, as a killed install leaves it, and says to run the install again.

## 1.1.0

### Minor Changes

- b1ff89d: Breaking for `command-policy` list files: a path that starts with `./` or `../` now resolves against the folder of the configuration file that declares it (a central configuration's own folder, not the local one's) instead of the Policy's root; write the path without `./` to keep the old meaning. The same rule applies to the new `{ file }` form of `allowed-paths`' `allowOnly` (a file of globs) and to `toolchain`'s `expectFromFile`, which also takes a `pattern` whose first group is the version. `override.allowFile` expands `$CLAUDE_CONFIG_DIR` (`~/.claude` without the variable) and still refuses a file inside the project.
- b1ff89d: Every Policy entry takes `hint` and `ruleDoc`: `hint` replaces the fix of every refusal and question the entry gives (the reason stays the kit's own), with `{command}`, `{path}` and `{branch}` filled from the call, and `ruleDoc` names a document after it. A Policy's own option (`hint`, `message`, `createHint`, `transitionHint`) still wins for its case, and `config check` rejects a placeholder no Policy fills. `tracker-fields` also takes `hints`, a fix text per missing field, and fills `{key}` in the entry's `hint`.
- b1ff89d: The `pull-request` Policy's `currency` section gains `finishAuthors` (logins whose finish comment counts, with the token `author` for the pull request's author; default `["author"]`) and `finishPattern` (a regular expression with a named group `sha` that replaces the marker's line rule; `config check` refuses one without the group), so a finish step that runs as a bot account can mark a pull request ready.
- b1ff89d: `format-on-edit` gains `shellWrites: true`, which also formats the files a `Bash` call writes (a generator, a script, a heredoc) that a formatter takes, skipping git-ignored files and any merge, rebase or cherry-pick in progress; `shellWritesLimit` (50) caps the files, and past it a note names the count and none is formatted.
- b1ff89d: The `github` forge adapter's `repository` is optional: without it each forge call asks `gh` for the repository of the working copy it runs in (once per working copy), so one configuration serves many repositories, and a command's `--repo`, `-R` or `GH_REPO` is judged against the repository it names. `pull-request`'s `body` reads the pull request back from the repository the create command printed.

  `whoami` reads the signed-in account without a repository, so `config check` passes for a configuration checked outside a working copy, such as a plugin's.

- b1ff89d: A new configuration key, `hookRuntime`, names the Node program every hook entry that `harness-kit settings sync` writes runs (an absolute path or one that starts with a variable such as `$HOME` or `${CLAUDE_PLUGIN_ROOT}`), so a plugin can ship one Node 26 for the kit alone. The entry tests that the runtime exists and refuses the call, naming the runtime and the install command, when it does not.
- b1ff89d: Add the `plugin-freshness` Policy: at a session start it names each installed Claude Code plugin that is older than the newest version folder beside it in the plugin cache (orphan-marked folders ignored) or than the marketplace checkout, with both versions and the `claude plugin update` command. It reads only local files, never blocks, and adds nothing when the cache cannot be read.
- b1ff89d: A Policy entry takes `projectKind` (a kind name or a list), which limits it to repositories the project catalog resolves to a project of that kind; the Policy then works at the repository root, and a repository the catalog does not resolve does not run it. Combined with `stack` or `whenFile`, both must hold. `harness-kit explain` says why an entry ran or was skipped by its kind.
- b1ff89d: `rules` now removes only the files it wrote before (tracked in a manifest in its target), so two plugins writing into one rules folder no longer delete each other's files. The new options `announceChanged` and `announceBudget` add the text of each new or changed rule to the session's context, listing file names past the budget.
- b1ff89d: Add the `stage-scope` Policy: it refuses `git add -A`, `.`, a folder or `git commit -a` when it would stage files the session never wrote, lists them and asks for `git add <files>`; repeating the command confirms it. The kit now records each file a session writes, beside its Touches.
- b1ff89d: Add the option `when: 'touched' | 'changed' | 'always'` to `references` and `stop-command`, so they can run in a session that holds no Touch: `changed` when `git status` shows a changed file (for `stop-command`, one its `whenChanged` covers), `always` at every stop. The default `touched` is the behaviour so far.
- b1ff89d: A `toolchain` pin can use `match: 'atLeast'`, which refuses an older version or another major and only notes a newer minor or patch of the same major, comparing versions as semver. Its `versionCommand` can also be a list of commands, tried in order until one exits 0 with a version the pin can read; a command that exits with a failure no longer counts as printing a version.
- b1ff89d: A `*` anywhere in a tool name now matches any run of characters (`mcp__*__createJiraIssue`, `*__editIssue`), in the `tracker-fields` write tools and `issueKeyFields`, in a Policy's `tools`, and in the matcher `settings sync` writes, so the server's name no longer has to be known.

### Patch Changes

- b1ff89d: The `pull-request` Policy's `exists` check no longer asks for a pull request for a branch whose only commits were inherited from a parent branch that was rebased, amended or moved on: it uses `git merge-base --fork-point` where the reflog has the parent's old tip, and falls back to the commits beyond the bases and dependency branches where it has none (a fresh clone, a CI checkout).
- b1ff89d: `forge-guard` and `readonly-agents` classify `gh api` approvals through `pulls/<n>/reviews/<id>/events` as approvals, and read a pull request number or review id given by a shell variable (`pulls/$PR/reviews`, `pulls/$PR/merge`) as the review and merge endpoints; an event the kit cannot read counts as an approval.
- b1ff89d: An extending configuration that repeats a central entry's `./` or `../` path word for word is now refused as a loosening, since the path would read the extending configuration's own file. An entry limited by `projectKind` now follows its fail mode when the project catalog cannot be read, instead of letting the call through.
- b1ff89d: The `self-protection` refusal no longer names the option that switches the guard off; it tells the agent that a person edits the configuration and runs `settings sync`. The switch stays documented for whoever configures the kit.

## 1.0.0

The first release on npm: Policies for coding agents, written as one TypeScript configuration and run as Claude Code hooks.

- Built-in Policies for git and the forge, commands, paths, protection, formatting, session start, stop checks and the hand-off checks, with the `GIT_CONVENTIONS` preset.
- The `harness-kit` command line: `config check`, `settings sync` and `settings check`, `explain`, and `tracker` for the GitHub and Jira trackers.
- The `testing` export, to test a configuration with hook payloads, and the protocol for Policies and adapters of your own.
