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

  Set only the directories you need (list the top level first with `git -C <scratchpad>/<name> ls-tree --name-only HEAD`, which reads trees only), and search the checkout with `grep`. Cite the file and commit, not the website URL.

  The clone holds no file contents (`blob:none`); git fetches them when it needs them, and in a large repository such as `github/docs` some commands fetch them one by one, a request each, for minutes without output (one `git sparse-checkout add` and one `git grep HEAD` stalled past 200 s). Keep to the commands that fetch a whole checkout at once or nothing at all:
  - Name every directory in one `sparse-checkout set`, as deep as the question allows (`content/rest/actions`, not `content`); to widen it later, run `set` again with the whole list rather than `add`.
  - Search and read the checked-out files with `grep` and the file tools, never with `git grep <rev>`, `git show <rev>:<path>`, `git log -p` or `git blame`, each of which fetches the blobs it reads lazily.
  - Run the clone and the `set` in the background with their output in a file, and read the file: a stall then shows as a log that stops growing, not as a tool call that times out.

- **A site without a source repository** (for example `github.blog`) cannot be read this way. Say so in the findings, and mark each claim that rests on a search snippet as such.
- **Widening the allowlist** of the environment is a setting a person changes; an agent cannot.

## Reading Epic's hosts

What Epic's hosts answered an agent on 24 December 2026:

- **`unrealengine.com` answers 403 to every request**: the EULA and Content License pages, their change logs and the news.
- **`metahuman.com` and `legal.epicgames.com` stop `WebFetch` at a login redirect.** A plain anonymous `curl -L` reads their pages.
- **The MetaHuman release notes for 5.6 to 5.8 on `dev.epicgames.com` come back empty.**

An agreement that only `unrealengine.com` holds can be read in a copy others published. Say so in the research note, and name each source with how far it is trusted:

- **A whole copy in a public repository** (the Unreal Engine EULA, the Content License) carries its commit date: cite it at its commit, check its "Last updated" line where it has one, and look for a second source that quotes the same wording.
- **A copy a shop shows** beside a game may be undated: place it in time by the clauses it holds.
- **A change log** read only through another's quote or a search snippet is marked as such, claim by claim.

No copy is Epic's page. The note lists the pages and sections for the owner to open and compare before a decision rests on them.

## Reading Apple's hosts

What Apple's hosts answered an agent on 27 December 2026:

- **A page of `developer.apple.com/documentation` gives `WebFetch` only its title**: the page builds its text in the browser. The text is in a JSON document of the same path, `https://developer.apple.com/tutorials/data/documentation/<path>.json` (for `developer.apple.com/documentation/<path>`). Fetch that, and cite the page.
- **The developer forums (`developer.apple.com/forums`) sit behind a browser check** and cannot be fetched. Say so in the findings, and mark each claim that rests on a search snippet of them as such.

## Reading the OpenAI docs through the `openai-docs` MCP server

`search_openai_docs` answers each hit with its whole page and highlighted copies of it, so one search returns 80,000 to 190,000 characters on a single line, even with `limit` 3, and overflows the tool result limit. Its hits are also dominated by generic API reference pages.

- **Fetch, do not search, when the page is known.** `fetch_openai_doc` with the page's URL and an `anchor` returns one section. The plugin and Apps pages are under `https://developers.openai.com/plugins/` (`reference`, `build/mcp-server`, `build/chatgpt-ui`, `build/skills`, `deploy/troubleshooting`) and `https://learn.chatgpt.com/docs/` (`plugins`, `build-plugins`, `build-skills`, `extend/mcp`).
- **The MCP Apps bridge is specified elsewhere.** The plugin pages name the bridge methods (`ui/message`, `ui/update-model-context`, `ui/open-link`) and leave their parameters, content blocks and platform support to `docs/spec.md` of the public repository `openai/mcp-extensions`, which the server cannot fetch. Read it as [above](#reading-a-public-github-repository) before concluding that a bridge detail is undocumented.
- **Search with `limit` 2 or 3** and expect the result to be saved to a file instead of shown. Read the file for its URLs only (`grep -o 'https://[^"]*' <file> | sort -u`), then fetch the pages that fit.
- **Hand a broad question to a subagent**, so the saved search output stays out of the main session's context, and ask it for the URL and a verbatim quote with each claim.
