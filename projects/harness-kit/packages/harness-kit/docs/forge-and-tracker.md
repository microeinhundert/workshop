# Forge and tracker

Part of the [`@microeinhundert/harness-kit` documentation](../README.md); paths are relative to the package, `projects/harness-kit/packages/harness-kit/`.

**In short:** a **forge** (pull requests) and a **tracker** (issues) are ports a Policy reads through. The kit brings GitHub adapters, which run `gh`, and a Jira adapter, which calls Jira's REST API; any other adapter is an executable of the protocol. `harness-kit tracker` gives the agent the same tracker on the command line.

## The GitHub adapters run `gh` behind the Forge and Tracker ports

`Forge` and `Tracker` are the ports a Policy reads a forge and an issue tracker through: one method per operation of `spec.md` §4, named in camelCase, each taking and returning what the operation's protocol messages carry and failing with the protocol's failures, so an in-process adapter fails as an executable does and `not_found` stays `ExternalNotFound`. `@microeinhundert/harness-kit/github` provides both for a GitHub repository, through GitHub's CLI signed in as the user or with `GH_TOKEN`, on github.com or, with `host`, a GitHub Enterprise Server (each call `gh api … --hostname <host>`, and the issue URLs on that host); each layer needs a process spawner, such as `NodeServices.layer`.

- **`gitHubForge({host, repository, timeout, finishMarker})`** (`repository` an `Option`, none by default in the options) works on the repository its configuration names, else the one `gh repo view` infers for the working copy of each call (the `PolicyRoot` of the Policy, or the `folder` of the `ForgeTarget` a caller provides; cached per working copy for the process, one hook call), and a `ForgeTarget` with a `repository` (from `--repo`, `-R` or `GH_REPO` of the command being judged, or the URL a `gh pr create` printed) overrides both. A working copy `gh` cannot resolve fails every call with `ExternalSetupFailed`, which Policies read as no forge. It answers `pr_get` (by number or by head branch, with its review threads and the newest comment that carries the finish marker), `pr_list`, `pr_threads`, `pr_files`, `compare`, `pr_commits`, `repo_get`, `whoami` and `classify_command`, each one `gh api` call (GraphQL for pull requests and threads, REST for the rest), and more for what does not fit in one page: `pr_get` and `pr_threads` read every page of 100 review threads and of each thread's 100 comments, and `pr_get` reads older pages of 100 comments only until one carries the finish marker. `classify_command` reads a command line's words as `gh` does (`ghCommandKind`): `none`, `read`, `write`, `merge`, `approve` or `unreadable` (a GraphQL query or review event from a file, the input or a shell expansion), and whatever else it cannot read for sure counts as `write`. It reads short option clusters (`-iX PUT`, `-ab`), skips the values of text options, and reads an endpoint without its leading or trailing slash and its query. A review is `approve` on `pulls/<n>/reviews` and on `pulls/<n>/reviews/<id>/events` when its `event` is `APPROVE`, or cannot be read (a file, the input or a shell expansion); the number and the id may be digits or a shell expansion (`$PR`), for the merge path too.
- **`gitHubIssues({host, repository, timeout, statuses, mcpWriteTools})`** answers `capabilities`, `get_issue`, `get_comments` (every page of an issue's REST comments, each author named by login), `search`, `create_issue`, `update`, `transition` and `link`, plus `count`, `children`, `whoami` and `find_recent` (a title search of the repository's issues, each title compared again exactly); `rank`, `active_sprint` and `fields` fail with `ExternalUnsupported`, since GitHub Issues has no board. A key is an issue number (`12` or `#12`); a status is `Open`, `Closed` or the first configured status whose state and labels an issue has, and `transition` sets both; `link` knows two types, `parent` (a sub-issue) and `blocks` (an issue dependency: `from` blocks `to`), which `get_issue` reads back as links whose ids read `parent:<child>:<parent>` and `blocks:<blocker>:<blocked>`. `create_issue` with a `parent` checks the parent exists before it creates the issue, and a failure to link the new issue names it, so a retry links it instead of creating it again.
- **A failing `gh`** maps to the protocol's kinds by what it writes (`ghFailureKind`): `HTTP 404` and GraphQL's `Could not resolve to` are `not_found`, `401`/`403` `auth`, other `4xx` and GraphQL errors `invalid`, `5xx` and connection errors `network`; a `gh` that is missing, signed out (exit 4) or fails otherwise is `ExternalSetupFailed`, and one still running after the configured timeout is stopped with `ExternalTimedOut`. A field value goes on `gh`'s standard input as a JSON body (`--input -`), never unescaped on its command line.

