## Ops plugin (`plugins/ops`, refine-ops 0.13.0)

Ops ships four hook features and five scripts. The hooks are a rule writer at SessionStart, a CLI version gate (SessionStart records, UserPromptSubmit blocks), a cluster-CLI command policy for kubectl and rfx, a forge "verdict" guard (merge and approve), and a path allow-list for file edits.
The scripts are a gitops env linter (ayedo-check), a template-to-env generator (ayedo-setup), a data-driven tracker-epic reconciler (customer-epic, with an `app-id` mode), a shared customer-value derivation lib, and a kustomize reverse-reference finder (where-used).
Every hook sources the byte-identical `hooks/lib.sh`. That gives them the command anchors, `strip_heredocs`, `lift_command` with its no-jq degraded mode, `working_copy`, the manifest stack and group lookup, and the skew records. Each hook is scoped to working copies whose manifest stack is `ops`, except guard-kubectl, which runs everywhere.
Wiring (`hooks/hooks.json`):

- SessionStart runs `write-rules.sh`, then `check-environment.sh`.
- PreToolUse(Bash) runs `guard-kubectl.sh`, then `guard-merge.sh`.
- PreToolUse(Edit|Write|MultiEdit|NotebookEdit) runs `guard-manifest-edits.sh`.
- UserPromptSubmit runs `block-env-skew.sh`.

### write-rules (SessionStart rule writer)

- **Source:** `plugins/ops/hooks/write-rules.sh`, `plugins/ops/rules/*.md` (dockerfile.md, gitops.md), `plugins/ops/rules/groups/<group>/*.md` (generated), `hooks/lib.sh` (`working_copy`, `working_copy_stack`, `working_copy_group`, `exclude_generated`, `is_home_or_config_dir`). Test: `plugins/ops/hooks/tests/write-rules.test.sh`.
- **Event / Invocation:** SessionStart. It reads the payload JSON on stdin, and `$1` is an optional fallback target.
- **Behavior:**
  1. Find the target. Try `CLAUDE_PROJECT_DIR`, then the payload `cwd`, then `$1`, then the git toplevel, then pwd.
  2. A target that is not a directory gets a one-line report, and the hook stops.
  3. A target that is `$HOME`, or sits inside the Claude config dir (also nested, also reached through a symlink), is skipped with a message.
  4. Delete the old flat copies `.claude/rules/refine/<own rule names>`. Flat copies of other plugins stay.
  5. Resolve the stack. If it is known and not `ops`:
     - `rm -rf .claude/rules/refine/ops`;
     - print one line: "<dir> is a <stack> working copy, so the refine-ops rules were not written";
     - exit.
  6. Otherwise:
     - `rm -rf` and recreate `.claude/rules/refine/ops/`;
     - copy `rules/*.md`;
     - overlay `rules/groups/<group>/*.md`, which replaces same-named files and adds new ones.
  7. If git does not already ignore `.claude/rules/refine/ops/probe.md`, append `.claude/rules/refine/` to `.git/info/exclude`.
- **Decision / Outputs:** Always exits 0. A successful write prints nothing. Stdout lines are agent context.
- **Inputs:** Payload `cwd`, `CLAUDE_PROJECT_DIR`, `CLAUDE_CONFIG_DIR`, and the manifest via `manifest_path`: `REFINE_MANIFEST`, then the clone two levels up, then `~/.claude/refine/manifest.yaml`, which is refreshed daily through `gh api`. Stack detection falls back to file markers.
- **Edge cases covered:**
  - silent byte-identical write;
  - a refill removes dropped rules and hand-edited rules;
  - flat copies of other plugins stay;
  - another stack gets a one-line output, and its own old `ops/` files are deleted while other plugins' folders stay;
  - the manifest outranks file markers, in both directions;
  - a group variant replaces and adds;
  - another group, or an unlisted repo, gets no variant;
  - the exclude-file entry is written;
  - a `.claude/` ignore that exists already counts as ignored, so nothing is written;
  - an empty payload falls back to the current repo;
  - a plain non-git dir still gets rules;
  - a nonexistent target is reported;
  - home, the config dir, a nested config dir and a symlinked config dir are skipped;
  - a folder under home still gets rules;
  - an installed plugin copy (no manifest) decides by files.
- **Company coupling:** The `refine` folder name, the manifest format (repo groups, stacks), and stack names.
- **Generic form:** One core `rules.sync` hook driven by `harness.yaml`:

  ```yaml
  rules:
    - source: <dir>
      dest: .claude/rules/<ns>/<pack>
      when: { stack: [ops] }
      overlays: { group: <dir>/groups/, { group } }
      ignore: git-exclude
  ```

  A repo-classifier adapter (`repo.classify`: stdin `{path}`, stdout `{stack, group}`) replaces the manifest. The behaviours to keep:
  - wipe and rewrite the owned folder only;
  - delete the folder when the stack does not match;
  - skip home and config dirs;
  - stay quiet when the write is identical.

### check-environment (CLI version notice; rfx)

- **Source:** `plugins/ops/hooks/check-environment.sh` calls `cli_version_notice rfx <plugin>/references/plumbing.md <input> ops-rfx` (lib.sh). Test: `plugins/ops/hooks/tests/check-environment.test.sh`.
- **Event / Invocation:** SessionStart, after write-rules.
- **Behavior:**
  1. Clear any skew record for this session and key first, so a session where the version is now fixed is unblocked.
  2. If `rfx` is not on PATH, stay silent.
  3. Run `rfx --version`. If the output holds no X.Y.Z, print one "check is skipped" line.
  4. Parse the verified version with sed from the sentence "verified against rfx X.Y.Z." in `references/plumbing.md` (currently 1.41.0).
  5. If the versions differ, print a notice and record the skew file `$TMPDIR/refine-env-skew/<session_id>.ops-rfx`. The directory is mode 700. The file is written via mktemp and mv, and read only if it is a regular, non-symlink file owned by the user.
  6. With `REFINE_ALLOW_ENV_SKEW=1`, print the notice with "prompts go on" and record nothing.
- **Decision / Outputs:** Exit 0 always. Stdout goes to agent context. Side effect: the skew record file.
- **Inputs:** PATH `rfx`, `rfx --version`, plumbing.md, payload `session_id`, `TMPDIR`, `REFINE_ALLOW_ENV_SKEW`.
- **Edge cases covered:**
  - a matching version is silent;
  - a different version prints the notice;
  - the allow env var prints the notice and does not block;
  - output with no version number is skipped;
  - an absent tool is silent;
  - the gate refuses, then passes after a matching re-run (the clear on rerun).
- **Company coupling:** `rfx` as the tool. The verified version lives in a prose sentence of a reference doc.
- **Generic form:** Core `toolchain.pin`:

  ```yaml
  toolchain:
    - tool: rfx
      version_cmd: 'rfx --version'
      version_regex: '\d+\.\d+\.\d+'
      expect: '1.41.0' # or expect_from: {file, regex}
      on_mismatch: block-prompts # | warn
      override_env: HARNESS_ALLOW_SKEW
  ```

  One SessionStart hook iterates the list. The same primitive serves twg (jira plugin) and backend rfx.

