# @microeinhundert/release-kit-docs

The documentation of release-kit ([`projects/release-kit/packages/release-kit/`](../../packages/release-kit/README.md)): its guides, the examples they embed, the generators of its reference pages, and the checks that compare them with release-kit's code. It is release-kit's **docs contribution** to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which builds it into the sub-site served at `/release-kit/` below the deployment's base path. `npm run dev` serves it with hot reload; `npm run build` writes the generated pages, then the prerendered sub-site into `dist/pages/`, with `dist/project.json` beside it for the shell's assembler.

How a docs app plugs into the shell (the contribution module, `vite.config.ts`, `react-router.config.ts`, the base path, the suites) is the shell's README. This package holds what is specific to release-kit:

| Where                                                 | What it holds                                                                                                                                                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `content/docs/`, `examples/`                          | The guides and the generated reference, each a tab, and the example files the guides embed with `<include>`.                                                                                           |
| `src/app/contribution.ts`, `contribution.css`         | The contribution: profile, landing page content and its demo of one release, social card, the look (an amber accent on warm paper, with lane lines behind the landing page).                           |
| `src/shared/lib/docs-collection.ts`                   | The `defineDocs` call, with the shell's MDX options.                                                                                                                                                   |
| `src/app/cli.ts`, `src/shared/lib/generated-pages.ts` | The generation step `npm run build` and `npm run dev` run first: it runs release-kit's `tooling/reference/print-reference.ts` and writes the reference pages into `content/docs/reference/` (ignored). |
| `src/shared/model/`, `src/shared/ui/`                 | The models of the reference pages (`reference/`), the names check (`docs-names.ts`) and the landing page's components.                                                                                 |
| `tests/`                                              | Every test that compares pages or examples with release-kit, and the shell's suites run against this sub-site (`tests/files/built-site*.test.ts`).                                                     |

## The gates run through the package scripts

Lint, the type check and the tests read release-kit's types and run its reference tooling. `npm run lint` and `npm run typecheck` build release-kit first where its `dist/` is missing (their `pre` scripts, as `npm test` builds the pages), so a fresh checkout needs no separate build; turbo builds it for every task:

```sh
npx turbo run lint typecheck test # release-kit's build, then this package's lint, type check and tests
npm run fmt:check                 # vp fmt --check
npm run lint                      # house-lint
npm run typecheck                 # effect-tsgo tsc -p tsconfig.json; it covers examples/ too
npm test                          # vp test; the build suites read dist/pages, which npm run build writes
npm run build                     # the generated pages, then the prerendered sub-site in dist/pages
```

A suite also runs from the repository root: `npx vp test <file> --root projects/release-kit/apps/docs`. The built-site suites need Chromium (`npx playwright install --only-shell chromium`, once).

## What keeps the docs true to the code

- **The reference is generated.** `content/docs/reference/cli.mdx` comes from release-kit's command tree and `configuration.mdx` from the JSON Schema of its configuration Schema, each key's `description` annotation included; neither is committed.
- **Names are checked.** `tests/shared/model/docs-names.docs.test.ts` fails when a guide or release-kit's README names a `release-kit` command or flag, or a configuration key path (`lanes.<lane>.after`, `targets[].distTags`, "the `prerelease` key"), that the code lacks.
- **No internal names.** `tests/files/docs-internal-names.test.ts` fails when a page, an example or a generated page below `content/` and `examples/` names a package of the monorepo other than `@microeinhundert/release-kit`, or a path into it, and `tests/files/built-site.internal-names.test.ts` when the built site does (the shell's `internalMentionsIn`).
- **Examples compile.** Every `examples/**/*.ts` is a `release.config.ts` written against `defineConfig`, covered by the type check.
- **The built site is checked** by the shell's suites. `tests/files/docs-contribution.test.ts` registers the ones that drive no browser (`contributionSuite` of the shell, given this project's expected pages): the docs source (the sidebar has nothing but the two tabs), the Markdown for agents (a page that loses a block of its source fails), routes and search, the head, sitemap and files for agents, links and anchors. The three that drive a browser over every page have a test file each, so that they run side by side and CI's shards can spread them: axe in both themes (`built-site.accessibility.test.ts`), phone widths (`built-site.phone-width.test.ts`) and the "Copy Markdown" button (`built-site.copy-markdown.test.ts`). What is release-kit's own sits in `built-site.test.ts` and `built-site.findable.test.ts`.

## The information architecture

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written, in the order a newcomer learns) and **API reference** (`content/docs/reference/`, generated). A guide links to the reference rather than repeating it.

| Guides section | Folder                | What it holds                                                                                  |
| -------------- | --------------------- | ---------------------------------------------------------------------------------------------- |
| Introduction   | `index.mdx`           | what release-kit does, one release from merge to npm, what it needs, and the path through      |
| Get started    | `getting-started/`    | installation with Changesets, and a first release: the configuration, the thin workflow, setup |
| Concepts       | `concepts/`           | Projects, targets and lanes; approval; prerelease trains; follow-on releases                   |
| Targets        | `targets/`            | npm packages and GitHub Pages sites                                                            |
| Operate        | `operate/`            | approving and rejecting, deploying and rolling back, the pull request check, setup and status  |
| Help           | `troubleshooting.mdx` | the common failures and their fixes                                                            |

The pages describe only what release-kit does: snapshot lanes (`push` and `pull_request` sources) are named as accepted by the configuration but not released into. Hand-written pages name no source path, and the examples use neutral names (`widgets`, `@acme/widgets`); terms follow the project's [`GLOSSARY.md`](../../GLOSSARY.md).