The tests run the adapters on a scripted `gh`, a process spawner that answers each call from the test and records its arguments and standard input.

## The Jira tracker runs in process over Jira's REST API

`jiraTrackerLayer(config)` (`@microeinhundert/harness-kit/jira`) provides the `Tracker` port for a Jira Cloud site, on the `HttpClient` the caller provides (`FetchHttpClient.layer` on Node). It answers every operation of `spec.md` §4 and fails as an executable adapter would, with the protocol failures (`jira get_issue: not found: …`): 401 and 403 are `auth` and name the variables to check, 404 is `not_found`, 429, 5xx and an unreachable site are `network`, anything else `invalid`, with Jira's own messages; a call takes at most 30 seconds.

- **The configuration** (`JiraConfigSchema`) names the site, the environment variables of the account's email address and API token, field ids by the kit's names (`estimate`, `sprint`, overridden per project), link types and status words by the caller's names, and the MCP tools and command-line patterns `capabilities` reports as writes. The key pattern, page cap (500) and rank batch (50) default to Jira's own.
- **Credentials** are read once from the environment and go only into each request's `Authorization` header; without them every call fails with `ExternalSetupFailed` before any request.
- **Named fields** (`get_issue`'s `fields`) are read by the names the caller uses: a kit name (`estimate`, `sprint`) from the field id the configuration gives the issue's project, any other as a field id; they come back under the same names in `IssueDetails.fields`, `sprint` as `[{id, name, state}]` and `subtasks` as keys.
- **Rich text stays inside**: `get_issue` converts the description, and `get_comments` each comment, from Atlassian Document Format to Markdown, and `create_issue` and `update` convert Markdown back, so the core never reads ADF.
- **Paging** (`count`, `children`, `find_recent`) reads every page of `POST /rest/api/3/search/jql`, counts a key sent twice once, and stops on a page cursor Jira sends twice or leaves out, or at the page cap. `get_comments` reads `GET /rest/api/3/issue/{key}/comment` oldest first, 100 at a time by `startAt`, until the page reaches Jira's `total` or holds none, and fails at the page cap. `rank` sends batches of 50, each after the last issue of the batch before it.

Tests run the adapter against recorded Jira responses through an in-memory `HttpClient` that records every request; nothing reaches the network.

## The configuration chooses the forge and the tracker

`adapters` in the configuration (`AdapterEntrySchema`) names each adapter by name: an executable of the protocol, `{ "executable": "./bin/tracker", "timeoutMillis": 5000 }` (a path starting with `.` is relative to the configuration's folder; 10 seconds when no timeout is given), or, for `forge` and `tracker`, one of the kit's own, `{ "use": "github" | "jira", "options": { … } }`. The adapter named `forge` answers the `Forge` port and the one named `tracker` the `Tracker` port:

| Name      | `use: "github"`                                                                                                  | `use: "jira"`                    | `executable`                                    |
| --------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------- | ----------------------------------------------- |
| `forge`   | `gitHubForge`, options `{ repository?, host?, timeoutMillis?, finishMarker? }` (`github-options.ts`)             | refused                          | `externalForge` (`src/features/forge/api/`)     |
| `tracker` | `gitHubIssues`, options `{ repository, host?, timeoutMillis?, statuses?, mcpWriteTools? }` (`github-options.ts`) | Jira, options `JiraConfigSchema` | `externalTracker` (`src/features/tracker/api/`) |

- **Loading** decodes the options of each of the kit's own adapters once, refusing unknown keys, and refuses one under another name or for a contract it does not answer, as an invalid configuration. An extending configuration may add adapters but not change one of the configuration it extends, a built-in one included (the same `use` and options, or the same executable and timeout).
- **An executable adapter** (`externalAdapterCalls`) asks `capabilities` until it answers once per layer (a failed answer is not remembered) and runs every other operation only when they list it, failing one they do not list with `ExternalUnsupported` without running the executable (`listedCall`); a tracker's `count` pages through its `search` (`countBySearch`) when they do not list it or the executable answers it `unsupported`.
- **The layers** (`adapterLayer(adapters)`) provide `Forge`, `Tracker` and `ConfigAdapters` (the adapters themselves). A contract the configuration names no adapter for, or a Jira tracker whose environment cannot be read, gets a port whose every call fails with `ExternalSetupFailed` naming the problem (`forge repo_get: setup failed: no forge is configured; …`), so a Policy that reads it fails by its fail mode. The Jira tracker runs on the `HttpClient` of the context, else on `fetch`; the command line provides none, and tests provide an offline one (`SESSION_STATE_LAYER`).
- **Policies** get them from `PolicySource`, beside the other `ConstructorServices`: a constructor's rule reads `yield* Tracker` (`tracker-account`). The adapters are built into the caller's scope (`readyPolicies`), which the hook command, `explain` and `runHook` keep open until the Policies have run. Under `harness-kit explain` the tracker refuses every operation that changes it (`create_issue`, `update`, `transition`, `link`, `rank`) with `ExternalUnsupported` before anything runs, so explain stays without side effects; the forge has no operation that writes.
- **A command** that reads the tracker or the forge gets them from `configuredAdapterLayer(flag)`, the one way to obtain the configured adapters outside a hook: the configuration `--config` names, or the one at the repository root, loaded as a hook loads it, failing with its `ConfigFailure` when it cannot be used.
- **External Policies** are configured with the constructor `external`: `{ "use": "external", "id": "guard", "options": { "adapter": "guard", "events": ["PreToolUse"], "tools": ["Bash"], "agentTypes": […] } }` runs the executable adapter `guard` as `externalPolicy` does. It fails closed unless the entry opens it; an adapter that is not configured fails each call by that fail mode, naming it. One `decide` takes at most the option `timeoutMillis` (10 seconds when absent), or the adapter's own timeout when that is shorter, and the Policy's timeout follows from it with 2 seconds to stop the executable (`timeoutOf`), so a slow executable fails with `ExternalTimedOut` first.
- **`harness-kit config check`** checks every adapter: an executable's `capabilities` (read as a forge's or a tracker's when it is one), and for one of the kit's own its `capabilities` and the account it is signed in as (`whoami`), which proves its credentials.

## `harness-kit tracker` gives an agent the configured tracker

`harness-kit tracker <count|show|create|link|rank|transition>` reads and writes the issue tracker through the `Tracker` port, with Schema-checked arguments, printed reports and a script's exit codes: 0 when done, 1 when the tracker refused or its answer cannot be trusted, 2 for a usage error (the command's help on standard output, the error on standard error) or a failure on this machine (`ExternalSetupFailed`). Its failures are `CommandFailed`, which names its exit code; `failClosedTeardown` honours it, and no hook fails with it, so a hook still ends only with 0 or 2.

| Subcommand                                                                                | Calls                                                         | Prints                                                                                                                                                                                                                                               |
| ----------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `count QUERY`                                                                             | `count`                                                       | the number of matching issues; the query, in the tracker's own language, goes as given                                                                                                                                                               |
| `show KEY [--comments]`                                                                   | `get_issue`, `capabilities`; `get_comments` with `--comments` | `# KEY title`, a field table (URL, type, status with its category, assignee or `unassigned`, parent, links), the description; with `--comments` a `## Comments` section, `### author · YYYY-MM-DD` (the UTC date) and the text of each, oldest first |
| `create PROJECT TITLE [--type T] [--parent KEY] [--description MD] [--field name=value…]` | `find_recent`, `create_issue`                                 | the key alone on standard output, the report on standard error                                                                                                                                                                                       |
| `link FROM TO TYPE`                                                                       | `link`                                                        | `linked: FROM TYPE TO`, FROM standing in the relation to TO                                                                                                                                                                                          |
| `rank ANCHOR KEY…`                                                                        | `rank`                                                        | `ranked after ANCHOR: KEY…`; the adapter sends the batches it takes                                                                                                                                                                                  |
| `transition KEY STATUS`                                                                   | `transition`                                                  | `moved: KEY to "STATUS" (category)`, the status the issue then has by the tracker's own name; STATUS goes as given, and the adapter reads it as its status words (a GitHub status's name, Jira's configured words)                                   |

`create` never creates twice: a title that breaks the configured `titleRule` (`emojiPrefixMaxWords`: at most that many words after a leading emoji) is refused before any call; an issue of the project with exactly the title, created within `dedupeWindowMinutes` (60 by default), is printed instead; a search that fails creates nothing; and a create that fails is followed by a second search, which prints the issue the tracker stored anyway, or fails with the create's reason and "Never retry a create blind".

The command gets its tracker and settings (`TrackerSettingsSchema`) from `TrackerSource` for the configuration `--config` names: the adapter named `tracker` ([The configuration chooses the forge and the tracker](#the-configuration-chooses-the-forge-and-the-tracker)) and the configuration's `tracker` settings (`{ "titleRule": { "emojiPrefixMaxWords": 6 }, "dedupeWindowMinutes": 60 }`, from the nearest file of the `extend` chain that sets them). A configuration that cannot be used, or names no tracker, ends every subcommand with exit 2 before anything runs, naming the error and its fix. The tests run the command tree on a fake tracker that records its calls, with the exit code the teardown would choose.

## Where it lives

Paths are relative to `projects/harness-kit/packages/harness-kit/`.

| What                  | Where                                          |
| --------------------- | ---------------------------------------------- |
| The ports             | `src/features/forge/`, `src/features/tracker/` |
| The GitHub adapters   | `src/features/github/`                         |
| The Jira adapter      | `src/features/jira/`                           |
| `harness-kit tracker` | `src/app/cli/tracker-command.ts`               |

### Files named on this page

| Symbol                                | File                                                   |
| ------------------------------------- | ------------------------------------------------------ |
| `Forge`                               | `src/features/forge/model/forge.ts`                    |
| `Tracker`                             | `src/features/tracker/model/tracker.ts`                |
| —                                     | `src/features/forge/model/forge-operations.ts`         |
| —                                     | `src/features/tracker/model/tracker-operations.ts`     |
| `@microeinhundert/harness-kit/github` | `src/features/github/`                                 |
| `ghCommandKind`                       | `src/features/github/model/gh-command-kind.ts`         |
| `ghFailureKind`                       | `src/features/github/model/gh-failure-kind.ts`         |
| its tests                             | `tests/helpers/scripted-gh.ts`                         |
| `@microeinhundert/harness-kit/jira`   | `src/features/jira/lib/jira-tracker.ts`                |
| `JiraConfigSchema`                    | `src/features/jira/model/jira-config.ts`               |
| its tests                             | `tests/features/jira/lib/jira-tracker.test.ts`         |
| `subtasks`                            | `src/features/jira/model/jira-issue-details.ts`        |
| `get_comments`                        | `src/features/jira/model/adf-markdown.ts`              |
| `update`                              | `src/features/jira/model/markdown-adf.ts`              |
| its tests                             | `tests/helpers/jira-recordings.ts`                     |
| its tests                             | `tests/helpers/jira-http.ts`                           |
| `AdapterEntrySchema`                  | `src/features/config/model/harness-config.ts`          |
| —                                     | `src/features/config/model/config-adapters.ts`         |
| `externalAdapterCalls`                | `src/shared/api/external-adapter.ts`                   |
| `listedCall`                          | `src/shared/lib/operation-fallback.ts`                 |
| `adapterLayer(adapters)`              | `src/features/config/lib/adapter-layers.ts`            |
| its tests                             | `tests/helpers/stand-in-constructors.ts`               |
| `configuredAdapterLayer(flag)`        | `src/features/config/lib/configured-adapters.ts`       |
| `external`                            | `src/features/hook/lib/external-policy-constructor.ts` |
| `harness-kit tracker`                 | `src/app/cli/tracker-command.ts`                       |
| `CommandFailed`                       | `src/shared/model/command-failures.ts`                 |
| `create`                              | `src/features/tracker/lib/issue-create.ts`             |
| `emojiPrefixMaxWords`                 | `src/features/tracker/model/title-rule.ts`             |
| `TrackerSettingsSchema`               | `src/features/tracker/model/tracker-settings.ts`       |
| `TrackerSource`                       | `src/features/tracker/lib/tracker-source.ts`           |
| its tests                             | `tests/features/tracker/lib/tracker-source.test.ts`    |
| its tests                             | `tests/helpers/fake-tracker.ts`                        |
| its tests                             | `tests/helpers/tracker-run.ts`                         |
