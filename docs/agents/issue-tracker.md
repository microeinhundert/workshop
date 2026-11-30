# Issue tracker: GitHub

Issues and specs for this repo live as GitHub issues. Use `gh api` with the REST endpoints below for all operations. In a Claude Code cloud session the proxy blocks GitHub's GraphQL endpoint, so `gh issue ...`, `gh pr view` and every other `gh` subcommand that goes through GraphQL fail there with a 403, while `gh api` on a REST path works everywhere. The same operations exist as GitHub MCP tools (`issue_read`, `issue_write`, `sub_issue_write`, `add_issue_comment`), a second route where the MCP server is attached.

In the commands, `R` stands for `repos/microeinhundert/flux-person-compose-studio` and `<n>` for an issue number. Issues and pull requests share one number space and the issues endpoint lists both, so filter a list with `select(.pull_request | not)`.

## Conventions

- **Create an issue**: `gh api R/issues -f title="..." -F body=@<file> -f 'labels[]=needs-triage'`; `-F body=@<file>` reads a multi-line body from a file, so write the file first. The response holds `.number`, `.id` and `.html_url`.
- **Read an issue**: `gh api R/issues/<n> --jq '{number, title, body, labels: [.labels[].name]}'`, then its comments with `gh api R/issues/<n>/comments --jq '[.[].body]'`.
- **List issues**: `gh api --paginate 'R/issues?state=open&labels=ready-for-agent' --jq '[.[] | select(.pull_request | not) | {number, title, labels: [.labels[].name]}]'`; leave out `labels=` for all open issues, and use `state=closed` or `state=all` for the others.
- **Search for a duplicate**: `gh api -X GET search/issues -f q='repo:microeinhundert/flux-person-compose-studio is:issue is:open <words>' --jq '[.items[] | {number, title}]'`.
- **Make an issue a sub-issue of a parent**: `gh api --method POST R/issues/<parent>/sub_issues -F sub_issue_id=<child-id>`, where `<child-id>` is the child's database id (`gh api R/issues/<child> --jq .id`, _not_ the `#number`; `-F` sends it as a number, which the endpoint requires). List a parent's sub-issues with `gh api R/issues/<parent>/sub_issues --jq '[.[] | {number, title, state}]'`. Without sub-issues, put `Part of #<parent>` at the top of the child body.
- **Blocking**: GitHub's **native issue dependencies**, the canonical, UI-visible representation. Add an edge with `gh api --method POST R/issues/<child>/dependencies/blocked_by -F issue_id=<blocker-id>`, where `<blocker-id>` is the blocker's numeric **database id** (`gh api R/issues/<blocker> --jq .id`, _not_ the `#number` or `node_id`). List a child's blockers with `gh api R/issues/<child>/dependencies/blocked_by --jq '[.[] | {number, state}]'`. Where dependencies aren't available, fall back to a `Blocked by: #<n>, #<n>` line at the top of the child body. A ticket is unblocked when every blocker is closed.
- **Count open blockers**: `gh api R/issues/<n> --jq .issue_dependencies_summary.blocked_by` (open blockers only; 0 means startable).
- **Comment on an issue**: `gh api R/issues/<n>/comments -F body=@<file>`, or `-f body="..."` for one line.
- **Apply / remove labels**: `gh api --method POST R/issues/<n>/labels -f 'labels[]=<label>'` / `gh api --method DELETE R/issues/<n>/labels/<label>`.
- **Edit the title or body**: `gh api --method PATCH R/issues/<n> -f title="..." -F body=@<file>`.
- **Close**: post the explanation as a comment, then `gh api --method PATCH R/issues/<n> -f state=closed -f state_reason=completed` (`state_reason=not_planned` for `wontfix`). The close call carries no comment, so the explanation always goes in its own comment.

The repository is `microeinhundert/flux-person-compose-studio`. `gh api` also fills `{owner}` and `{repo}` in a path from the clone's git remote, but a cloud session's remote can be a proxy, so write the names out.

File issues only into the user's own repo. Never file into `mattpocock/skills` (the repo these skills come from) unless the user owns it. In a fork, the upstream parent can look like the target, so before the first issue of a session, check the target with `gh api repos/<owner>/<repo> --jq .full_name` and confirm it with the user if it is not their repo.

## Pull requests as a triage surface

**PRs as a request surface: no.** _(Set to `yes` if this repo treats external PRs as feature requests; `/triage` reads this flag.)_

When set to `yes`, PRs run through the same labels and states as issues, using the pull request endpoints:

- **Read a PR**: `gh api R/pulls/<n> --jq '{number, title, body, state}'`, its comments with `gh api R/issues/<n>/comments --jq '[.[].body]'`, and its diff with `gh api -H 'Accept: application/vnd.github.diff' R/pulls/<n>`.
- **List external PRs for triage**: `gh api --paginate 'R/pulls?state=open' --jq '.[] | select(.author_association | IN("OWNER","MEMBER","COLLABORATOR") | not) | {number, title, author: .user.login, author_association, labels: [.labels[].name]}'`.
- **Comment / label / close**: a PR is an issue for these, so use the issue forms above on its number; closing a PR is `gh api --method PATCH R/pulls/<n> -f state=closed`.

GitHub shares one number space across issues and PRs, so a bare `#42` may be either: resolve with `gh api R/pulls/42`, which answers 404 for an issue, and fall back to `gh api R/issues/42`.

## When a skill says "publish to the issue tracker"

Create a GitHub issue.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: a single issue labelled `wayfinder:map`, holding the Notes / Decisions-so-far / Fog body. Create it as in **Create an issue** with `-f 'labels[]=wayfinder:map'`.
- **Child ticket**: an issue linked to the map as a GitHub sub-issue (see **Make an issue a sub-issue of a parent**). Where sub-issues aren't enabled, add the child to a task list in the map body and put `Part of #<map>` at the top of the child body. Labels: `wayfinder:<type>` (`research`/`prototype`/`grilling`/`task`). Once claimed, the ticket is assigned to the driving dev.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: list the map's open sub-issues (`gh api R/issues/<map>/sub_issues --jq '[.[] | select(.state == "open") | {number, title, assignees: [.assignees[].login]}]'`, or the map's task list), drop any with an open blocker (see **Count open blockers**, or an open issue in the `Blocked by` line) or an assignee; first in map order wins.
- **Claim**: `gh api --method POST R/issues/<n>/assignees -f 'assignees[]=<login>'`, the session's first write; `gh api user --jq .login` names the login (a session without a user token has none, and the claim is then a comment).
- **Resolve**: comment the answer as in **Comment on an issue**, then close as in **Close**, then append a context pointer (gist + link) to the map's Decisions-so-far.
