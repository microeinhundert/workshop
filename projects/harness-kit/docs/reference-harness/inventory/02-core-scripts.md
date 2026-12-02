## Core plugin scripts (plugins/core/scripts, plugins/core/templates)

The Core plugin ships five executables and one GitHub Actions workflow template. Together they cover four jobs. `gates-resolve` and `gate-run` resolve and run the "gates" (commands that must pass). `pr-threads` lists, answers and resolves review threads. `pr-triage` collects the facts for a triage of open pull requests. `claude-review-record` and the `claude-review-gate.yaml` workflow make up the "Claude review" required check (ADR-0010).
All scripts are bash with embedded Ruby or jq, run on stock macOS, and are tested at their process boundary with `gh` shims (`tests/lib.sh`: `run_script`, `expect`, `expect_exact`, `expect_text`, `path_without`, `shim`). `pr-threads` sources `plugins/core/hooks/lib.sh`, a library shared byte-identically across all plugins, for its GitHub snapshot. The other scripts are self-contained, because an installed plugin cannot reach the harness clone's `bin/lib/manifest.rb`.

---

### Gate resolution (gates-resolve, gates mode)

- **Source:** `plugins/core/scripts/gates-resolve`. Tests: `tests/gates-resolve.test.sh`, fixture `tests/fixtures/gates-resolve/manifest.yaml`. Wrapper: `bin/gates` (test `tests/gates.test.sh`).
- **Invocation:** `gates-resolve [--claude-review] [--manifest PATH] [--repo NAME] [DIR]`, plus `-h/--help`.
  - Callers: the `verify` agent (`agents/verify.md`) when the orchestrator passed no gate list; the `implement`, `finish-pr`, `catch-up`, `pr-review` and `release-digest` skills via `"${CLAUDE_PLUGIN_ROOT}"/scripts/gates-resolve`; `bin/gates [--manifest FILE] [--run] [WORKING_COPY]`, which prints the list or runs each gate with `sh -c` in the working copy.
  - The library `hooks/lib.sh` has its own manifest readers keyed "the way gates-resolve keys gates", for deploy branches.
- **Behavior:**
  1. Parse the arguments:
     - `--manifest` and `--repo` each need a value.
     - Only one positional DIR is allowed. A second one prints `one directory at most` and exits 2.
     - An unknown `-x` exits 2.
  2. Resolve DIR (default `.`) with `cd && pwd -P`. If that fails: `cannot enter DIR`, exit 2.
  3. Require `ruby`, or exit 2.
  4. Find the manifest, in this order. If none is found, exit 1 and list every path tried.
     - `--manifest`
     - `$REFINE_MANIFEST`
     - `<script>/../../../manifest.yaml` (the script inside a harness clone)
     - `${CLAUDE_CONFIG_DIR:-$HOME/.claude}/plugins/marketplaces/refine-harness/manifest.yaml` (the marketplace clone)
       A given path that does not exist also exits 1.
  5. Determine the repository name, unless `--repo` gave one:
     - Read `git -C DIR remote get-url origin`.
     - Strip a trailing `/`, then `.git`, then everything up to the last `/` and the last `:`.
     - So `git@github.com:org/name.git`, `https://host/org/name` and a local bare path all give `name`.
     - With no remote, use `basename DIR`.
  6. The embedded Ruby parses the manifest:
     - `YAML.safe_load`. A syntax error or a top level that is not a mapping aborts with exit 1.
     - Find the `repos[]` entry whose `name` matches.
     - Missing entry: `does not list repository NAME. Add it to repos or pass --repo.` (exit 1).
     - `deprecated: true`: `NAME is deprecated. Nobody starts work on it, so it has no gates to run.` (exit 1).
     - Gates are `entry.gates`, else `manifest.gates[entry.kind]`. A list that is not a non-empty array gives `has no gates for NAME (kind K)` (exit 1).
     - Print one gate per line.
  7. Working-copy-derived extra gate. It is appended last when all of these hold, and it fails open (adds nothing) otherwise:
     - mode is gates;
     - `DIR/package.json` exists;
     - `jq` is on PATH;
     - the list does not already contain `pnpm run check:translations-current` (exact line match);
     - `.scripts["check:translations-current"]` is a string.
- **Inputs:**
  - Files: `manifest.yaml` (keys `repos[].name|kind|gates|deprecated|claude_review`, top-level `gates: {kind: [cmd...]}`), `DIR/package.json`.
  - Env: `REFINE_MANIFEST`, `CLAUDE_CONFIG_DIR`, `HOME`.
  - Tools: ruby (required), git, jq (optional).
- **Outputs:**
  - stdout: gate commands, one per line.
  - Exit 0 ok.
  - Exit 1 unresolvable: no manifest, unlisted repository, deprecated repository, no gates, YAML error.
  - Exit 2 toolchain or arguments.
  - Never silent: every failure goes to stderr with a message. `bin/gates` passes the code and message through. With `--run`, `bin/gates` prints `→ gate`, then `✓ gate` or `✗ gate (exit N)`, and exits 1 if any gate failed.
- **Edge cases covered** (`tests/gates-resolve.test.sh`):
  - Kind defaults:
    - app → `bin/rspec`, `bin/rubocop`, `bin/packwerk check` ("an app gets the app defaults")
    - engine and gem defaults ("an engine gets…", "a gem gets…")
  - Kind with no default (`infra`) → exit 1 `no gates for gitops (kind infra)` ("a kind without defaults fails loud and names the kind").
  - Repo override `gates: ["bin/rails test"]` → only that ("a repo with its own gates gets only those").
  - Repository lookup:
    - unlisted → exit 1 ("a repository the manifest does not list is named")
    - deprecated → exit 1 ("a deprecated repository fails loud and has no gates")
  - Repository name:
    - from an ssh origin URL ("the name comes from the origin remote when --repo is absent")
    - from a local bare remote without `.git` ("a local bare remote without .git resolves the same way")
    - no origin → directory name ("without an origin remote the directory name is the repository name")
    - missing DIR → exit 2 ("a working copy that does not exist fails loud and exits 2")
  - Finding the manifest:
    - `REFINE_MANIFEST` honoured ("REFINE_MANIFEST names the manifest")
    - missing `--manifest` path → exit 1 ("a manifest path that does not exist is named")
    - script copied into a plugin-cache layout with no manifest anywhere → exit 1 `no manifest found`, naming the marketplace path ("without any manifest the script fails loud", "and names the marketplace path it tried")
    - marketplace clone under HOME used ("the marketplace clone under HOME is the repo-mode fallback")
    - `CLAUDE_CONFIG_DIR` relocates it ("CLAUDE_CONFIG_DIR moves the marketplace clone")
  - Toolchain and usage:
    - no ruby → exit 2 ("a machine without ruby fails loud")
    - `--repo` without a value → exit 2
    - unknown option → exit 2
  - Translation gate:
    - added last when `package.json` has the script ("a package.json with the script adds the gate last")
    - not added without the script, without a package.json, or without jq (fails open)
    - not added in claude-review mode
    - not duplicated when the manifest already lists it ("a gate the manifest already lists is not added twice")
  - `tests/gates.test.sh`: bin/gates prints, passes a failed resolution through, and runs.
