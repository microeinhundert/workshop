# Research sources in cloud sessions

The `research` skill asks for primary sources, but a cloud session's network policy decides which hosts an agent can reach.

## When a documentation site is unreachable

`WebFetch` can fail with `ENOTFOUND` for documentation hosts; seen so far: `docs.github.com`, `docs.npmjs.com`, `github.blog`, `nx.dev` and `semantic-release.org`. Do not retry or fall back on search snippets alone.

- **GitHub and npm docs are public repositories.** `github/docs` holds the GitHub documentation (its articles and its REST reference data) and `npm/documentation` holds the npm documentation. Attach the repository with the `add_repo` tool, then clone it shallow and sparse into the scratchpad, using an absolute path:

  ```sh
  git clone --depth 1 --filter=blob:none --sparse https://github.com/<owner>/<repo> <scratchpad>/<name>
  git -C <scratchpad>/<name> sparse-checkout set <dirs>
  ```

  Set only the directories you need (list the top level first with `git -C <scratchpad>/<name> ls-tree --name-only HEAD`), and search the checkout with `grep`. Cite the file and commit, not the website URL.
- **A site without a source repository** (for example `github.blog`) cannot be read this way. Say so in the findings, and mark each claim that rests on a search snippet as such.
- **Widening the allowlist** of the environment is a setting a person changes; an agent cannot.