### block-env-skew (UserPromptSubmit gate)

- **Source:** `plugins/ops/hooks/block-env-skew.sh` calls `env_skew_gate <input> ops-rfx` (lib.sh). Test: shared with check-environment.
- **Event / Invocation:** UserPromptSubmit.
- **Behavior:** If the session's skew record `ops-rfx` exists and is valid (regular, not a symlink, owned by the user), print the recorded message plus the hint to fix the version or set `REFINE_ALLOW_ENV_SKEW=1`, and exit 2. Otherwise exit 0.
- **Decision / Outputs:** Exit 2 blocks the prompt and shows the message to the user. Exit 0 lets it through.
- **Inputs:** Payload `session_id`, `TMPDIR`.
- **Edge cases covered:** The gate refuses after a mismatch, and passes after a later SessionStart with a matching version.
- **Company coupling:** None beyond the key and env var names.
- **Generic form:** Part of `toolchain.pin`: `on_mismatch: block-prompts` installs this gate. Keep:
  - the per-session record;
  - the secure state-file rules;
  - clear-on-rerun.

### guard-kubectl: kubectl mode (cluster CLI command policy)

- **Source:** `plugins/ops/hooks/guard-kubectl.sh`. Data (one entry per line, `#` comments, a second word names a subcommand, exact lookup of `verb sub` first, then `verb`):
  - `plugins/ops/hooks/data/kubectl-allow.txt`, `kubectl-deny.txt`, `kubectl-local.txt`;
  - `production-contexts.txt` (ERE, unanchored; currently `prod`, `live`).

  Test: `plugins/ops/hooks/tests/guard-kubectl.test.sh`, which uses a kubectl shim that reads the context from a file and logs each call.

- **Event / Invocation:** PreToolUse, matcher Bash. It runs in every working copy, with no stack scoping.
- **Behavior:**
  1. Lift `tool_input.command` with jq.
  2. Strip heredoc bodies. Lines starting with kubectl, k, rfx or argocd are kept. So is a heredoc that feeds an interpreter (sh, bash, zsh, dash, ssh, python, ruby, node, perl, source, xargs, eval), directly or through a pipe.
  3. Re-append every `$(kubectl|k|rfx|argocd …` substitution.
  4. Scrub quotes (awk `scrub_quotes`). A quoted string is inert data, unless it is live:
     - after `-c` or `eval`;
     - a `$'…'` string;
     - a double quote holding `$(` or a backtick;
     - an unterminated quote;
     - the first argument of a wrapper (ssh, watch, xargs, timeout, nohup, sudo, su, doas, env, command, time, nice, stdbuf, flock, parallel, script);
     - after `<(` or `<<<`;
     - piped into sh, bash, zsh, dash, xargs, eval or source.
  5. Split into segments on `; | ( ) & \``.
  6. In each segment, skip `VAR=` assignments and the prefixes sudo, time, env, command, do, then.
  7. The tool word is `kubectl`, or `k` (read as kubectl).
  8. Verb and subcommand are the first two non-flag words. These value flags consume their next token:
     - `--context`, `-n`/`--namespace`, `--kubeconfig`, `--cluster`, `--user`, `-s`/`--server`, `--token`;
     - `--as`, `--as-group`, `--cache-dir`, the cert flags, `--request-timeout`, `--tls-server-name`;
     - `--profile`, `--profile-output`, `-v`/`--v`, `--vmodule`;
     - `-o`/`--output`, `-l`/`--selector`, `-f`/`--filename`, `-c`/`--container`, `--config`.
  9. Decide each invocation in this order:
     1. A verb in the local table (kustomize, version, help, options, completion, config current-context, config get-contexts, config get-clusters) passes with no context lookup.
     2. Find the context. Take `--context X`/`--context=X`, anywhere in the segment, also after the verb. Without one, run `kubectl [--kubeconfig X] config current-context` exactly once. An empty or failed answer, or a missing kubectl, counts as production and blocks.
     3. A context matching any production pattern blocks every non-local verb, including reads.
     4. A verb in the deny table blocks. If the user override also lists it, the message says overrides add allow verbs only.
     5. A verb in the allow table, or one the override lists, passes.
     6. Anything else is an unknown verb. It blocks, and the message names the override file.
- **Decision / Outputs:** Exit 2 with a message on stderr: "Blocked by the refine-ops kubectl guard: …", naming the rule source (for example `Rule: data/production-contexts.txt`). Exit 0 silent to allow. When lib.sh is missing, it fails closed: exit 2 on every Bash call.
- **Inputs:** Payload, PATH `kubectl`, the four data files, the override file (see below).
- **Edge cases covered:**
  - every allow verb passes and every deny verb is denied;
  - the unknown verb `frobnicate` is denied and the message names the override;
  - `k get` passes and `k delete` is denied;
  - global flags before the verb are skipped;
  - `rollout status` passes and `rollout restart` is denied;
  - in `get | grep && exec`, the exec is denied;
  - `CI=1 sudo kubectl delete` is denied;
  - `echo "kubectl delete pod x"` and `git commit -m "guard kubectl exec"` pass;
  - `--context indi-prod` and `--context=indi-prod` are denied, also with the flag after the verb;
  - `bum-heartpoints-production` matches `prod`;
  - an explicit non-production context passes without calling kubectl;
  - a production current context denies both kubectl and rfx reads;
  - `kustomize` and `config current-context` pass on production;
  - `config use-context` is denied;
  - exactly one kubectl call (`config current-context`) is made, with `--kubeconfig` passed through;
  - a command without kubectl or rfx makes no kubectl call;
  - failed detection, or no kubectl on PATH, is denied;
  - an explicit context passes even when detection would fail.
  - Without jq:
    - the raw payload is scanned, with `\n` turned into newlines and `"` as an extra separator;
    - delete is denied with a jq mention;
    - a read passes;
    - an unrelated command passes;
    - a deny verb on line two is found.
- **Company coupling:** The verb tables themselves are generic kubectl. Coupled are the production patterns `prod`/`live`, which reflect Refine cluster naming, the `k` alias, and the refine-ops wording.
- **Generic form:** One `command_policies` entry, evaluated by a core `cli-policy` PreToolUse hook:

  ```yaml
  command_policies:
    - tool: kubectl
      aliases: [k]
      value_flags: [--context, -n, --namespace, --kubeconfig, ...]
      context_from:
        flag: --context
        command: 'kubectl {--kubeconfig} config current-context'
        unknown: production
      production_contexts: ['prod', 'live'] # ERE
      local: [kustomize, version, 'config current-context', ...] # no context lookup
      allow: [get, describe, logs, 'rollout status', ...]
      deny: [apply, delete, exec, 'rollout restart', ...]
      ask: [] # optional: emit permissionDecision ask
      production: deny-all # | allow-local-only | ask
      unknown: deny # | ask | allow
      user_overrides: { file: ~/.claude/harness-allow.txt, may: add-allow-only }
  ```

  The shared parser (quote liveness, heredocs, substitutions, wrappers, segmenters) belongs in core. It is not per policy.

### guard-kubectl: rfx mode

