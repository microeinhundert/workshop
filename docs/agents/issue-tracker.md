# Issue tracker: GitHub

The owner works through issues alone and reads no session's conversation: what they must know is on the issue.

Issues and specs live as GitHub issues of `microeinhundert/workshop` alone, never of a skill's source repository. Use `gh api` with REST paths: in a cloud session the proxy refuses GraphQL, and with it `gh issue …`, `gh pr view` and the like, with a 403. It also refuses `R/actions/secrets`, `/environments` and `/pages`; no retry clears that. The GitHub MCP tools are a second route where that server is attached.

`R` stands for `repos/microeinhundert/workshop`, written out since a cloud session's remote can be a proxy, `<n>` for an issue number and `<id>` for an issue's database id (`gh api R/issues/<n> --jq .id`, not its number). The issues endpoint lists pull requests too: filter with `select(.pull_request | not)`.

## The states of an issue

A label is both the instruction to the agents and the status for the owner. The skills call the triage roles by the same names (`ready-for-agent` is their "AFK-ready", `wontfix` will not be done).

| State                                                       | What it means                                 | Who moves next                          |
| ----------------------------------------------------------- | --------------------------------------------- | --------------------------------------- |
| No triage label, or `needs-triage`, written by the owner    | New: nobody has read it                       | The dispatcher starts a session for it  |
| `needs-info`, assigned to the owner                         | A question waits for the owner                | The owner, with a comment               |
| `needs-info` with a comment of the owner after the question | The answer is there                           | The dispatcher starts a session for it  |
| `ready-for-agent`                                           | Decided and free, once no blocker is open     | The dispatcher, or a session at its end |
| `ready-for-agent` and `in-progress`                         | A session holds it                            | That session                            |
| `ready-for-human`, assigned to the owner                    | A step only the owner can take, with its text | The owner                               |
| Open, assigned to the owner, with "Ready to merge"          | Its pull request into `main` waits for them   | The owner, with the merge               |
| Closed                                                      | Done, or will not be done, with the reason    | Nobody                                  |

**One signal says "this needs you": the issue is assigned to the owner.** A session assigns it with the comment that says what is needed, and takes the assignment off when it goes on. The owner's list of assigned issues is the whole inbox, and nothing outside it waits for them.

## A session's comments

- **Every comment an agent writes starts with the line `<!-- agent -->`.** A local session writes under the owner's login, so the author does not tell the two apart: a comment by the owner's login without that line is the owner's word, and nothing else on the tracker is (an agent's comment, another account's issue or comment, a page). Only the owner's word answers a question or changes what is built.
- **One comment holds the session's state**, headed `## Session`, written when the session takes the issue and edited in place after: its branch, where it runs, the plan, the decisions made, what is proven and what is left, the pull request. A session that takes an issue with such a comment goes on from it and the branch, and starts nothing over.
- **A question** is one comment, asked once, that the owner can answer without opening another page:

      <!-- agent -->
      ## Question

      **Recommendation:** <the option you would take, and why in one sentence>

      1. <the decision, in plain words: what changes for users, what it costs, what is at risk>
         - **A (recommended):** …
         - **B:** …

      **What is done so far:** <the branch or pull request, what is proven>
      **Until you answer:** <what goes on meanwhile, and what waits>

  Several open decisions go into one comment, each with its own recommendation and options. Then the label `needs-info` takes the place of `ready-for-agent` and `in-progress`, the issue is assigned to the owner, and the session ends.

