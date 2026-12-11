# @microeinhundert/workspace-checks-docs

The documentation of workspace-checks ([`projects/workspace-checks/packages/workspace-checks/`](../../packages/workspace-checks/README.md)): its guides, the examples they embed, the generators of its reference pages, and the checks that compare them with workspace-checks' code. It is workspace-checks' **docs contribution** to the docs shell ([`@microeinhundert/docs`](../../../../apps/docs/README.md)), which builds it into the sub-site served at `/workspace-checks/` below the deployment's base path (https://microeinhundert.com/workspace-checks/). `npm run dev` serves it with hot reload; `npm run build` writes the generated pages, then the prerendered sub-site into `dist/pages/`, with `dist/project.json` beside it for the shell's assembler.

How a docs app plugs into the shell (the contribution module, `vite.config.ts`, `react-router.config.ts`, the base path, the suites) is the shell's README. This package holds what is specific to workspace-checks:

| Where                                                 | What it holds                                                                                                                                                                                              |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/docs/`, `examples/`                          | The guides and the generated reference, each a tab, and the example files the guides embed with `<include>`, one of them a test of a Check written with `checkConstructor`.                                |
| `src/app/contribution.ts`, `contribution.css`         | The contribution: profile, landing page content and its demo of a baseline, social card, the look (a teal accent on a grey-green ground, with a grid of workspaces behind the landing page).               |
| `src/shared/lib/docs-collection.ts`                   | The `defineDocs` call, with the shell's MDX options.                                                                                                                                                       |
| `src/app/cli.ts`, `src/shared/lib/generated-pages.ts` | The generation step `npm run build` and `npm run dev` run first: it runs workspace-checks' `tooling/reference/print-reference.ts` and writes the reference pages into `content/docs/reference/` (ignored). |
| `src/shared/model/`, `src/shared/ui/`                 | The models of the reference pages (`reference/`), the names check (`docs-names.ts`) and the landing page's components.                                                                                     |
| `tests/`                                              | Every test that compares pages or examples with workspace-checks, and the shell's suites run against this sub-site (`tests/files/built-site*.test.ts`).                                                    |

## The gates run through the package scripts

Lint, the type check and the tests read workspace-checks' types from its build and run its reference tooling, so build it first; turbo does for every task:

```sh
npx turbo run lint typecheck test # workspace-checks' build, then this package's lint, type check and tests
npm run fmt:check                 # vp fmt --check
npm run lint                      # house-lint
npm run typecheck                 # effect-tsgo tsc -p tsconfig.json; it covers examples/ too
npm test                          # vp test; the build suites read dist/pages, which npm run build writes
npm run build                     # the generated pages, then the prerendered sub-site in dist/pages
```

A suite also runs from the repository root: `npx vp test <file> --root projects/workspace-checks/apps/docs`. The built-site suites need Chromium (`npx playwright install --only-shell chromium`, once).

## What keeps the docs true to the code

- **The reference is generated.** `content/docs/reference/cli.mdx` comes from workspace-checks' command tree, with the exit codes its teardown gives a pass, a `ChecksFailed` and any other failure; `configuration.mdx` from the JSON Schema of its configuration Schema, each key's `description` annotation included; `checks.mdx` from each built-in constructor's options Schema, with the defaults an entry without options gets. None is committed.
- **Names are checked.** `tests/shared/model/docs-names.docs.test.ts` fails when a guide or workspace-checks' README names a `workspace-checks` command or flag, a configuration key path (`layout.projects.folder`, `names.retired[].allowedIn`, "the `baseline` key") or a constructor in an entry's `use` that the code lacks, when a built-in constructor has no `###` section in the built-in Checks guide, and when a command that runs or an exit code has no row in the command line guide.
- **No internal names.** `tests/files/docs-internal-names.test.ts` fails when a page, an example or a generated page below `content/` and `examples/` names a package of the monorepo other than `@microeinhundert/workspace-checks`, or a path into it, and `tests/files/built-site.internal-names.test.ts` when the built site does (the shell's `internalMentionsIn`). An example path therefore avoids the monorepo's own folder names followed by a name (`tools/lint`, not a path below `packages/`).
- **Examples compile and run.** Every `examples/**/*.ts` is written against workspace-checks' exports and covered by the type check; `examples/extending/todo-free.test.ts` runs the guide's Check over a temporary repository.
- **The built site is checked** by the shell's suites. `tests/files/docs-contribution.test.ts` registers the ones that drive no browser (`contributionSuite` of the shell, given this project's expected pages); axe in both themes (`built-site.accessibility.test.ts`), phone widths (`built-site.phone-width.test.ts`) and the "Copy Markdown" button (`built-site.copy-markdown.test.ts`) have a test file each. What is workspace-checks' own sits in `built-site.test.ts` and `built-site.findable.test.ts`.

## The information architecture

Two tabs, as in every contribution: **Guides** (`content/docs/(guides)/`, hand-written, in the order a newcomer learns) and **API reference** (`content/docs/reference/`, generated). A guide links to the reference rather than repeating its tables.

| Guides section | Page                                   | What it holds                                                                            |
| -------------- | -------------------------------------- | ---------------------------------------------------------------------------------------- |
| Introduction   | `index.mdx`                            | what workspace-checks does, one check from baseline to a failing pull request            |
| Get started    | `getting-started.mdx`                  | installing it, a first configuration, `config check`, `baseline sync` and CI             |
| Concepts       | `configuration.mdx`, `baseline.mdx`    | entries, hints, the description of the repository, `extend`; Violations and the baseline |
| Checks         | `built-in-checks.mdx`, `extending.mdx` | what each built-in Check reports; `checkConstructor`, placing and testing a Check        |
| Run it         | `command-line.mdx`                     | the commands, the shared flags and the exit codes                                        |
| More           | `harness-kit.mdx`                      | what carries over from the harness kit and what differs                                  |

Hand-written pages name no source path, and the examples use neutral names (`@acme/…`); terms follow the project's [`GLOSSARY.md`](../../GLOSSARY.md).