- **Company coupling:**
  - Refine `manifest.yaml` schema and the marketplace name `refine-harness`.
  - The env var `REFINE_MANIFEST`.
  - Hard-coded `pnpm run check:translations-current` (a happy-next frontend convention).
  - Rails gate commands appear only in fixtures.
  - Kinds (app/engine/gem/infra…) are Refine's taxonomy.
- **Generic form:**
  ```yaml
  # harness.yaml
  repos:
    - name: my-api
      kind: app
      gates: [...] # optional, replaces the kind default
      deprecated: false
  gates:
    defaults: # per kind
      app:
        - 'bin/rspec'
        - 'bin/rubocop'
    derived: # gates detected from the working copy
      - when: { file: package.json, jq: '.scripts["check:translations-current"] | strings' }
        command: 'pnpm run check:translations-current'
  config:
    locate: ['$HARNESS_CONFIG', '<repo>/harness.yaml', '<marketplace>/harness.yaml']
  repo_identity: origin-basename # or: dirname, or an explicit --repo
  ```
  - Operation `gates.resolve(working_copy) → {gates: [string], source: "repo"|"kind"}`, or an error `{reason: unlisted|deprecated|no_gates|no_config}`.
  - No adapter is needed: it is a pure config lookup.

### Gate resolution: review-check opt-in (gates-resolve --claude-review)

- **Source:** `plugins/core/scripts/gates-resolve`. Tests: `tests/gates-resolve.test.sh` (section "the Claude review opt-in").
- **Invocation:** `gates-resolve --claude-review [--repo NAME] [--manifest PATH] [DIR]`. The `pr-review` skill (step 1.3) calls it to decide whether to pass `--no-verdict` to `claude-review-record`.
- **Behavior:**
  - Manifest location and repository naming work as in gates mode.
  - Ruby prints `required` if the entry exists and has `claude_review == true` (strictly boolean true), else `not required`.
  - An unlisted repository is `not required` and exits 0, not 1. The deprecated check is skipped.
  - No translation line is appended.
- **Inputs:** the manifest key `repos[].claude_review`.
- **Outputs:** stdout `required` or `not required`, exit 0. Manifest-not-found, YAML and toolchain errors behave as in gates mode.
- **Edge cases covered:**
  - opted in → `required`
  - key absent → `not required`
  - unlisted → `not required`
  - with a package.json carrying the script → still only `not required` ("the claude review mode gets no translation line")
- **Company coupling:** the key name `claude_review` and the ADR-0010 workflow.
- **Generic form:** `repos[].review_gate: true` (or `review.required: true` per repo). Operation `config.repo_flag(name, "review_gate") → bool`.

### Gate run with finish record, time limit and per-working-copy exclusive lock (gate-run, run mode)

- **Source:** `plugins/core/scripts/gate-run`. Tests: `plugins/core/tests/gate-run.test.sh`.
- **Invocation:** `gate-run [--timeout SECONDS] [--exclusive] NAME -- COMMAND [ARG...]`. Called by:
  - the `verify` agent, one call per gate;
  - the `implement` skill (`gate-run --exclusive` for test runs; example `gate-run --exclusive rspec -- bundle exec rspec`);
  - `finish-pr` through verify.
  - Long gates are started in the background, and the first line gives the record path.
- **Behavior:**
  1. Validate the arguments:
     - `--timeout` must be a whole number with no leading zero (`whole`: rejects empty, non-digits, `0*`). Default 3600.
     - The form must be `NAME -- CMD…` with at least one command word.
     - NAME matches `[A-Za-z0-9._-]+`.
     - Anything else → exit 2 with usage.
  2. State folder: `${GATE_RUN_DIR:-${TMPDIR:-/tmp}/refine-gate-run}`, with `runs/` and `locks/` created.
     - Run id: `$state/runs/<NAME>.<YYYYmmddTHHMMSS>.<PID-of-gate-run>`.
     - Files per run: `<id>.pid` (gate-run's PID, written at once), `<id>.log`, `<id>.exit` (the record), `<id>.group` (the command's process group id).
  3. The first stdout line, printed before any queueing: `gate-run: NAME · log <id>.log · record <id>.exit`.
  4. `--timeout` covers queueing plus running: `end = SECONDS + timeout`.
  5. Traps:
     - EXIT runs `release`: it removes the `.clearing` dir if this run held it, and deletes the lock only if the symlink points at this id AND the command's process group is gone.
     - HUP, INT and TERM run `on_signal n`: stop the command, then finish `stopped (signal n)`.
  6. `--exclusive`: the lock is keyed to the working copy.
     - root = `git rev-parse --show-toplevel`, else `pwd -P`.
     - Lock = `$state/locks/<cksum of root>`, a **symlink** whose target is the holder's run id.
     - Take it with `ln -s` (atomic) in a loop.
     - On contention, read the holder. If the holder is not `alive`, try `clear_stale`. `alive` means gate-run's PID (the id suffix) answers `kill -0`, OR its process group (from `.group`) answers `kill -0 -- -pgid`.
     - `clear_stale` takes a mkdir mutex `<lock>.clearing`, re-checks that the holder is unchanged and dead, removes the lock, then removes the mutex. This stops two waiters from deleting a lock a third run has just taken.
     - The first time it waits, it prints `gate-run: NAME queued behind <holder-basename>` once.
     - It polls every `GATE_RUN_POLL` seconds (default 5).
     - If `end` passes while queued, it finishes `timeout (queued)` (exit 124), lock not taken.
  7. Prints `gate-run: NAME started`.
  8. Redirects its own stderr to the log. Enables job control (`set -m`) so the command gets its own process group.
  9. Launches the command:
     - `sh -c 'printf "%s\n" "$$" > <id>.group && exec "$@"' <id>.group CMD…`, with stdout and stderr to the log.
     - stdin is `/dev/null` and fd 3 is closed, so no caller pipe is held open by orphans.
     - The group file is written before exec, so a lock stays held while the command runs even if gate-run is SIGKILLed.
  10. Polls `kill -0 pid` until exit or `end`. On timeout, `stop_command` sends TERM to the group, waits 2s, sends KILL to the group, reaps it, then finishes `timeout`.
  11. Exit status: `wait` gives the code. Above 128 it finishes `died (signal code-128)`, else `exited code`.
  12. `finish` writes the outcome atomically (`<id>.exit.tmp`, then `mv`), prints `gate-run: NAME <outcome>`, and exits with the mapped code.
  13. A child the command left running (backgrounded) keeps the lock. The next run clears it once the group is gone.
- **Inputs:**
  - Env: `GATE_RUN_DIR`, `GATE_RUN_POLL`, `TMPDIR`.
  - Tools: git (for the lock root), `cksum`, `ln`, `readlink`, `kill`.
  - The command is arbitrary.