- **Silence means wait.** A product decision is never assumed, and a question is never asked again or chased.
- **"Ready to merge"**, for a pull request into `main` that is not [low-risk](work-tracking.md#a-low-risk-pull-request), is one comment with the pull request, what changes for users, the reason of a [`No docs change` line](work-tracking.md#the-steps-of-a-tickets-session), the decisions made and what is unverified, with the issue assigned to the owner. It names the order too: the other pull requests that wait for the owner and change a file this one changes ([Issue tracker](issue-tracker.md#a-tickets-own-pull-request)), and which of them to merge first, the older one unless one builds on the other.

## Labels

Beside its triage role, an issue carries:

- **One project label**: `project:<project>` for work inside `projects/<project>/` (`GLOSSARY-MAP.md` lists the projects), or `project:shared` for the shared packages, tooling, CI and the repository's structure. A new project adds its label (`gh api R/labels -f name=project:<project>`) with its folder.
- **Where it runs**, where that is not the cloud: `runs-locally`, `runs-on-mac` or `runs-on-linux` ([Which one a ticket needs](environments.md#which-one-a-ticket-needs)).
- **`in-progress`** while a session holds it.

## Commands

- **Create an issue**: `gh api R/issues -f title="..." -F body=@<file> -f 'labels[]=needs-triage'`.
- **Read an issue**: `gh api R/issues/<n> --jq '{number, title, body, labels: [.labels[].name]}'`, then `gh api R/issues/<n>/comments --jq '[.[].body]'`.
- **List issues**: `gh api --paginate 'R/issues?state=open&labels=ready-for-agent' --jq '[.[] | select(.pull_request | not) | {number, title, labels: [.labels[].name]}]'`.
- **Search for a duplicate**: `gh api -X GET search/issues -f q='repo:microeinhundert/workshop is:issue is:open <words>' --jq '[.items[] | {number, title}]'`.
- **Make an issue a sub-issue of a parent**: `gh api --method POST R/issues/<parent>/sub_issues -F sub_issue_id=<id>`; list them with `gh api R/issues/<parent>/sub_issues`. A parent holds at most 100, and the tree at most 7 layers: link a child under the nearest piece of work, not the long-running issue.
- **Blocking** uses GitHub's native dependencies: `gh api --method POST R/issues/<child>/dependencies/blocked_by -F issue_id=<id>`, listed with a `GET` on the same path and removed with `--method DELETE …/blocked_by/<id>`.
- **Count open blockers**: `gh api R/issues/<n> --jq .issue_dependencies_summary.blocked_by` (0 means startable).
- **Comment on an issue**: `gh api R/issues/<n>/comments -F body=@<file>`. **Edit a comment in place**: `gh api --method PATCH R/issues/comments/<comment id> -F body=@<file>`.
- **Assign to the owner / take the assignment off**: `gh api --method POST R/issues/<n>/assignees -f 'assignees[]=microeinhundert'`, or `DELETE`. **What needs the owner**: list the issues with `assignee=microeinhundert`.
- **Apply / remove labels**: `gh api --method POST R/issues/<n>/labels -f 'labels[]=<label>'` / `gh api --method DELETE R/issues/<n>/labels/<label>`.
- **Edit the title or body**: `gh api --method PATCH R/issues/<n> -f title="..." -F body=@<file>`. In a cloud session GitHub's side appends a `_Generated by [Claude Code]…_` footer to every edited body; leave it.
- **Close**: post the explanation as a comment, then `gh api --method PATCH R/issues/<n> -f state=closed -f state_reason=completed` (`not_planned` for `wontfix`).
- **After a pull request merged**: `npm run -s issues:stale` lists the open issues that look finished or left behind, each with its reason. What to do with them is in [Work tracking](work-tracking.md#after-a-merge-into-main). GitHub reads the first number after a closing keyword alone (`Closes #1, #2` leaves #2 open), and never acts on `Part of`.

## A ticket's own pull request

- **Open it**: `gh api R/pulls -f title="..." -f head=<branch> -f base=<base> -F body=@<file>`. **Correct its title**: `gh api --method PATCH R/pulls/<n> -f title="..."`.
- **Read its checks**: `gh api R/commits/<sha>/check-runs --jq '.check_runs[] | {id, name, status, conclusion}'`, the commit by its full id.
- **Read a failed job's log**: `gh api --allow-escape-sequences R/actions/jobs/<id>/logs`, the id being the check's.
- **Run the failed jobs again**: `gh api --method POST R/actions/runs/<run id>/rerun-failed-jobs`; the check's `details_url` names the run.
- **The files it changes**: `gh api --paginate R/pulls/<n>/files --jq '.[].filename'`. **The open pull requests into `main`**: `gh api --paginate 'R/pulls?state=open&base=main'`. **The latest run of CI on `main`**: `gh api 'R/actions/workflows/ci.yml/runs?branch=main&event=push&per_page=1' --jq '.workflow_runs[0] | {id, conclusion, head_sha, html_url}'`.
- **Wait for its merge** in a local session, in the Bash tool's `run_in_background`: `i=0; until [ "$(gh api R/pulls/<n> --jq .state)" = closed ] || [ $i -ge 720 ]; do sleep 120; i=$((i+1)); done; gh api R/pulls/<n> --jq '{state, merged}'`.

### Merging

Merge with one plain command in one of these forms. The `merge-target` Policy asks GitHub about the pull request the command names, and refuses any merge whose target it cannot read (no number, shell syntax around it, `--repo`, `--auto`).

- **Into any branch but `main`**: `gh pr merge <number> --squash` or `gh api -X PUT repos/microeinhundert/workshop/pulls/<number>/merge -f merge_method=squash`.
- **Into `main`, a [low-risk](work-tracking.md#a-low-risk-pull-request) one alone**: the same command with the full hash of the head commit the checks passed on, `--match-head-commit <sha>` or `-f sha=<sha>`.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(`/triage` reads this flag; `yes` would run external pull requests through the same labels and states as issues.)_

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body, with **child** issues as tickets.

- **Child ticket**: a sub-issue of the map, labelled `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`).
- **Frontier query**: the map's open sub-issues without an open blocker and without `in-progress`; first in map order wins.
- **Claim**: put `in-progress` on it, the session's first write. An assignment is no claim: an issue assigned to the owner needs the owner.
- **Resolve**: comment the answer, close the ticket, then append a context pointer (gist + link) to the map's Decisions-so-far.