- **Source:** The same script. Data: `plugins/ops/hooks/data/rfx-allow.txt` (logs, ingress, configmap, pod logs, pod list), `rfx-deny.txt` (restart, upload, download, secret, compare, maintenance, debug, shell, pod sh, pod connect, pod port-forward, context switch, namespace switch), `rfx-local.txt` (context show). Test: as above.
- **Event / Invocation:** PreToolUse Bash, in the same pass as kubectl mode.
- **Behavior:**
  1. A segment whose tool word is `rfx` skips the rfx global flags. `-c`/`--config` take a value.
  2. It then requires the subcommand `k8s`, or a k8s alias: kc=context, kn=namespace, kp=pod, kcm=configmap, ks=secret, kcomp=compare, km=maintenance, ksh=shell, kr=restart, kl=logs, ki=ingress, kd=download, ku=upload.
  3. The alias expands to its verb, and the next word is the subcommand.
  4. Any other rfx command (for example `rfx gem update`) is ignored.
  5. After that, the same decision chain applies: local, then context via `kubectl config current-context`, then production, then deny, then allow or override, then unknown.
  6. `compare` is denied because it decodes Secrets.
- **Decision / Outputs:** As kubectl mode.
- **Inputs:** As kubectl mode, plus the rfx tables. rfx is never executed by the guard.
- **Edge cases covered:**
  - every rfx allow and deny entry;
  - `rfx kl` passes;
  - `rfx kr` and `rfx ksh` are denied;
  - `rfx -v k8s pod logs` passes;
  - bare `rfx k8s pod` is denied as unknown;
  - `rfx gem update` is ignored;
  - a production context denies rfx reads;
  - override `rfx namespace list` allows `rfx kn list`, while `kn switch` stays denied;
  - an override listing `rfx restart` is still denied.
- **Company coupling:** rfx is an in-house CLI. Coupled are its `k8s` namespace, its alias map, and the fact that it reads its context from kubectl.
- **Generic form:** A second `command_policies` entry:

  ```yaml
  - tool: rfx
    subcommand_prefix: [k8s]
    subcommand_aliases: {kc: context, kn: namespace, ...}
    global_value_flags: [-c, --config]
    context_from: {command: "kubectl config current-context"}
    ...
  ```

  This shows the primitive needs three things: a subcommand prefix gate, an alias rewrite table, and a context source that is a different tool's command.

### guard-kubectl: gapless deny tokens (kubectl apply, argocd)

- **Source:** The same script. The gapless checks run before the per-segment tables. Test: as above.
- **Event / Invocation:** PreToolUse Bash.
- **Behavior:**
  - **apply:** `kubectl apply`/`k apply` is denied anywhere in the scanned text, after quote scrubbing and heredoc handling. The word boundary is `(^|[^A-Za-z0-9_./-])`, and flags with values may sit between the tool and `apply`.
  - **argocd:** the word `argocd` is denied anywhere, unless it is followed by `/`, `.`, `-` or similar. So paths like `argocd/apps` and names like `argocd-apps` pass.
  - Both checks ignore context and overrides.
- **Decision / Outputs:** Exit 2 and a message.
- **Inputs:** The command text.
- **Edge cases covered:**
  - Apply is denied in all of these:
    - `kubectl apply -f` and `k apply -k`;
    - `sh -c "kubectl apply"`;
    - `| xargs kubectl -n happy apply -f`;
    - `--context stage apply`;
    - `echo "$(kubectl apply)"`;
    - `bash <<EOF`, `cat <<EOF | /bin/sh` and `/bin/bash <<EOF`;
    - a heredoc line starting with `k apply`;
    - `bash -c $'…'`;
    - ssh, watch, `| sh`, `| sudo /bin/bash`, `bash <(echo …)`, `bash <<<`;
    - `timeout 5 "k apply"`.
  - Not mistaken for apply: the awk program `for (k in t)`, `echo "k apply"`, and a heredoc that merely quotes it.
  - argocd:
    - denied: `argocd app sync`, `echo "argocd app list"`, `bash -c "argocd login"`;
    - allowed: `ls argocd-apps`, `git add argocd/apps/x.yaml`, `git diff -- argocd/`, `ls argocd/overlays`.
- **Company coupling:** GitOps doctrine: Argo CD deploys from main, so no imperative apply and no argocd CLI.
- **Generic form:** `command_policies[].always_deny_tokens: [{pattern: "kubectl apply", boundary: word}, {tool: argocd, except_followed_by: "[/.-]"}]`. Alternatively, a policy with `tool: argocd, default: deny` plus `scan: anywhere` (in strings that are live).

### guard-kubectl: user override file

- **Source:** `${CLAUDE_CONFIG_DIR:-~/.claude}/refine-ops-allow.txt`, read by guard-kubectl. Test: as above.
- **Event / Invocation:** Read on each guarded call.
- **Behavior:**
  - Only lines starting with `kubectl` or `rfx` count, as `kubectl <verb> [sub]` or `rfx <verb> [sub]`. Aliases resolve.
  - An override adds allow verbs only. It can never unblock a deny verb, a production context, or a gapless token.
  - Junk lines are ignored.
- **Decision / Outputs:** It changes an "unknown" deny into an allow. A deny-table hit names the override as ineffective.
- **Inputs:** The file.
- **Edge cases covered:**
  - `kubectl frobnicate` is allowed through the override;
  - production stays blocked;
  - `kubectl delete` and `rfx restart` stay denied, with the "adds allow verbs only" message;
  - the junk line `production: -prod` changes nothing.
- **Company coupling:** The file name.
- **Generic form:** `user_overrides: {file, may: add-allow-only}` per policy, in user scope, never repo scope.

### guard-merge (forge verdict guard)

- **Source:** `plugins/ops/hooks/guard-merge.sh`. Test: `plugins/ops/hooks/tests/guard-merge.test.sh`.
- **Event / Invocation:** PreToolUse, matcher Bash.
- **Behavior:**
  1. Strip heredocs and lift the command.
  2. Detect a verdict at every command anchor:
     - **Merge:** `gh [opts] pr [opts] merge`, with any flags. `-R`/`--repo` may sit before or after `pr`.
     - **CLI approval:** `gh pr review` with `--approve`, `--approve=…`, or a short cluster containing `a` (`-ab "ok"`). The arguments are read by the quote-aware `shell_arguments` tokenizer, in which `$` becomes `\001` as an expansion marker. The values of `--body`, `--body-file`, `--repo`, `-b`, `-F` and `-R` are skipped, so a body text containing `--approve` does not count. Every invocation in the command is checked.
     - **REST write via `gh api`:** the endpoint is the first non-flag argument. The call counts as a write when it has a method other than GET (`-X`, `--method`, a cluster such as `-iX PUT`), a field (`-f`, `-F`, `--field`, `--raw-field`, a cluster such as `-xf`), or `--input`.
       - A path ending `/merge` or `/merges`, after stripping `?query` and a trailing slash, is a merge.
       - On `*/pulls/*/reviews`, any of `event=APPROVE`, `event=@file`, an event from an expansion, or `--input` is an approval.
     - **GraphQL:**
       - the mutation names `mergePullRequest`, `enablePullRequestAutoMerge` or `mergeBranch` are a merge;
       - `addPullRequestReview` or `submitPullRequestReview` together with APPROVE or an expansion is an approval;
       - a query from `@file`, `--input` or an expansion cannot be read, so it is denied;
       - a query inside `$(cat <<EOF…)` is read from the unstripped text.
  3. Only after a verdict is found, resolve `working_copy_stack(working_copy)`. Any stack other than `ops` passes silently. A subfolder of an ops repo still counts as ops.
  4. Degraded mode (no jq) uses grep heuristics.
