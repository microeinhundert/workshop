# Research sources in cloud sessions

Some sources a research task needs are not reachable the usual way from a cloud session; this file names the path that works for each.

## Reading a public GitHub repository

In a cloud session `gh api` serves only the repositories attached to the session, and the proxy refuses fetches of `github.com` and `raw.githubusercontent.com` with a 403 (`curl`, `WebFetch`). Do not try them first.

1. Attach the repository with the `add_repo` tool (read access).
2. Clone it into the scratchpad by its absolute path: `git clone --depth 1 <url> <absolute scratchpad path>/<name>`. Clone sparse when only a folder is needed. The worktree git guard has refused relative and other targets.
3. Read it with the file tools (`Read`, `Grep`, `Glob`).

The clone is throwaway: never put it inside the repository checkout.