- **Outputs:**
  - Stdout lines: start line, optional `queued behind`, `started`, final `gate-run: NAME <outcome>`.
  - Outcome vocabulary: `exited <n>` | `died (signal <n>)` | `stopped (signal <n>)` | `timeout` | `timeout (queued)`.
  - Exit codes: the command's own; 124 timeout or queued timeout; 128+n for died or stopped; 2 for bad arguments.
  - Files: run artifacts under `runs/`, the lock symlink under `locks/`.
  - Record format: one line holding the outcome text.
- **Edge cases covered** (`gate-run.test.sh`):
  - Outcomes:
    - pass → exit 0, record `exited 0`, output in the log
    - `exit 3` → exit 3, record `exited 3`
    - `kill -9 $$` → exit 137, `died (signal 9)`, recorded
    - nonexistent command → exit 127 `exited 127` ("a command that does not exist is a failed run, not a hang")
  - Timeouts:
    - `--timeout 1` on a long sleep → 124 `timeout`, recorded, and the command and its children are killed (checked with pgrep)
  - Two runs of the same name get distinct records and logs.
  - Exclusive locking:
    - a second exclusive run queues behind the first, with strict start/end ordering, and prints `second queued behind first.`; all locks released afterwards
    - a queued run prints its record line before `started` ("a queued run names its record before it starts")
    - a queued run that never gets the lock → 124 `timeout (queued)`
    - a holder SIGTERMed → exit 143, `holder stopped (signal 15)`, command ended
    - another working copy does not wait
    - a subfolder of a git repo shares the repo-root lock ("a run in a subfolder queues behind its repository's run")
    - a SIGKILLed holder whose command still runs keeps the lock; `--await` on it reports the surviving process group with exit 125; once the group dies the lock clears and the next run passes
    - a command that backgrounds a child and exits 0 keeps the lock until the child ends ("a run whose command left a child running keeps the lock", "the lock clears once that child has ended")
    - without `--exclusive`, no lock file is created
  - Arguments:
    - missing `--` → 2
    - NAME with a space → 2
    - `--timeout soon` → 2
    - `--timeout 08` → 2
    - `--await` on an unknown record → 2 `no run started`
- **Company coupling:** essentially none. The state dir name `refine-gate-run` and the comments mention `parallel_rspec`.
- **Generic form:**
  ```yaml
  gate_runner:
    state_dir: '${TMPDIR}/harness-gate-run'
    poll_seconds: 5
    default_timeout_seconds: 3600
    lock_scope: repo_root # exclusive key = hash of the git toplevel
    stop_grace_seconds: 2
  gates:
    defaults:
      app:
        - { name: rspec, run: 'bin/rspec', exclusive: true, timeout: 3600 }
  ```
  - Commands: `harness gate run NAME [--exclusive] [--timeout] -- CMD` and `harness gate await RECORD|RUN_ID [--for N]`.
  - The record is a one-line outcome. The same outcome-to-exit mapping is kept so an agent decides on the last line.
  - Gates gain structured fields (`name`, `exclusive`, `timeout`) where today `exclusive` is chosen by the agent: "a gate that runs tests".

### Await the outcome of a background gate run (gate-run --await)

- **Source:** `plugins/core/scripts/gate-run` (the `await` function). Tests: `plugins/core/tests/gate-run.test.sh` ("reading a run another call started").
- **Invocation:** `gate-run --await RECORD [--for SECONDS]`. RECORD is either a path, or a bare run id (as printed in a `queued behind` line, with or without `.exit`), resolved to `$state/runs/<id>.exit`. `--for` must be exactly the third and fourth arguments and a whole number; default 540s, so the call ends inside one tool-call budget. Used by verify and implement after a background start; agents are told never to write their own wait loop.
- **Behavior:**
  - The run must have a `<run>.pid` file, else exit 2 `no run started`.
  - Loop until the record exists:
    - If gate-run's PID (the id suffix) is dead and there is still no record, the run ended without a record. If its process group still lives, print `ended without a record, and its command still runs as process group <pgid>`, else `ended without a record`. Exit 125.
    - If the limit passed: `still running after Ns`, exit 75.
    - Else sleep `GATE_RUN_POLL`.
  - Once the record exists: print `gate-run: <outcome>` and exit with the mapped code (exited n → n, timeout* → 124, signal n → 128+n, else 125).
  - Repeated calls are idempotent and never extend the run's own timeout.
- **Inputs:** state files (`.pid`, `.exit`, `.group`); `GATE_RUN_DIR`, `GATE_RUN_POLL`.
- **Outputs:** last line is one of the outcome, `still running after Ns`, or `ended without a record[...]`. Exit: the run's code, 75 still running, 125 no record, 2 bad arguments.
- **Edge cases covered:**
  - `--for 1` on a 3s run → 75 ("an await that ends first says the run still runs")
  - a later await returns the run's exit 4 ("an await exits as the run did")
  - a bare run id without `.exit` works ("an await takes the run id a queued line names")
  - gate-run and its group both SIGKILLed → 125 `ended without a record` ("an await notices a run that ended without a record")
  - orphaned group alive → 125 with the pgid
  - unknown record → 2
- **Company coupling:** none.
- **Generic form:** as above. The operation `gate.await(run_id, max_seconds) → {state: done|running|lost, outcome, exit_code, orphan_pgid?}`.

### List unresolved review threads of the branch's pull request (pr-threads list)