- **Decision / Outputs:** Exit 2: "Blocked by the refine-ops merge guard: … A person merges and approves every gitops pull request, because Argo CD deploys every merge to main…". Otherwise exit 0. A missing lib.sh fails open (exit 0).
- **Inputs:** Payload, cwd, manifest.
- **Edge cases covered:**
  - Denied:
    - `GH_REPO=… gh pr merge`, `sudo gh …`, `zsh -ic`;
    - a merge on line two, a merge after a heredoc;
    - an approval on a continuation line;
    - `--body "fine; ship it" --approve` and `-ab "ok"`;
    - `$(gh pr view …) --approve`;
    - `-X "PUT"`, a trailing slash, `-iX PUT`;
    - `/graphql`, `query="mutation $Q"`, `-f e=$EVENT`.
  - Passes:
    - pr create, view, list, checks, diff;
    - review with `--comment` or `--request-changes`, including bodies that mention `-a` or `--approve`;
    - a GET on `pulls/12/merge`, and `reviews --jq`;
    - replies;
    - `POST pulls` with `head=feature/merge`;
    - an issue comment mentioning APPROVE, and `event=COMMENT`;
    - merge-upstream;
    - graphql reads, including `$number`;
    - `-X GET -f per_page`;
    - `git merge`, `git commit -m "gh pr merge"`, echo, and a heredoc commit body.
  - Scope:
    - backend, frontend, unknown and non-repo folders pass;
    - an ops subfolder is denied.
  - Fail behaviour:
    - a missing lib.sh fails open;
    - without jq: merge denied, approval after a quoted body denied, read passes.
- **Company coupling:** `gh` as the forge CLI and GitHub API shapes, the ops-stack scoping, and the Argo CD rationale.
- **Generic form:** A `forge.verdict_guard` built in: `{when: {stack: [ops]}, deny: [merge, approve, auto-merge], message}`. The parsing of verdict shapes is forge-specific, so it belongs behind an adapter: `forge.classify_command` takes stdin `{command}` and returns `{verdicts:[merge|approve|none|unreadable]}`. The GitHub implementation ships as the default. As a policy:

  ```yaml
  command_policies:
    - tool: gh
      when: { stack: ops }
      deny_verdicts: [merge, approve]
  ```

### guard-manifest-edits (path allow-list for edit tools)

- **Source:** `plugins/ops/hooks/guard-manifest-edits.sh`, `plugins/ops/hooks/data/manifest-paths.txt`. The paths are `ayedo/**`, `bum-*/**`, `bases/**`, `_components/**`, `_transformers/**`, `operations/**`, `argocd/**`, `**/kustomization.yaml` and `**/kustomization.yml`. They are bash `case` globs: `*` crosses `/`, and a leading `**/` also matches at the root. Test: `plugins/ops/hooks/tests/guard-manifest-edits.test.sh`.
- **Event / Invocation:** PreToolUse, matcher `Edit|Write|MultiEdit|NotebookEdit`.
- **Behavior:**
  1. The target is `tool_input.file_path`, or `notebook_path` for NotebookEdit.
  2. A relative path is resolved against the payload cwd, falling back to the root. `resolve_path` resolves physically:
     - it follows directory symlinks;
     - `..` takes the physical parent;
     - a missing tail is appended as written;
     - a final file symlink is followed for up to 20 hops.
  3. A target outside the repo root passes. A target inside the trees passes.
  4. Otherwise, if the stack is ops, deny.
  5. Known limit: shell writes (`sed -i`, `>`) are not seen.
- **Decision / Outputs:** Exit 2: "guard-manifest-edits.sh: <rel> is outside the manifest trees… Allowed trees: … task for a person". Otherwise exit 0.
- **Fail rules:**
  - A missing lib.sh fails open.
  - Missing jq, or an empty or missing data file, denies only when the stack is ops. Any other stack passes.
  - A payload without a target passes.
- **Inputs:** Payload, cwd, manifest, the data file.
- **Edge cases covered:**
  - Passes:
    - each tree;
    - root `kustomization.yaml` and `.yml`;
    - `overlays/production/kustomization.yaml` and `a/b/c/kustomization.yml`;
    - a relative path;
    - Write, MultiEdit and NotebookEdit in a tree;
    - `src/app.rb` from cwd `ayedo`;
    - scratch paths and `/etc/hosts`.
  - Denied:
    - README.md, src/app.rb, .github/workflows/ci.yaml, .claude/settings.json;
    - overlays/production/patch.yaml;
    - ayedo.yaml, bumblebee/x.yaml, basesx/x.yaml, x/kustomization.yaml.bak;
    - a new deep folder;
    - a relative path resolved from cwd `src`.
  - `..` cases:
    - denied from a tree into src, and through a missing folder;
    - passes when leaving the repo, and from src into a tree.
  - Symlinks:
    - a symlinked parent in a tree pointing at src is denied;
    - a parent outside pointing in passes;
    - a symlinked file pointing at src is denied;
    - a link pointing outside the repo passes.
  - Other stacks pass.
  - Drift test: the trees equal the `paths:` frontmatter of `rules/gitops.md`.
  - The lib, data-file and jq fail rules are tested.
- **Company coupling:** The tree names (`ayedo`, `bum-*`, `_components`, `_transformers`, `operations`, `argocd`).
- **Generic form:**

  ```yaml
  path_policies:
    - when: { stack: [ops] }
      tools: [Edit, Write, MultiEdit, NotebookEdit]
      allow_globs: [...] # or deny_globs
      outside_repo: allow
      resolve: physical
      on_missing_config: deny-if-scoped
      message: '...'
      sync_with: { file: rules/gitops.md, frontmatter: paths } # check-time drift test
  ```

### ayedo-check (gitops env linter)

