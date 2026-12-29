# Research sources in cloud sessions

A cloud session's network policy decides which hosts an agent can reach. Widening it is a setting a person changes.

## Reading a public GitHub repository

`gh api` serves only the repositories attached to the session. Attach the repository with `add_repo` (read access), then clone it with `git clone --depth 1` into the scratchpad by its absolute path, never into the checkout.

## When a documentation site is unreachable

Seen so far: `docs.github.com`, `docs.npmjs.com`, `github.blog`, `nx.dev` and `semantic-release.org`. Do not retry.

- **GitHub and npm docs are public repositories**, `github/docs` and `npm/documentation`. Cite the file and commit.

  ```sh
  git clone --depth 1 --filter=blob:none --sparse https://github.com/<owner>/<repo> <scratchpad>/<name>
  git -C <scratchpad>/<name> sparse-checkout set <dirs>
  ```

  Name every directory in one `set`, as deep as the question allows; run `set` again to widen it. Read the checked-out files only: `sparse-checkout add`, `git grep <rev>`, `git show`, `git log -p` and `git blame` fetch blobs one request at a time and stall for minutes.

- **A site without a source repository** cannot be read this way. Say so in the findings, and mark each claim that rests on a search snippet.

## Epic's hosts

Seen on 24 December 2026: `unrealengine.com` answers 403 to everything. `metahuman.com` and `legal.epicgames.com` stop `WebFetch` at a login redirect, and a plain `curl -L` reads them. The MetaHuman release notes for 5.6 to 5.8 on `dev.epicgames.com` come back empty.

An agreement that only `unrealengine.com` holds can be read in a copy others published. No copy is Epic's page, so the note says how far each is trusted (a copy in a public repository is cited at its commit, an undated one is placed in time by its clauses, a quote is marked as such) and lists the pages for the owner to compare before a decision rests on them.

## Apple's hosts

- **`developer.apple.com/documentation/<path>`** gives `WebFetch` only its title. Its text is at `https://developer.apple.com/tutorials/data/documentation/<path>.json`; cite the page.
- **The developer forums** cannot be fetched.

## The `openai-docs` MCP server

- **Fetch, do not search, when the page is known**: `fetch_openai_doc` with an `anchor` returns one section, while one search returns 80,000 to 190,000 characters on a single line. The plugin and Apps pages are under `https://developers.openai.com/plugins/` and `https://learn.chatgpt.com/docs/`.
- **Where you must search**, use `limit` 2 or 3, and take only the URLs from the saved file (`grep -o 'https://[^"]*' <file> | sort -u`).
- **The MCP Apps bridge** (`ui/message`, `ui/update-model-context`, `ui/open-link`) is specified in `docs/spec.md` of the public repository `openai/mcp-extensions`, which the server cannot fetch.