- **Source:** `plugins/core/scripts/pr-threads`, plus `plugins/core/hooks/lib.sh` (`pull_request_snapshot`, `tracked_snapshot`, `have`). Tests: `plugins/core/tests/pr-threads.test.sh`.
- **Invocation:** `pr-threads list [--branch NAME]`. Called by agents per `references/pull-requests.md`. The Stop hook `hooks/check-pr-current.sh` prints the exact `pr-threads list --branch <head>` and `resolve`/`reply` commands when threads are owed. `-h/--help` prints the header comment as usage.
- **Behavior:**
  1. Source lib.sh. If that fails: exit 2 `Reinstall the refine-core plugin`.
  2. Require gh, jq and git, else exit 2.
  3. Choose the branch:
     - With `--branch`, call `pull_request_snapshot NAME` as named.
     - Else take the current branch (`git branch --show-current`); empty → exit 2 `no branch checked out`.
     - The current branch goes through `tracked_snapshot`: if it has no PR, ends in `-<digits>` and does not contain `-onto-`, retry with the suffix stripped. This is the second-worktree convention: `feature/x-2` pushes to `feature/x`.
  4. `pull_request_snapshot` sends one GraphQL query through `gh api graphql`, using gh's `{owner}`/`{repo}` placeholders for the current directory's repo:
     ```graphql
     repository(owner,name){
       defaultBranchRef{name}
       pullRequests(headRefName:$head, first:50, orderBy:{CREATED_AT DESC}){
         pageInfo{hasNextPage}
         nodes{
           number url state isDraft isCrossRepository baseRefName headRefOid createdAt lastEditedAt mergedAt
           commits(last:1){committedDate}
           comments(last:100){body viewerDidAuthor}
           reviewThreads(first:100){ nodes{ id isResolved isOutdated path line
             comments(last:1){ totalCount nodes{ author{login} createdAt body url } } } }
         }
       }
     }
     ```
     jq then normalises the result:
     - PR = the newest same-repository request (`isCrossRepository == false`). If none is found and `hasNextPage` is set, it is an error ("truncated" → unreadable), so 50 fork PRs are never mistaken for "no PR".
     - Each thread's `path` is stripped of control characters and capped at 200 characters.
     - A `url` not matching `^https://github\.com/[A-Za-z0-9_./#-]+$` becomes "".
     - `answer` reads the newest comment: `fixed` if it holds `<!-- refine-thread: fixed -->`, `open` if `<!-- refine-thread: open -->`, else `none`.
     - Also `finish` = the newest viewer-authored PR comment starting `<!-- finish-pr -->`. Its verdict is ready, blocked or unknown, read from the heading `## 🏁 Finish PR — ✅/🚧`, plus a `Head \`sha\``capture.`pr-threads` itself does not use it.
     - Snapshot JSON: `{default, pr: null|{number,url,state,isDraft,baseRefName,headRefOid,createdAt,lastEditedAt,mergedAt,headCommittedAt,finish,threads:[{id,isResolved,isOutdated,path,line,url,comments,latestAuthor,latestAt,answer}]}, head}`.
  5. Snapshot failure → exit 1 `GitHub could not be read`. `.pr == null` → exit 1 `branch B has no pull request`.
  6. Print `Pull request #N URL`, then one line per unresolved thread: `<state>  <id>  <path>:<line|outdated>  <url>`, joined by two spaces. State is `unanswered` (answer none), `unresolved` (answer fixed but still open) or `waiting` (answer open). Resolved threads are omitted.
- **Inputs:** gh (authenticated), jq, git; the current directory's repository.
- **Outputs:** the text above. Exit 0; 1 no PR or unreadable; 2 arguments or toolchain.
- **Edge cases covered** (`pr-threads.test.sh`):
  - Output:
    - header names the PR
    - T1 with no marker → `unanswered  T1  app.rb:3  url`
    - T2 with the fixed marker → `unresolved`
    - T3 with the open marker and `line: null` → `waiting  T3  app.rb:outdated`
    - resolved T4 is not listed
  - Branch choice:
    - default head is the current branch (`-F head=feature/hap-1-x`)
    - `--branch` overrides it
    - current branch `feature/hap-1-x-2` with no PR falls back to `feature/hap-1-x`
    - a named `-2` branch is not stripped
  - Failures:
    - no PR → 1
    - empty or unreadable response → 1 `could not be read`
    - only fork PRs with `hasNextPage` true → 1 `could not be read`
    - only fork PRs with no more pages → 1 `has no pull request`
- **Company coupling:**
  - GitHub GraphQL.
  - The marker string `refine-thread`.
  - The worktree `-N` suffix convention and the `-onto-` exception, both from Refine's Jira rule.
  - The `finish-pr` comment marker lives in the shared snapshot.
- **Generic form:**
  - `forge.pr_get({branch}) → {number,url,state,head_sha,base,threads:[{id,resolved,outdated,path,line,url,last_comment:{author,at,body}}]}`.
  - `forge.pr_threads({pr}) → [...]`.
  - The harness classifies threads from a marker in the last comment body.
  ```yaml
  review_threads:
    reply_marker: '<!-- harness-thread: {state} -->' # state ∈ open|fixed
  branches:
    worktree_suffix: '-\d+$' # stripped when no PR is found
    worktree_suffix_exempt: ['-onto-']
  ```

### Reply to a review thread, leaving it open (pr-threads reply)

- **Source:** `plugins/core/scripts/pr-threads`. Tests: `plugins/core/tests/pr-threads.test.sh`.
- **Invocation:** `pr-threads reply THREAD_ID --body-file FILE`. Used by agents for a question back or a disagreement. It is the one sanctioned writer of thread replies, so the Stop hook can trust the markers.
- **Behavior:**
  - THREAD_ID is required.
  - `--body-file` must exist (else exit 2 `no file`), be non-blank after stripping whitespace (else exit 2 `is empty`), and is required for reply (else exit 2 `reply needs --body-file`).
  - It posts `body + "\n\n<!-- refine-thread: open -->"` with the GraphQL mutation `addPullRequestReviewThreadReply(input:{pullRequestReviewThreadId,body}){comment{url}}`.
  - It prints the comment URL. Empty output or a gh failure → exit 3 `GitHub refused the reply to ID`.
  - It does not resolve the thread.
- **Inputs:** gh, jq, git; the body file.
- **Outputs:** stdout is the comment URL. Exit 0; 2 arguments; 3 write refused.
- **Edge cases covered:**
  - a reply posts and prints `discussion_r9`
  - it carries the open marker
  - no `resolveReviewThread` call ("a reply leaves the thread open")
  - reply without a body → 2
  - empty body file → 2
  - missing thread id → 2
  - unknown command → 2
  - `--help` → 0
  - no gh → 2
- **Company coupling:** GitHub GraphQL; the marker text.
- **Generic form:** `forge.pr_reply({thread_id, body}) → {url}`. The harness appends the configured marker with state `open`.

### Resolve a review thread, optionally replying first (pr-threads resolve)

- **Source:** `plugins/core/scripts/pr-threads`. Tests: `plugins/core/tests/pr-threads.test.sh`.
- **Invocation:** `pr-threads resolve THREAD_ID [--body-file FILE]`. Used for a finding the pushed commits fixed. Without FILE it only resolves a thread that was already answered.
- **Behavior:**
  1. If a body is given, post it with the marker `<!-- refine-thread: fixed -->`, exactly as reply does. A failure → exit 3, and no resolve is attempted.
  2. Then run the mutation `resolveReviewThread(input:{threadId}){thread{isResolved}}`. A result other than `true` → exit 3 `GitHub refused to resolve ID. Run \`pr-threads resolve ID\` again without --body-file` (the retry avoids a duplicate reply).
  3. Print `resolved ID`.
- **Outputs:** the URL (when replying), then `resolved ID`. Exit 0, 2 or 3.
- **Edge cases covered:**
  - resolve with a body: prints `resolved T1`, uses the fixed marker, and the reply is posted before the resolve (order asserted)
  - resolve without a body only resolves, with no reply call
  - reply refused → exit 3, no resolve call
  - resolve refused → exit 3, and the message names the retry command
- **Company coupling:** GitHub; the marker.
- **Generic form:** `forge.pr_reply` (marker state `fixed`) followed by `forge.pr_resolve({thread_id}) → {resolved: bool}`. On a resolve failure, report the retry without the body.