- **Source:** `plugins/ops/scripts/ayedo-check.rb`. Test: `tests/ayedo-check.test.sh`.
- **Event / Invocation:** `ruby ayedo-check.rb ayedo/<cluster>/<app>/<env>`, where env is stage or prod. Called by the `ayedo-check` skill and by ayedo-setup.
- **Behavior:** Read-only.
  - **Preconditions:**
    - It must run in a git repo with an `ayedo/` folder. Otherwise: "run this inside a gitops working copy", exit 1.
    - The path must exist. Otherwise: "is missing", exit 1.
    - Its realpath, relative to the repo, must match `ayedo/<c>/<a>/(stage|prod)`. Otherwise usage, exit 2.
    - `<entry>/kustomization.yaml` must exist.
  - **Checks:**
    1. **Render** with `kubectl kustomize`, or `kustomize build` as fallback. A failure reports "the render fails:\n<out>". Neither tool installed is also a problem.
    2. **Placeholders:** `<[A-Z][A-Z0-9_]*>` in files under `env`, `backend/env`, `frontend/env` and `backend/cronjobs`, reported as `path:line`.
    3. **Naming:** the namespace must equal `<app>-<env>`. The nameSuffix must be `-<app>-<env>` for backend and `-<app>-web-<env>` for frontend.
    4. **Images:** each image `newName` starting with `ghcr.io/refine-studio/` is checked with `gh api /orgs/refine-studio/packages/container/<pkg>`. A 404 means "registry holds no image". Any other failure means "cannot be read".
    5. **Required components:** the backend must load, recursively through resources, components and transformers by basename, the components `happy-configs` and `load-happy-configs-docker` and the transformer `configure-infisical-secrets`. Loading the old `disable-cronjobs-shop-daemon` is a problem.
    6. **Cross-repo value check:** the frontend `patches/config-map-app.yaml` `data.CUSTOMER` must be in the `CUSTOMERS` array of the happy-next-v2 `packages/config/src/customers/index.ts@staging`. It is fetched with `gh api` and a raw Accept header.
    7. **Database component:** a component `(postgres|mariadb)-database-<suffix>` whose suffix starts with `(app|indi|hp|san|eon)-(stage|prod)` must equal `<cluster>-<env>`, or `app-stage` on stage.
- **Decision / Outputs:** Lines of the form `relpath: problem`. Exit 0 when clean, 1 with problems, 2 on usage.
- **Inputs:** The working copy, kubectl or kustomize, `gh` auth.
- **Edge cases covered:** Each check has a fixture case in `tests/ayedo-check.test.sh`. The test also asserts no file changes, and that the only kubectl call is a local kustomize render.
- **Company coupling:** Heavy:
  - the ayedo layout;
  - the naming conventions;
  - the GHCR org;
  - the component names;
  - the cluster prefixes;
  - the happy-next-v2 customers file.
- **Generic form:** A `checks:` runner in harness.yaml. The steps:
  - `render: {cmd: "kustomize build {path}"}`;
  - `forbid_regex: {pattern, paths}`;
  - `expect_field: {from: render, kind: Namespace, equals: "{app}-{env}"}`;
  - `registry.exists` adapter, for each image matching a prefix;
  - `require_refs: {graph: kustomize, names: [...]}`;
  - `forge.read_file` adapter plus a `contains` check.

  Path parameters come from a declared path template: `entry_pattern: "<root>/{cluster}/{app}/{env}"`. Output: `{problems:[{path,line?,message}]}`.

### ayedo-setup: stage mode

- **Source:** `plugins/ops/scripts/ayedo-setup.rb`, `scripts/lib/customer-values.rb`, template `ayedo/_templates/happy` (in the gitops repo). Test: `tests/ayedo-setup.test.sh`.
- **Event / Invocation:** `ruby ayedo-setup.rb stage CUSTOMER_FILE`, run from the gitops working copy. Used by the `ayedo-setup` skill.
- **Behavior:**
  1. **Validate the customer file.**
     - It must sit in a customers repo at `../..` that holds `bin/check`.
     - Run `bundle exec bin/check FILE` with Bundler and Ruby env vars cleared. If the check fails, refuse.
     - Parse open answers from lines `^\s*open: X`. Tolerated open answers: images.frontend, salesforce.projectCode, and `environments.*.projectCode` when the portal has no shop.
  2. **Required fields:**
     - appId, gitopsFolder (the cluster), and `environments.stage.address`;
     - projectCode, if the portal has a shop;
     - images.backend, which must end in `-docker`;
     - frontendCustomer, mail.from;
     - shop.identifier and shop.name, if the portal has a shop;
     - roles and databaseType.
  3. **Target:** `ayedo/<cluster>/<appId>`. On stage, the target must not exist.
  4. **Copy and fill the template.** Fill the placeholders:
     - `<APP_ID>`, `<IMAGE_BACKEND>`, `<IMAGE_FRONTEND_V1>`, `<FRONTEND_CUSTOMER>`;
     - `<PROJECT_CODE>`, `<MAIL_DEFAULT_FROM>`, `<WH_DESCRIPTION>`, `<RABBIT_MQ_QUEUE_NAME>`;
     - `<CHANGEME>`, which becomes `0 5 * * *`.
  5. **Set config keys** (`set_keys` replaces lines `  KEY: …`, and fails if the template lacks the key).
     - Backend keys:
       - BACKEND_URL, DEFAULT_URL_OPTIONS_HOST and INGRESS_HOSTNAME = the api address;
       - INFISICAL_PATH;
       - PROJECT_NAMESPACE, derived via CustomerValues unless the file sets it;
       - ROLES, joined with commas;
       - QUEUE_PROJECTS_DEFAULT (shop only);
       - ADDITIONAL_PAYMENT and SHOP_API_ADDITIONAL_PAYMENT;
       - HEARTPOINTS.
     - Frontend keys: CUSTOMER and INGRESS_HOSTNAME, plus the V1 hosts, or `V1_URL=http://invalid` when there is no v1 image.
  6. **Cronjobs:** turn `_` into `-` in each name. Each must exist under `backend/cronjobs/schedules/`. Generate a kustomization with schedule patches.
  7. **Extra addresses:**
     - extraAddresses must be of kind alias; each gets a server-alias patch on the v2 ingress (labelSelector);
     - extraApiAddresses are applied to the backend.
  8. **Database:** the component is `<db>-database-app-stage`. Remove the commented database lines.
  9. **Layouts:** the Docker layout uses backend-docker and load-happy-configs-docker, with the RVM lines stripped. A v2-only layout is used when there is no v1 image.
  10. **Final checks:** any placeholder left is a failure. Then run ayedo-check on the env. On any failure, roll back the written files and the empty dirs. It never runs git.
- **Decision / Outputs:** Exit 0 and the list of written files. Exit 1 on refusal (nothing left written). Exit 2 on usage or a missing file.
- **Inputs:** The customer file, the customers repo `bin/check`, the template tree, ayedo-check, kustomize, `gh`.
- **Edge cases covered:** `tests/ayedo-setup.test.sh` covers:
  - each required field;
  - each tolerated open answer;
  - a non `-docker` image;
  - an existing target;
  - a missing template key;
  - a missing cronjob schedule;
  - a non-alias extra address;
  - a leftover placeholder;
  - an ayedo-check failure rolling back;
  - v2-only and v1 layouts;
  - each refusal leaving nothing written.
- **Company coupling:** Total:
  - the customer schema and its repo layout;
  - the template path;
  - the placeholder names and config keys;
  - Infisical;
  - the warehouse host;
  - the image naming.
- **Generic form:** A generic "scaffold from template" command:

  ```yaml
  scaffolds:
    - name: env-setup
      template: <dir>
      target: '<root>/{cluster}/{appId}/{env}'
      input: { file, validate_cmd, open_marker: 'open:', tolerate_open: [...] }
      required: [...]
      placeholders: { APP_ID: '{appId}', ... }
      set_keys: [{ file_glob, key, value_expr }]
      derive: <adapter values.derive>
      post_check: <checks name>
      on_failure: rollback
      vcs: none
  ```

  Value derivation goes through a `values.derive` adapter (see customer-values).

