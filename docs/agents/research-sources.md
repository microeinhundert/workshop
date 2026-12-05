# Research sources in cloud sessions

The `research` skill asks for primary sources, but a cloud session's network policy decides which hosts an agent can reach; this file names the path that works for each kind of source.

## Reading a public GitHub repository

In a cloud session `gh api` serves only the repositories attached to the session, and the proxy refuses fetches of `github.com` and `raw.githubusercontent.com` with a 403 (`curl`, `WebFetch`). Do not try them first.

1. Attach the repository with the `add_repo` tool (read access).
2. Clone it into the scratchpad by its absolute path: `git clone --depth 1 <url> <absolute scratchpad path>/<name>`. Clone sparse when only a folder is needed. The worktree git guard has refused relative and other targets.
3. Read it with the file tools (`Read`, `Grep`, `Glob`).

The clone is throwaway: never put it inside the repository checkout.

## When a documentation site is unreachable

`WebFetch` can fail with `ENOTFOUND` for documentation hosts; seen so far: `docs.github.com`, `docs.npmjs.com`, `github.blog`, `nx.dev` and `semantic-release.org`. Do not retry or fall back on search snippets alone.

- **GitHub and npm docs are public repositories.** `github/docs` holds the GitHub documentation (its articles and its REST reference data) and `npm/documentation` holds the npm documentation. Read it as [above](#reading-a-public-github-repository), cloned shallow and sparse:

  ```sh
  git clone --depth 1 --filter=blob:none --sparse https://github.com/<owner>/<repo> <scratchpad>/<name>
  git -C <scratchpad>/<name> sparse-checkout set <dirs>
  ```

  Set only the directories you need (list the top level first with `git -C <scratchpad>/<name> ls-tree --name-only HEAD`), and search the checkout with `grep`. Cite the file and commit, not the website URL.

- **A site without a source repository** (for example `github.blog`) cannot be read this way. Say so in the findings, and mark each claim that rests on a search snippet as such.
- **Widening the allowlist** of the environment is a setting a person changes; an agent cannot.