### Pull-request triage fact collector (pr-triage, document mode)

- **Source:** `plugins/core/scripts/pr-triage`. Tests: `plugins/core/tests/pr-triage.test.sh`, manifest fixture `tests/fixtures/check/valid/manifest.yaml`. Consumer: `skills/pr-triage/SKILL.md` plus `references/pr-triage-digest.md`.
- **Invocation:** `pr-triage [--repo OWNER/NAME] [--limit N] [--pr NUMBER]... [--out PATH] [--manifest PATH] [--facts] [DIR]`.
  - The `pr-triage` skill runs `pr-triage --out /tmp/pr-triage.json`. It scores readiness, writes a dated `/tmp/pr-triage-<date>.md` table and publishes to Slack.
  - It judges nothing: no score, category or verifier.
  - Jira facts are deliberately excluded. The skill fetches issues through refine-jira's `scripts/ticket`.
- **Behavior:**
  1. Arguments:
     - Flags needing a value: `--manifest --repo --limit --out --pr`. A missing value → 2 `X needs a value`.
     - `--pr` repeats and accumulates.
     - `--limit` must be digits, else 2. Default 500.
     - At most one DIR.
     - Unknown option → 2.
  2. DIR must be enterable, else 2. Ruby is required, else 2. gh is required unless `--facts`, else 2.
  3. Manifest lookup is the same as gates-resolve (`REFINE_MANIFEST`, clone, marketplace). Exit 1 if not found or missing.
  4. Name = basename of `--repo` if given, else derived from the origin URL as gates-resolve does, else the directory name.
  5. Ruby loads the manifest:
     - The entry must exist, else exit 1 `does not list repository`.
     - Builds `manifest` facts: `{name, group, kind, deprecated(bool), sentry (entry.sentry, as is), slack: null|{channel, pr_canvas, sentry_canvas}}`, the last taken from `groups[entry.group].slack`.
  6. Probe the repository with `gh repo view [--repo R] --json nameWithOwner,defaultBranchRef`. A failure or a missing slug or default branch → exit 1 with gh's stderr and `check gh auth status`.
  7. Run `gh api user` → `githubAccount`. A failure only adds a warning.
  8. Run `gh pr list --repo slug --state open --limit N --json additions,author,baseRefName,changedFiles,createdAt,deletions,headRefName,isDraft,mergeStateStatus,mergeable,number,reviewDecision,reviews,statusCheckRollup,title,updatedAt,url`.
     - `commits` is deliberately excluded, because its nested authors overrun the GraphQL node ceiling at a high limit.
     - A failure or a non-array → exit 1.
  9. `truncated = count >= limit`. If true, add the warning `read the first N… unknown rather than complete. Re-run with a higher --limit`.
  10. `--pr` filtering. A requested number not found gets a warning: `not among the first N… whether it is open is unknown` if truncated, else `#N is not an open pull request of slug`.
  11. Per request:
      - **Compare:** `gh api repos/slug/compare/<base>...<head>`. If unreadable or `files` is not an array, warn `#N: the commit distance is unknown and the size is the page's own count.`
      - **Files:** if compare failed, or `files.length >= 300` (GitHub's silent compare cap), fall back to `gh pr view N --repo slug --json files` for paths. If that fails too, warn `#N: the changed files could not be listed, so the areas are incomplete.`
      - **Size:** from compare (sum of additions and deletions, file count, `source: "compare"`, `filesTruncated: false`). Otherwise from the request's own counters (`source: "request"`, `filesTruncated` = compare was read but capped).
      - **lastPushedAt:** the maximum `commit.committer.date` over the compare commits (null when there is no compare).
      - **ahead/behind:** compare `ahead_by`/`behind_by` (null when there is no compare).
      - **base.kind:**
        - `epic` if the base starts with `epic/` (case-insensitive);
        - `sibling` if another open PR has the base as its head (`siblingRequest` = that number; a self-reference is excluded);
        - `default` if the base equals the default branch;
        - else `other`.
      - **checks:**
        - Rerun dedupe: keep only the newest entry per `(workflowName, name||context)`. The stamp is the first non-empty value of completedAt, startedAt, createdAt that does not start with `0001-` (gh's zero time = unfinished). An unstamped entry loses to a stamped one; ties go to the later entry.
        - Then classify `conclusion||state` (uppercased):
          - empty or in `EXPECTED IN_PROGRESS PENDING QUEUED REQUESTED WAITING` → pending;
          - in `ACTION_REQUIRED CANCELLED ERROR FAILURE STALE STARTUP_FAILURE TIMED_OUT` → failing;
          - anything else counts as success.
        - Output `{failing:[names], pending:[names], successCount, total}`.
      - **reviews:** the newest per author among `APPROVED CHANGES_REQUESTED COMMENTED DISMISSED`, sorted by submittedAt, as `{author,state,submittedAt}`. `reviewDecision` is carried separately and outranks it.
      - **areas:** the first two path segments, or the whole path for a root file, deduplicated and sorted.
      - **issue:** the first `[A-Z][A-Z0-9]+-\d+` token of the uppercased title, else null.
  12. Emit pretty JSON to stdout, or to `--out` (then stderr says `✓ Wrote the document to PATH.`).
- **Inputs:** gh (authenticated), ruby, git; the manifest (`repos[].sentry`, `groups.*.slack.{channel,pr_canvas,sentry_canvas}`); `REFINE_MANIFEST`, `CLAUDE_CONFIG_DIR`, `HOME`.
- **Outputs:** the JSON document:
  ```json
  {
    "generatedAt": "ISO8601Z",
    "githubAccount": "login|null",
    "repository": "owner/name",
    "defaultBranch": "develop",
    "manifest": { "name": "", "group": "", "kind": "", "deprecated": false, "sentry": { "organisation": "", "project": "" }, "slack": { "channel": "", "pr_canvas": "", "sentry_canvas": null } },
    "requestLimit": 500,
    "truncated": false,
    "warnings": ["..."],
    "pullRequests": [
      {
        "number": 1,
        "title": "",
        "url": "",
        "author": "login",
        "headRefName": "",
        "base": { "branch": "", "kind": "default|sibling|epic|other", "siblingRequest": null },
        "isDraft": false,
        "mergeable": "MERGEABLE",
        "mergeStateStatus": "CLEAN",
        "reviewDecision": "APPROVED|null",
        "reviews": [{ "author": "", "state": "", "submittedAt": "" }],
        "checks": { "failing": [], "pending": [], "successCount": 0, "total": 0 },
        "ahead": 3,
        "behind": 7,
        "lastPushedAt": "",
        "size": { "additions": 0, "deletions": 0, "files": 0, "filesTruncated": false, "source": "compare|request" },
        "areas": ["app/models", "Gemfile.lock"],
        "issue": "HAP-1|null",
        "createdAt": "",
        "updatedAt": ""
      }
    ]
  }
  ```
  Exit 0 on success, including degraded rows; 1 manifest or GitHub unreachable; 2 toolchain or arguments.
- **Edge cases covered** (`pr-triage.test.sh`):
  - Arguments and toolchain:
    - `--help` → 0
    - unknown option → 2
    - `--limit` with no value → 2
    - no gh → 2 `gh is required`
    - no ruby → 2
  - Document facts:
    - repository and account named
    - base kind `default`; base kind `sibling` with `siblingRequest: 1`
    - failing check listed; `STALE` counts as failing
    - a CANCELLED run with no newer run is failing (`deploy-cancelled`)
    - a cancelled run superseded by a newer success is not failing (`lint-rerun` absent)
    - a rerun in progress with completedAt `0001-…` beats the cancelled run it replaced and shows as pending (`lint-pending`)
    - no conclusion → pending (`packwerk`)
    - size source compare
    - `lastPushedAt` = the newest compare commit
    - `behind: 7`
    - areas `app/models`, `db/migrate`, and the root file `Gemfile.lock`
    - issue `HAP-1` from the title, or null
  - Flags:
    - `--out` writes the file
    - `--limit 2` with 2 PRs → `truncated: true` plus the warning
    - `--pr 1` includes only #1
    - `--pr 9` → warning `#9 is not an open pull request`
  - GitHub out of reach:
    - gh unauthenticated → 1 `gh auth status`
    - `api user` failing → warning, exit 0
    - compare and `pr view` failing → `source: "request"` plus the `#1: the commit distance is unknown` warning
- **Company coupling:**
  - The manifest schema: groups, Slack canvases per group, Sentry per repo.
  - The issue-key regex assumes Jira-style `KEY-N`.
  - The `epic/` branch prefix.
  - `REFINE_MANIFEST` and the marketplace path.
  - GitHub-specific (gh CLI, compare API, the 300-file cap, statusCheckRollup semantics).
- **Generic form:**
  ```yaml
  triage:
    request_limit: 500
    base_kinds:
      epic_prefixes: ['epic/']
    issue_key_pattern: '\b([A-Z][A-Z0-9]+)-(\d+)\b' # tracker.key_pattern
    area_depth: 2
    checks:
      failing:
        - ACTION_REQUIRED
        - CANCELLED
        - ERROR
        - FAILURE
        - STALE
        - STARTUP_FAILURE
        - TIMED_OUT
      pending:
        - EXPECTED
        - IN_PROGRESS
        - PENDING
        - QUEUED
        - REQUESTED
        - WAITING
      dedupe_reruns: true
  repos:
    - name: x
      notify:
        channel: C123
        canvases: { pr: F1 }
      errors:
        project: x # generic replacement for sentry
  ```
  - Adapter operations:
    - `forge.repo_get → {slug, default_branch}`
    - `forge.whoami → {login}`
    - `forge.pr_list({state:open, limit}) → [pr]`
    - `forge.compare({base, head}) → {ahead, behind, files:[{path,additions,deletions}], commits:[{committed_at}], files_capped:bool}`
    - `forge.pr_files({pr}) → [path]`
    - `forge.checks({pr}) → [{workflow,name,conclusion,started_at,completed_at}]`
  - The collector stays judgement-free; scoring lives in the skill.

### Manifest facts only (pr-triage --facts)

- **Source:** `plugins/core/scripts/pr-triage`. Tests: `plugins/core/tests/pr-triage.test.sh` ("the manifest facts").
- **Invocation:** `pr-triage --facts [--manifest PATH] [DIR]`. Called by the `sentry-triage` skill to get the Sentry project and the Slack channel and canvases of the working copy. gh is not required.
- **Behavior:** manifest lookup and repository naming as above. Prints `{"manifest": {name, group, kind, deprecated, sentry, slack}}` and makes no GitHub call. Honours `--out`.
- **Outputs:** JSON. Exit 0; 1 unlisted repository or missing manifest; 2 toolchain (ruby).
- **Edge cases covered:**
  - prints `"kind": "app"`
  - prints the sentry `"project": "happy-app-backend"`
  - prints the group Slack `"channel": "C0EXAMPLE1"`
  - an uncreated canvas → `"sentry_canvas": null`
  - unlisted repository → 1
  - manifest path that does not exist → 1
- **Company coupling:** Sentry and Slack keys in the Refine manifest.
- **Generic form:** `harness config repo [--json]`: print the resolved repo entry merged with group-level settings (notify channel, canvases, error-tracker project). It is a pure config read with no adapter.

### Record a commit-pinned AI review and its verdict status (claude-review-record)

- **Source:** `plugins/core/scripts/claude-review-record`. Tests: `plugins/core/tests/claude-review-record.test.sh`. Reference: `plugins/core/references/claude-review.md` (ADR-0010).
- **Invocation:** `claude-review-record --pr N --sha <40-hex> --verdict pass|fail --body FILE [--comments FILE] [--repo OWNER/NAME] [--no-verdict]`.
  - Called only by the `pr-review` skill (step 6), with `--sha "$(git rev-parse HEAD)"`. The skill forbids posting a review via gh directly.
  - `--no-verdict` is passed when `gates-resolve --claude-review` says `not required`.
- **Behavior:**
  1. Validate:
     - gh, jq and git present (else 2 `X is required`);
     - `--pr` numeric;
     - `--sha` matches `^[0-9a-f]{40}$`;
     - verdict is pass or fail;
     - the body file exists;
     - `--comments` exists and is a JSON array.
     - All of these → exit 2.
     - Repository defaults to `gh repo view --json nameWithOwner`; a failure → 2.
  2. Preconditions. Each exits 1 and writes nothing:
     - Some `git remote -v` URL, lowercased with `.git` stripped, ends in `[:/]<repo lowercased>`. Else `no remote of this working copy is R … Nothing posted.`
     - The PR (`gh api repos/R/pulls/N`) has state `open`. A read failure exits 3.
     - The PR `head.sha == --sha`. Else `head … moved to <short> while the review read <short>`.
     - Local `HEAD == --sha`. Else the unpushed-commits message.
     - `git status --porcelain` is empty. Else the dirty-tree message.
  3. Inline comment split (only with `--comments`):
     - Fetch `gh api --paginate repos/R/pulls/N/files?per_page=100`, slurped. A failure → exit 3 `cannot read the files … Nothing posted.`, before any status write.
     - For each file's `patch`, compute the set of RIGHT-side line numbers. At an `@@` line, `n` = the `+c` start. Lines starting with `-` or `\` are skipped. Every other line (context or `+`) marks `n` covered, then `n++`.
     - A comment is inline iff `path` is a string, `line` is a number, and `covered[path][line]` holds. A file with no patch (binary or too large) covers nothing.
     - The others are rendered as markdown bullets ``- `path:line`: body`` (newlines indented), and the script prints `N comment(s) outside the diff went into the review text.`
  4. Review body (temp file, removed on EXIT):
     ```text
     <!-- claude-review <full sha> -->
     ## 🔍 Claude review of `<short>`

     <body file>
     [### Findings outside the diff + explanation + bullets]
     ```
  5. Payload: `{commit_id: sha, body, event: "COMMENT"}`, plus `comments: [{path,line,side:"RIGHT",body}]` only when non-empty.
  6. Unless `--no-verdict`: `POST repos/R/statuses/<sha>` with `state=pending`, `context=claude-review` and description `Claude review of <short> is being posted`. This withdraws any earlier verdict first. A failure → exit 3, nothing posted.
  7. `POST repos/R/pulls/N/reviews --input -`. On failure, if verdict mode, set the status to `error` (`The review of <short> was not posted`). If that also fails → exit 3 `…Set it by hand: the status may be stale`. Otherwise exit 3 `GitHub refused the review. The verdict on <short> is reset, so the check stays red.`
  8. Unless `--no-verdict`, set the status to `success` (`…passed`) or `failure` (`…found blocking problems`). A failure → exit 3 `The review posted, but GitHub refused the verdict … Run the script again.`
  9. Rerun the gate (verdict mode only). The gate workflow runs on `pull_request_target`, so it is not triggered by review events.
     - `latest_check`: `gh api repos/R/commits/<sha>/check-runs?per_page=100`, filter `name == "Claude review"`, take the newest by `started_at`, print `"<status> <conclusion>"`.
     - While its status is one of queued, in_progress, waiting, pending or requested, poll every `CLAUDE_REVIEW_RERUN_POLL` (default 5; a value below 1 or not a number falls back to 5) for up to `CLAUDE_REVIEW_RERUN_WAIT` (default 180; a negative or non-numeric value falls back to 180). It prints a waiting notice to stderr.
     - Still running after the wait → stderr notice that it cannot rerun and the verdict is recorded; no rerun.
     - Conclusion already equals the wanted value (success for pass, failure for fail) → `already shows X, no rerun needed.`
     - Otherwise `gh run list --repo R --workflow claude-review-gate.yaml --commit <sha> --json databaseId` takes the first id. None → `no "Claude review" run found for <short> yet. The check updates when it starts.` (stdout, not an error). Otherwise `gh run rerun ID`; a failure gives a stderr notice (`could not rerun… recorded as <state>… rerun it from the pull request`) and still exits 0.
  10. Final line: `review of <short> posted on pull request N, verdict pass|fail.` or `…, no verdict recorded.`
- **Inputs:**
  - gh (with repo statuses, pulls and actions permissions), jq, git;
  - the body file and the comments JSON (`[{path,line,body}]`);
  - env `CLAUDE_REVIEW_RERUN_WAIT`, `CLAUDE_REVIEW_RERUN_POLL`, `TMPDIR`.
- **Outputs:**
  - On GitHub: one PR review (event COMMENT) on the exact commit, with a marker first line, plus a commit status `claude-review`: pending, then success, failure or error.
  - Optionally a workflow rerun.
  - Exit 0 ok (including rerun problems, reported as notices); 1 preconditions; 2 arguments or toolchain; 3 GitHub refused a write or read.
- **Edge cases covered** (`claude-review-record.test.sh`):
  - A review that holds:
    - pass → success status with `context=claude-review` on the sha
    - payload `commit_id` = sha; first body line is the marker; second line is the heading with the short sha
    - inline comments in the same review with event COMMENT
    - order pending → review → success (asserted)
    - rerun called (`run rerun 4242`)
  - Rerun handling:
    - failed rerun on pass → `recorded as success` (exit 0); on fail → `recorded as failure`
    - no run yet → `no "Claude review" run found … updates when it starts`, not reported as a failure
    - check already success with verdict pass → `no rerun needed`, no rerun call
    - check success but verdict fail → the rerun is still tried
    - check in progress for 2 polls → waited (at least 3 check-runs calls), then rerun
    - check never ends, with WAIT=2 → `still running after 2s`, no rerun
    - POLL=0 falls back and the wait still ends
    - `--no-verdict` → no rerun and no status write, `no verdict recorded`
    - fail → `state=failure`, and the review is still posted
  - Comments outside the diff:
    - comments at app.rb:3 (in hunk), app.rb:9 (past the hunk) and lib/untouched.rb:2 (file not in the PR) → only app.rb:3 stays inline; the other two go under `### Findings outside the diff`; `2 comment(s) outside the diff`; the verdict is still recorded
    - added and context lines 1, 2, 4 and 5 are all inline (the removed line has no RIGHT number)
    - line 6, past the hunk end → the payload has no `comments` key at all
    - a file with no `patch` → nothing inline
    - files list unreadable → exit 3 and no POST at all (no status reset)
    - no `--comments` → no files call
  - A review that must not post:
    - PR head moved → 1, no POST
    - closed PR → 1
    - an extra local commit → 1 `unpushed commits`, no POST
    - an untracked file → 1 `uncommitted changes`
  - GitHub refusals:
    - review refused → 3 `reset`, status `error`
    - pending refused → 3 `Nothing posted`, no review call
    - final verdict refused → 3 `refused the verdict`
    - review and error-status both refused → 3 `may be stale`
  - Remote matching:
    - remote of another repository → 1 `is not the code`
    - remote `https://github.com/O/R.git` matches repo `o/r` (case and scheme insensitive)
  - Arguments:
    - short sha → 2
    - verdict `maybe` → 2
    - no jq → 2
- **Company coupling:**
  - GitHub reviews, statuses, check-runs and Actions reruns.
  - The literal context `claude-review`, the check name "Claude review" and the workflow filename `claude-review-gate.yaml`.
  - The marker `<!-- claude-review SHA -->` and the emoji heading.
  - The ADR-0010 policy.
- **Generic form:**
  ```yaml
  review_gate:
    enabled_per_repo: true # repos[].review_gate
    status_context: 'ai-review'
    check_name: 'AI review'
    workflow_file: 'ai-review-gate.yaml'
    body_marker: '<!-- ai-review {sha} -->'
    heading: '## AI review of `{short_sha}`'
    rerun_wait_seconds: 180
    rerun_poll_seconds: 5
    preconditions: [remote_matches, pr_open, head_matches, local_head_matches, clean_tree]
  ```
  - Adapter operations:
    - `forge.pr_get({pr}) → {state, head_sha}`
    - `forge.pr_files({pr}) → [{path, patch}]`, or better `forge.pr_diff_lines({pr}) → {path: [right_lines]}`
    - `forge.review_post({pr, commit, body, event:"comment", comments:[{path,line,side,body}]}) → {id}`
    - `forge.status_set({sha, context, state: pending|success|failure|error, description})`
    - `forge.checks({sha, name}) → [{status, conclusion, started_at}]`
    - `forge.check_rerun({sha, workflow}) → {ok|no_run|failed}`
  - The diff-line coverage computation can live in the harness, so adapters only return raw patches.

### Required "Claude review" check workflow (claude-review-gate.yaml template)

- **Source:** `plugins/core/templates/claude-review-gate.yaml`. Tests: `tests/claude-review-gate.test.sh`, which extracts `jobs.gate.steps[0].run` with Ruby and runs it against a `gh` shim serving fixture JSON and applying the real `--jq` expressions. Related: `bin/scaffold` (copies the template to `.github/workflows/claude-review-gate.yaml` once, only when the repo has `claude_review: true` and the file is absent, and tells the user to mark "Claude review" as a required check), and `bin/check-gate-drift` with `tests/check-gate-drift.test.sh` (compares each opted-in repo's default-branch copy with the template byte for byte: `drift`/`missing`/`error`, exit 0/1/2).
- **Invocation:** a GitHub Actions workflow `name: Claude review gate`.
  - Trigger: `pull_request_target` only, with types opened, synchronize, reopened, ready_for_review, converted_to_draft, labeled and unlabeled. It runs the base branch's copy, so a PR cannot edit its own gate, and it never checks out PR code.
  - `concurrency: claude-review-gate-<PR>`, with no cancel-in-progress.
  - Permissions: `contents: read`, `pull-requests: write`, `statuses: write`.
  - Job `gate`, named `Claude review` (the required check name). It is skipped for drafts (`if: !draft`); a skipped required check counts as passing. ubuntu-latest, timeout 5 minutes, bash.
  - It is rerun by `claude-review-record`.
- **Behavior** (env: `GH_TOKEN`, `REPO`, `PR`, `ACTION`, `LABEL`, `SENDER`, `EVENT_HEAD`):
  1. Fetch the PR. Take head, short sha and author. `pass` and `fail` write to stdout or `::error`, and to `GITHUB_STEP_SUMMARY`, then exit 0 or 1. `can_write(login)`: the collaborator permission is admin, maintain or write.
  2. A draft passes with `draft pull request, not checked` (a belt-and-braces check beside the job `if`).
  3. Waiver via the label `claude-review-waived`:
     - On `unlabeled` of that label: POST status `claude-review-waiver=failure` `Waiver withdrawn` on the head. A failure fails the run.
     - If the PR currently carries the label:
       - On `labeled` of that label: if the head moved since the event (`EVENT_HEAD`), fail. If the sender can write, POST `claude-review-waiver=success` `Waived by <sender>` and pass. Otherwise print `does not count` and fall through.
       - Otherwise, a re-run or another event: read the newest `claude-review-waiver` status on the head created by `github-actions[bot]` (state, time, description), and the newest `labeled` event for that label from the issue events (time, actor). Pass with the stored description iff the state is success, a label event exists, the status time is not earlier than the label time, and the label actor can write. Else print `The waiver label does not cover <short>…`.
  4. Dependabot: if the author is `dependabot[bot]` and every PR commit's author login (or commit author name) is `dependabot[bot]`, pass. Otherwise print the names of the people who pushed and continue to the normal check.
  5. Reviewers: logins of PR reviews with state != DISMISSED, `commit_id == head`, and a body starting with `<!-- claude-review <head> -->`. None → fail `No Claude review covers the newest commit <short>. Run /refine-core:pr-review… or ask a maintainer for the claude-review-waived label.`
  6. Verdict: the first (newest) `claude-review` status on the head (state and creator). Not success → fail `…(verdict: <state|none>)`.
  7. The recorder must be among the reviewers (else fail `comes from X, who posted no review of it`) and must have write access (else fail `no write access`).
  8. Pass `Claude review of <short> passed`.
- **Inputs:** the GitHub API (pulls, reviews, commits/statuses, issues/events, pulls/commits, collaborators/permission); `github.token`.
- **Outputs:** the check conclusion; the step summary; waiver statuses written (`claude-review-waiver`).
- **Edge cases covered** (`tests/claude-review-gate.test.sh`):
  - Review and verdict:
    - no review → fail `No Claude review covers the newest commit abcdef0`
    - a review on the head plus success → pass
    - a review plus failure → `blocking problems`
    - a review with no status → `verdict: none`
    - a status with no review → fail
    - a review of an earlier commit → fail
    - a review on the head but with an old-sha marker → fail
    - a marker for the head but `commit_id` old → fail
    - reviewer and recorder `stranger` with read access → `no write access`
    - reviewer `stranger`, recorder `claude-dev` → `posted no review`
    - a DISMISSED review → fail
    - with several statuses, the newest `claude-review` wins (newest failure → fail; newest success among others → pass)
  - Draft and Dependabot:
    - draft → pass
    - Dependabot-only commits → pass `only Dependabot pushed`
    - a person pushed to a Dependabot PR → fail, naming `ada`
  - Waiver:
    - a writer labels it → pass `Waived by maintainer`, plus a POST status
    - a non-writer labels it → `does not count` → fail
    - synchronize with the label but no waiver status → `does not cover`
    - a waiver status on the commit plus a writer's label earlier → pass on rerun
    - a later label by a stranger → fail
    - a later label by a writer, newer than the status → fail (needs a fresh waiver)
    - head moved during labelling → `head moved`
    - a newer failure ("withdrawn") status beats an older success → fail
    - unlabeled → POST of the withdraw status
    - a waiver status created by a non-bot account → ignored, fail
  - Workflows:
    - no `claude-mention.yaml` workflow exists in the harness
    - the `on:` keys are exactly `[pull_request_target]`
    - no automatic `claude-review.yaml` workflow
- **Company coupling:**
  - GitHub Actions and `pull_request_target`.
  - Hard-coded names: label `claude-review-waived`, contexts `claude-review` and `claude-review-waiver`, the bot `github-actions[bot]`, `dependabot[bot]`.
  - The error text names the `/refine-core:pr-review` skill.
  - The marker format is shared with `claude-review-record`.
- **Generic form:**
  - A forge-neutral "review gate" evaluator, `harness review-gate check --pr N`. It takes the facts from the adapter and decides; a thin per-forge workflow calls it on PR events.
  - Adapter operations:
    - `forge.pr_get → {head_sha, draft, author, labels}`
    - `forge.reviews({pr}) → [{author, state, commit, body}]`
    - `forge.statuses({sha}) → [{context, state, creator, created_at, description}]` (newest first)
    - `forge.label_events({pr, label}) → [{actor, at}]`
    - `forge.pr_commits → [{author}]`
    - `forge.permission({login}) → admin|maintain|write|read|none`
    - `forge.status_set`
  - Config:
  ```yaml
  review_gate:
    waiver: { label: 'ai-review-waived', status_context: 'ai-review-waiver', trusted_writer: 'github-actions[bot]' }
    exempt_authors: ['dependabot[bot]'] # pass when only these authored commits
    writer_permissions: [admin, maintain, write]
    skip_drafts: true
    remedy_hint: 'Run /review-pr on this branch'
  ```
  - Also needed: `harness scaffold` copies the gate workflow when `review_gate` is enabled, and `harness check-gate-drift` compares deployed copies with the template through `forge.file_get({repo, path, ref: default})` and `forge.list_repos`.