### ayedo-setup: prod mode

- **Source:** The same script.
- **Event / Invocation:** `ruby ayedo-setup.rb prod CUSTOMER_FILE`.
- **Behavior:** Everything stage does, plus:
  - **Preconditions:** stage must exist when the customer file has a stage env, and prod must not exist yet.
  - **Renaming:** prod files are the stage files, with paths and text renamed: `-stage` to `-prod`, `/Tables/prod/`, and newTag `staging` to `main`.
  - **Prod overrides:** ENVIRONMENT=production, INFISICAL_ENV=prod, RACK_ENV and RAILS_ENV=production, SHOP_API_WAREHOUSE_HOST=wawi.bumg.de.
  - **Database:** the component is `<db>-database-<cluster>-prod`.
  - **www addresses:** a `www.` address also gets a from-to-www redirect, and the short host is added to the TLS hosts.
- **Decision / Outputs:** As stage.
- **Inputs:** As stage.
- **Edge cases covered:** In `tests/ayedo-setup.test.sh`:
  - prod without stage when the file has stage is refused;
  - prod only, without a stage env, works;
  - prod existing is refused;
  - the renames;
  - the www redirect;
  - the TLS hosts;
  - the prod database name.
- **Company coupling:** As stage, plus the rename rules and the prod hosts.
- **Generic form:** `scaffolds[].modes: {prod: {requires: [stage], derive_from: stage, rename: [[-stage, -prod], …], overrides: {...}}}`.

### customer-epic: plan and apply run

- **Source:** `plugins/ops/scripts/customer-epic.rb` (1094 lines), `plugins/ops/data/customer-epic.yml` (the step list, self-documenting header), `scripts/lib/customer-values.rb`. Test: `tests/customer-epic.test.sh` (1438 lines), which uses stub Jira-plugin scripts (`ticket`, `ticket-create`, `link`, `rank`), a stub `twg`, and published customers working copies.
- **Event / Invocation:** `ruby customer-epic.rb PRO-N --jira DIR --customers DIR --kind individual|heartpoints --env stage[,prod] --priority Low|Medium|High` with these options:
  - `--need app,domain-switch,travel-booking`
  - `--without shop`
  - `--cus CUS-N`
  - `--epic HAP-N`
  - `--adopt STEP=HAP-N,…`
  - `--gitops DIR`
  - `--dry-run`
  - `--data FILE`

  Used by the `customer-epic` skill.

- **Behavior:**
  1. **Validate the arguments.** These are exit 2:
     - the item must match `PRO-\d+`;
     - `--customers` must have a `customers/` folder;
     - `--priority` is required unless `--dry-run`;
     - `--cus` takes `CUS-\d+`;
     - `--epic` and `--adopt` take `HAP-\d+`;
     - `--need salesforce` is refused, because the customer file decides it;
     - unknown list values are named.
  2. **Load the step list.** Strict schema; exit 2 names the wrong entry:
     - `parties` maps each party to an issue type;
     - `values` entries hold text, ask and an optional absent;
     - the epic holds summary, why and what;
     - issue ids are unique, and `customer-file` must exist;
     - an issue holds only the known keys;
     - its `scope` is once or env, and an env summary must name `{envName}`;
     - its `blocked_by` ids must be known;
     - a step holds mark (person, tool, check or request), an id matching `[a-z0-9-]+` that is unique per issue, a text, a one-line code, and when;
     - a link must be a Markdown https link;
     - a table holds a heading, columns and rows of equal width;
     - a message holds a heading and a text;
     - `when` keys are kind, env, needs, file, address, backend and without.
  3. **Read the site URL** from `<jira>/../data/decisions.json`.
  4. **Read the item** through `<jira>/ticket`, parsing the Markdown table cells:
     - Type must be Customer;
     - the customer name is required;
     - the App ID has brackets and backticks stripped, and "FILL IN" counts as empty.
  5. **Require the App ID**, of the form `[a-z]{3}-[a-z0-9]{3}`. A malformed ID is refused. A missing ID exits 1 and proposes a free ID from the first three letters of the name when `--gitops` is given; otherwise the message says to name `--gitops`.
  6. **Read the customer file from the remote default branch only:**
     - run `git fetch -q origin HEAD`, then `rev-parse FETCH_HEAD^{commit}`;
     - run `ls-tree` and `show` on that one commit, so two reads cannot mix two commits;
     - a working tree or an unmerged branch counts for nothing;
     - invalid YAML or a non-mapping exits 1;
     - an unreachable remote exits 1.
  7. **Plan.**
     - Expand each issue: a once issue gives one instance, an env issue one per environment.
     - Filter by `when`:
       - a list of conditions holds if any holds, and a mapping holds if all its keys hold;
       - `file` holds when the key is answered: not nil, not false and not empty;
       - `{env}` keys look at the envs of the run, or at the one env of the issue;
       - `address: www` holds when the address starts with `www.`;
       - `backend: shared` holds when `images.backend == happy-app-backend-docker`;
       - `without` holds when no listed key is answered.
     - Needs are the default `[shop]` minus `--without`, plus `--need`.
     - Fill `{name}`, `{appId}`, `{env}`, `{envName}` and `{value:KEY}` (KEY may hold `{env}`). An unknown var exits 2. A missing value renders as `<KEY>`.
     - Reorder: all stage env issues, then all prod env issues, inserted at the place of the first env issue. Once issues keep their place.
     - Blockers: an env issue waits for the same env of an env blocker; other pairs wait for every instance; blockers left out by the run are dropped.
     - Duplicate summaries exit 2.
     - Number the instances 1..n.
  8. **Gate on the customer file.** Until the default branch holds the file, only the epic and the `customer-file` issue are planned or applied. The run prints `waiting: … holds back N issues …`.
  9. **Dry run.** Print the plan lines `label  Type  summary  [takes KEY]  ← blockers`, `epic  Epic  …|takes KEY`, and `cus  Relates  KEY`. No writes.
  10. **Find or create the epic.**
      - Find it by JQL `project=HAP AND type=Epic AND issue in linkedIssues("PRO-N")`, or by key with `--epic`. A key that is not an epic exits 1 before any write.
      - `--adopt` without an epic exits 2.
      - An adopted key that is not a child of the epic exits 1 before any write.
      - Create the epic via `ticket-create HAP <summary> --type Epic --description-format html`.
      - Link it to the item (Relates) and to `--cus` (Relates), skipping links that exist in either direction.
  11. **Children.**
      - A child is matched by an `--adopt` mapping or by its exact summary under the epic (at most 100 children read).
      - Every missing child is created first, with `--type <party type> --parent EPIC --priority --assignee me`, and no sprint.
      - Then each body is written with all keys known.
  12. **Body rendering (HTML).** In order:
      - a paragraph that links the item;
      - the work-order line: "Work order: number i of n. Waits for: <links>. Followed by: <link>." It holds no status and no assignee;
      - the values table: label, value (`❓ missing`, code, or JSON for a list or mapping), and the source. The source is "Customer file: key", "Derived: rule", the absent text, or "Ask X." plus a rule or the missing key;
      - Why, then What;
      - the steps: a legend of the four marks; per group, a heading "📍 place · link"; a task list whose checkboxes carry `data-local-id=<step id>`, the mark sign, the text (backticks become code, Markdown links become links) and an optional code line;
      - the tables;
      - the hints;
      - the message as a code block;
      - "For the next issue".
      - No `*` characters, because twg reads text between stars as wiki markup.
  13. **Update an existing child.**
      - Rename it if the summary differs.
      - Match each checkbox to its step: first by `localId` equal to the step id, then by the exact plain text (with the mark sign, or without it), first free match wins.
      - Ticks carry over.
      - In tables, cells a person filled in are kept. Each Jira row is matched to a planned row that equals it on every planned non-empty cell; rows with the most filled cells choose first. A row a person added or deleted shifts nothing.
      - Write only if the block-wise comparison differs. It prints:
        - `rewritten:` when the body changes;
        - `kept:` for ticks and cells kept;
        - `updated:` for steps with a new text;
        - `removed:` for each ticked step that left the list.
  14. **Links.**
      - Make the Blocks links between plan issues if they are missing.
      - `unlink_stale` removes a Blocks link between two plan issues that the list no longer holds, once per link id, through `twg jira workitem unlink`. Links to non-plan issues, and Relates links, stay.
  15. **Settle the epic.**
      - Re-read the epic. A created epic uses its own base body.
      - Replace or append the "🗺️ Work order" h2 and the table right under it (Number, Issue link, Team).
      - Copy the person's nodes through `node_html`. An unknown node, mark or attribute raises NoCopy, so the run prints `kept: … Add the table by hand` and does not write.
      - The body is kept unchanged when:
        - it is not a document;
        - it holds two order headings;
        - its order heading is not followed by a table.
      - A heading at another level is the person's text.
      - An identical table writes nothing.
      - The run prints `listed:`.
  16. **Rank.**
      - Query `parent=EPIC ORDER BY Rank ASC`.
      - Rank via `<jira>/rank` with the keys in plan order, only if the subsequence of plan keys differs. Foreign children in between are ignored.
      - A plan issue missing from the read makes the run rank.
      - The run prints `ranked:`.
  17. **Final line:** `customer-epic: EPIC holds N issues. Link: <site>/browse/EPIC`.
- **Decision / Outputs:**
  - Exit 0 when complete or when the plan is printed.
  - Exit 1:
    - no App ID, or a bad one;
    - a bad customer YAML;
    - an unreachable remote;
    - a Jira refusal (each with "Run the command again: it finds what exists").
  - Exit 2 on arguments or the step list.
  - Stdout verbs: `found:`, `created:`, `taken:`, `linked:`, `unlinked:`, `rewritten:`, `kept:`, `updated:`, `removed:`, `listed:`, `ranked:`, `waiting:`.
- **Inputs:** The Jira plugin scripts dir, `twg` (query, update, unlink; a large payload is read through the YAML envelope `stdout: "<file>"`), the customers working copy and its remote, the step list YAML, the site URL.
- **Edge cases covered:** In `tests/customer-epic.test.sh`.
  - Usage and arguments:
    - "no arguments print the usage";
    - unknown kind, need or priority;
    - "a run that writes needs a priority";
    - `--cus` format;
    - `--without` takes shop only;
    - `--need` refuses salesforce.
  - App ID:
    - "a run stops when the item holds no App ID, and proposes one from the name";
    - "without the gitops working copy the stop names it";
    - an App ID in brackets or in backticks;
    - "an App ID of another form is refused";
    - "an item of another type is refused".
  - Planning:
    - an env issue for stage and for production;
    - "a once issue waits for every environment";
    - a needed issue is planned, an unneeded one left out;
    - a heartpoints customer skips a blocker;
    - "stage and production never block each other".
  - Creation:
    - the epic is created first;
    - every child is under the epic, with the operator as assignee and the priority, no sprint, and an HTML body.
  - Body:
    - the values table comes first, and a derived value shows its rule;
    - an open or missing value shows who to ask;
    - a list shows as JSON;
    - the body holds no star;
    - the mark legend, the place headings with links, checkboxes with id and mark, code lines;
    - hints are no checkbox, and an issue without hints has no hint section;
    - steps per env.
  - Idempotency:
    - "a second run creates no copies";
    - "makes no link twice";
    - "rewrites no body".
  - Checkbox matching:
    - an id match;
    - a text match for an older random id;
    - a match without the mark sign;
    - a ticked step whose text changed keeps its tick;
    - a removed ticked step is named, and an unticked one leaves silently.
  - Partial and stale state:
    - "a run creates only the issue it does not find";
    - "removes a blocking link that the step list no longer holds", once, though both issues show the link.
  - Customer file gating:
    - "a customer file on an unmerged branch counts for nothing";
    - "a customers working copy without a remote stops the run";
    - a waiting run creates the epic and the file issue only, in the singular wording, and the next run creates the rest.
  - Adopting:
    - adopting an epic and issues, with a rename and the body in one update;
    - "an issue that is not under the epic stops the run before any write";
    - "a key that is no epic stops the run".
  - Work order:
    - line content and links;
    - "the epic is written once, after the issues exist";
    - 7 updates on the first run;
    - no status or assignee;
    - one rank call in plan order;
    - a rerun writes nothing;
    - only a differing line or table is written;
    - "a child outside the plan … does not make the run rank";
    - an adopted epic gets the plan order whatever its keys.
  - The epic body copy:
    - the text before and after the table is kept, with marks and links;
    - a node that cannot be copied keeps the body but still ranks;
    - a string description is kept;
    - a document with no content list is kept;
    - default or ignored attributes do not block the copy;
    - a heading at another level counts as person text;
    - a paragraph between the heading and the table keeps the body;
    - two headings keep the body.
  - Step-list schema refusals: one test per rule, around 20 cases (`blocked_by`, mark, id, duplicate id, unknown value, group, link, value ask, code, hint, env summary, customer-file issue, tables, message, `when` forms).
  - Conditions:
    - the file, open, false and missing answers;
    - a list of conditions;
    - `{env}`;
    - backend own or shared;
    - www;
    - without.
  - Table cells:
    - a typed cell is kept and named;
    - a row a person added does not shift cells;
    - a deleted row comes back empty;
    - a run with no customer file writes the key of a placeholder.
  - The shipped list against the acceptance criteria: around 100 content checks.
- **Company coupling:** Very high:
  - the HAP, PRO and CUS boards and key regexes;
  - the "Customer" item type and its cell names;
  - twg and the Jira plugin scripts;
  - the Jira ADF node types;
  - the customer file schema;
  - `happy-app-backend-docker`;
  - the parties and needs vocabularies;
  - the App ID format.
- **Generic form:** A data-driven "epic reconciler" command `harness epic sync`.

  ```yaml
  epics:
    - name: onboarding
      steps: <yaml>
      item: { adapter: tracker.read, required_fields: [...] }
      facts: { adapter: docs.read_file, source: 'git-remote-default:<repo>/<path>' }
      board: <key>
      dimensions: { env: [stage, prod] }
      flags: { kind: [...], needs: [...] }
  ```

  Adapters:
  - `tracker.query`, `tracker.create`, `tracker.update`, `tracker.link`, `tracker.unlink`, `tracker.rank`;
  - `tracker.read_body` and `tracker.write_body`, with a portable body model: checkbox id, done flag, tables.

  Core behaviours to keep:
  - find, create, update, idempotently;
  - create everything, then write the bodies;
  - stable step ids for tick carry-over, with a text fallback;
  - keep the cells a person filled in;
  - an owned-section replacement that refuses lossy copies;
  - remove only the links the plan owns;
  - rank only on a differing subsequence;
  - gate on facts from the default branch;
  - `--dry-run`, `--adopt`.

### customer-epic: app-id mode

- **Source:** `plugins/ops/scripts/customer-epic.rb` (`free_app_id`, `used?`).
- **Event / Invocation:** `ruby customer-epic.rb app-id PREFIX --gitops DIR --customers DIR`. It also runs inside the main run when the item has no App ID.
- **Behavior:**
  1. PREFIX must be 3 lowercase letters (exit 2).
  2. Gitops must have `ayedo/` and customers must have `customers/` (exit 2).
  3. Shuffle all 36³ base36 suffixes. `CUSTOMER_EPIC_SEED` fixes the RNG.
  4. Return the first `<prefix>-<xxx>` with no `ayedo/*/<id>` dir and no `customers/<id>.yaml`.
  5. If every ID is used, exit 1 ("Choose another prefix").
- **Decision / Outputs:** Prints the ID, exit 0.
- **Inputs:** Two working copies, an optional seed env.
- **Edge cases covered:**
  - "an App ID with a gitops folder is never proposed";
  - "an App ID with a customer file is never proposed";
  - "the App ID is three letters, a hyphen and three characters";
  - "a folder without ayedo is no gitops working copy";
  - "a prefix of two letters is refused".
- **Company coupling:** The ID format, the ayedo and customers layouts.
- **Generic form:** `ids.allocate: {format: "{prefix:[a-z]{3}}-{rand:base36:3}", taken_if_exists: ["<gitops>/ayedo/*/{id}", "<customers>/customers/{id}.yaml"], seed_env}`.

### customer-values (shared derivation library)

- **Source:** `plugins/ops/scripts/lib/customer-values.rb`, required by ayedo-setup.rb and customer-epic.rb. Tested indirectly (the derived rows in customer-epic, the derived keys in ayedo-setup).
- **Event / Invocation:** A Ruby module. `dig(file, "a.b.c")`, `rule(key)` gives `[text, lambda, env]`, and `value(file, key)` gives the file value or else the derived value.
- **Behavior:**
  - The derivation rules:

    | Key                                   | Derived as                                                      |
    | ------------------------------------- | --------------------------------------------------------------- |
    | `environments.{env}.apiAddress`       | `api.` + the address without a leading `www.`                   |
    | `environments.{env}.queueProjectCode` | that env's projectCode                                          |
    | `infisicalPath`                       | `/<gitopsFolder>/<appId>`                                       |
    | `mail.domain`                         | the domain of mail.from, matched as `^[^@\s<>"]+@([^@\s<>"]+)$` |
    | `projectNamespace`                    | appId                                                           |

  - A value the file sets overrides its rule.
  - A rule returns nil when an input is missing.
  - `{env}` keys match through the `ENV_KEY` regex.
  - It is Ruby 2.6 compatible.
- **Decision / Outputs:** Values, or nil.
- **Inputs:** The parsed customer file.
- **Edge cases covered:**
  - "a derived value shows its text and its rule";
  - "the Infisical path is derived from the gitops folder and the App ID";
  - "a derived value without its input shows the person to ask";
  - "the mail domain is derived from the sender address".
- **Company coupling:** The key names and rules.
- **Generic form:** A `values.derive` adapter, or a declarative `derived_values: {key: {text, expr}}` in harness.yaml. One source shared by every generator and tracker renderer, so issue text and generated config never drift.

### where-used (kustomize reverse-reference finder)

- **Source:** `plugins/ops/skills/where-used/scripts/where-used.py`. Test: `tests/where-used.test.sh`, which uses a fixture gitops tree in a throwaway repo.
- **Event / Invocation:** `python3 where-used.py <name-or-path>...` inside a git repo. Used by the `where-used` skill.
- **Behavior:**
  1. **Find the root** with `git rev-parse --show-toplevel`. Outside a repo, exit with "run this inside the gitops repository".
  2. **Build the index.** For every `*.yaml`/`*.yml` (skipping `.git`), and each line:
     - track the current top-level key (`^[A-Za-z]+:`);
     - extract path-like tokens: `./x`, `../x`, or `a/b`, not preceded by word characters, `@`, `:` or `/`;
     - resolve each token relative to the file's dir, or else relative to the root;
     - keep it only if it exists;
     - record `(file, line, key, commented)`, where commented means a `#` before the token.
  3. **Resolve targets:**
     - an existing path relative to cwd, then relative to the root;
     - otherwise a substring match on every dir and file name (skipping `.git`, `.claude` and `kustomization.yaml`), giving one report per match.
  4. **Classify a directory:**
     - `template` when `_templates` is in the path;
     - `argocd-app` when the path has the form `ayedo/<non-_ cluster>/<x>/<y>`, or the dir has an `argocd/` subdir.
  5. **Report:**
     - "Target: rel (directory|file)";
     - "Direct references (N)": `path:line  key  [tag]`, or "none";
     - "Commented-out references (N)";
     - "ArgoCD entry points that include it (N)", found by BFS up through the `kustomization.yaml` consumers to the argocd-app dirs;
     - "Consumers that nothing references (N)": dead ends, excluding templates.

     Multiple reports are separated by a row of 72 `=` characters.
- **Decision / Outputs:** Stdout report, exit 0. With no argument, it prints the usage and exits 1. A target with no match prints an error to stderr and continues with exit 0.
- **Inputs:** The working copy and cwd.
- **Edge cases covered:**
  - "a component name resolves to its directory";
  - "the aggregator that lists it is a direct reference tagged as an Argo CD app";
  - "the template that lists it is tagged as a template";
  - "a reference behind # is reported as commented out";
  - "the aggregator is the one entry point";
  - "a path argument names one target";
  - "a shared resource lists every tier overlay that uses it";
  - "the chain from tier overlay to aggregator finds the entry point";
  - "a tier overlay without an aggregator is a dead end";
  - "the script runs from a subdirectory of the working copy";
  - "a legacy overlay with an argocd/ directory is an entry point";
  - "an ambiguous name produces one report per match";
  - "a name without a match is reported";
  - "no argument prints the usage and fails";
  - "outside a git repository the script fails loud".
- **Company coupling:** Light: the `ayedo/<cluster>/<app>/<env>` depth-4 entry rule and the `_templates` convention. The rest is generic kustomize.
- **Generic form:** A `refs.where_used` command with:
  - `files: ["**/*.y{a,}ml"]`;
  - `entry_points: [{glob: "ayedo/[!_]*/*/*"}, {has_child: argocd}]`;
  - `templates: ["**/_templates/**"]`;
  - `follow: kustomization.yaml`.

  Stack-agnostic otherwise.
