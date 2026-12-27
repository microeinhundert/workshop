# @microeinhundert/harness-kit-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, `react-router.config.ts`, the base path, the suites) is the shell's README; this file holds what is specific to harness-kit.

## Where things are

- `content/docs/` (the guides and the generated reference, each a tab) and `examples/` (the files the guides embed).
- `src/app/contribution.ts` and `contribution.css`: the profile (`src/shared/model/profile.ts`), the landing page content, the social card, the MDX components and the look (accent, and the colours of the four answers a hook call can get).
- `src/shared/lib/docs-collection.ts` (the `defineDocs` call), `src/app/cli.ts` and `src/shared/lib/generated-pages.ts` (the generation step `npm run build` and `npm run dev` run first), `src/shared/model/` (the generators' and checks' models) and `src/shared/ui/` (`<Decision>` and `<HookFlow>`).
- `tests/`: every test that compares pages or examples with the kit, and the shell's suites run against this sub-site (`tests/files/built-site*.test.ts`).

## The gates run through the package scripts

A bare `vp lint` stops with "needs the effecttsgo plugin", because the type-aware rules load only under `effect-tsgo --tsrs-lint`, which `npm run lint` adds. Lint, the type check and the tests read harness-kit's types and `dist/reference.json` from the kit's build, so build the kit first in a fresh checkout, or let turbo do it. `npm test` reads `dist/pages`, which `npm run build` writes under the same `DOCS_BASE_PATH`.

A suite also runs from the repository root, as a worktree agent that cannot `cd` runs it: `npx vp test <file> --root projects/harness-kit/apps/docs`. `vite.config.ts` sets Vite's `root` to this directory, where React Router finds its configuration, and the test run's setup (the shell's `generated-pages-setup.ts`) makes it the working directory the suites read `content/`, `examples/` and `dist/` from.

**A change to one page** does not need the full run (about 3 minutes, most of it the three browser suites): build once (`npm run build`), then run the suites that read pages by file, with the browser suites limited to the page by `DOCS_PAGES`, the comma-separated text its path holds: `DOCS_PAGES=getting-started/first-steps npx vp test run tests/shared/model/docs-names.docs.test.ts tests/shared/model/code-examples.docs.test.ts tests/files/built-site.accessibility.test.ts tests/files/built-site.copy-markdown.test.ts tests/files/built-site.phone-width.test.ts` (about 15 seconds, where the accessibility suite alone takes 2 minutes over every page). Run `npm test` once before the change is done. Two runs at once share `dist/` and `.react-router/`: wait for one to end before starting another, which a `SourcesNotRecorded` or `PagesNotGenerated` failure that names a concurrent run says too.

The three browser suites over every page (axe in both themes, 320 and 375 px widths, the "Copy Markdown" button) have a test file each, so that they run side by side and CI's shards can spread them. The suite's check of the Markdown for agents fails when any page's Markdown loses a heading, paragraph, list, table or code block of its source, or leaves an `<include>` unexpanded.

## The information architecture

The site keeps the hands-on guides and the raw API reference apart, as two tabs of the sidebar (fumadocs' root folders: `"root": true` in a folder's `meta.json`); a page's sidebar lists only the pages of its own tab, and `content/docs/meta.json` lists the two folders and nothing else. The suite's check of the docs source fails when the sidebar has anything but the two tabs, or when a generated page lands in the Guides tab.

- **Guides** (`content/docs/(guides)/`, a folder group, so its pages keep their URLs below `/docs/`) holds every hand-written page, in the order a newcomer learns. Its `meta.json` lists each folder with `...folder` under a `---Heading---` separator, so no section is a collapsed folder: introduction (`index.mdx`), `getting-started/`, `recipes/`, `policies/` (an overview by area, then one guide per area), `concepts/`, `adapters/`, `extend/`, `operate/`, and the help pages (`troubleshooting.mdx`, `faq.mdx`, `glossary.mdx`, the last generated).
- **API reference** (`content/docs/reference/`, generated) holds every generated page and nothing written by hand.

A guide never embeds a piece of the reference: it links to the reference page instead, with an "API reference" callout where a page of Built-in Policies introduces its Policies.

Every hand-written page starts with what the reader gets and why, shows a working example, and ends with related pages. The main path reads quickly: short paragraphs, broken up by code blocks, lists, tables and components; detail goes into an `<Accordion>`. The kit's own docs (`projects/harness-kit/packages/harness-kit/docs/*.md`), written for contributors and not rendered by the site, each open with an `**In short:**` summary and end with a "Where it lives" section of their source paths. A page of Built-in Policies says what each Policy guards against, shows an example configuration, what the agent reads when it fires (quoted from real runs) and how to turn it off, and links each Policy's page in the API reference for its defaults and every option. Hand-written pages name no source path; those belong to the kit's own docs. Terms follow the project's `GLOSSARY.md`.

## Where the content goes

- **Hand-written pages** are MDX files in `content/docs/(guides)/`. Besides fumadocs' defaults a page may use `Steps`, `Tabs`, `Accordions`, the site's `<Decision kind="deny" />` badge (`deny`, `ask`, `allow`, `context`) and `<HookFlow />` (`src/shared/ui/mdx-components.ts`). Every code block names its language (`tests/shared/model/code-examples.docs.test.ts`, every page, the generated ones included): prose and plain output, the agent's messages and what `explain` or a gate prints among it, is `text`, shown as written with no token colours under a title such as "What the agent reads"; only code and structured data get a highlighting language; a command with its output is `console`; an `npm` block becomes npm, pnpm and bun tabs.
  - A page writes no TypeScript, JavaScript or JSON inline: it embeds a file of `examples/` (by section: `getting-started/`, `concepts/`, `policies/`, `adapters/`, `guides/`) with fumadocs' `<include>`, which the package's type check covers.
  - The `code-examples.*` tests load every `examples/**/*.config.ts` as a hook does, run the external Policy's and the tracker adapter's executables, take the installation page's steps in a fresh project against a stand-in for the npm registry, and answer every call whose answer a page quotes as what the agent reads: a quoted message the hook no longer writes fails the test.
  - Those that need a real repository run the bundled command line in a temporary git repository (`tests/helpers/repository-messages.ts`) whose commits have a fixed date, so a commit hash a message names is the same in every run.
  - No guide embeds a generated page.
- **Reference pages** are generated from harness-kit's code at build time into `content/docs/reference/`, which git ignores: `src/app/cli.ts` reads `dist/reference.json` beside the kit's bundle (written by the kit's own build from its command tree, configuration Schema, protocol Schemas, constructors and presets) and writes the command line, configuration, protocol and presets pages, and one page per built-in Policy under `reference/policies/` with its defaults and options table (`option-tables.ts`), beside an index.
  - The folder's `meta.json` makes it the sidebar's API reference tab and lists the Policies under the areas of `POLICY_AREAS` (`policy-areas.ts`), each area with the guide that teaches it.
  - The test run writes the pages too, before any suite (`globalSetup`), so the suites pass without a build in the checkout; it stops with what builds the kit when its `reference.json` is missing.
  - A command, configuration key, operation or preset without a section, a built-in Policy without a page, or a Policy in no area fails a test.
- **Files the pages embed** lie in the package: an example of `examples/`, never a copy of a file from the repository, so no link points above the package, which tools that follow links would loop on.
- **Names the docs give** are checked against the code: a hand-written page, the kit's README or one of its `docs/` files that names a `harness-kit` command or flag, an entry's `use`, a `preset`, a `contracts.<contract>.<operation>` or a configuration key that `dist/reference.json` does not have fails `tests/shared/model/docs-names.docs.test.ts`. The kit's README therefore names only commands and keys that exist.
- **No internal names.** A page, an example or a generated page that names a package of the monorepo other than `@microeinhundert/harness-kit`, or a path into it, fails `tests/files/docs-internal-names.test.ts`, and the built site `tests/files/built-site.internal-names.test.ts`.
- **The Glossary page** is generated by the same step from the "Language" section of the project's `GLOSSARY.md` (`GLOSSARY_SOURCE` in `src/shared/lib/harness-kit-sources.ts`, the one place that names the file) into `content/docs/(guides)/glossary.mdx` (git-ignored). Every other page links the first use of each term in its prose to the term's entry (`remarkGlossaryLinks`, `src/shared/model/glossary-links.ts`): not in headings, code, links or cards. The plugin changes the syntax tree in place, since fumadocs knows an embedded example by its node and one that copies a node garbles the processed Markdown. `GLOSSARY_TERMS` and the glossary's terms must match.
- **The landing page** is the shell's, filled with this package's content (`src/shared/model/landing.ts`, `src/shared/ui/landing-demo.tsx`): the demo (`LANDING_DEMO`) shows the same refusal the introduction quotes.

## Style guide

The pages speak to the person who uses harness-kit, in one voice. The house style is the `writing-user-docs` skill (`.agents/skills/writing-user-docs/SKILL.md` at the repository root): load it before writing or reviewing a hand-written page. On top of it, this site keeps:

- **Address the reader as "you"**, and say what something does in the present tense: "the hook refuses the call", not "will refuse".
- **Use the glossary's words.** A Policy, a Decision, a Preset, a Gate, a Touch, a Stack: each in its one sense, a Policy never a "guard", "hook" or "rule", a Decision never a "verdict" or "outcome" (`GLOSSARY.md` lists the words to avoid). Policy and Decision keep their capital, as in the code.
- **Name things as the code does**, in code: `format-on-edit`, `harness-kit settings sync`, `failMode`.
- **Headings in sentence case**, saying what the section gives: "Turning one off", "What the agent sees". No heading skips a level, and a card or a step is never the first heading under the title.
- **No tests of wording or writing.** The suites check that the docs match the code and that the site works; no test pins a page's text, a heading, the order of sections or a writing style.
- **Quote what the agent reads word for word**, from a real run, and only from a configuration the page shows.
- **Lead with the reader's task**: what you get, what you need first, a working example, then what goes wrong and how to fix it. Detail an advanced reader needs goes into an `<Accordion>` or a later section, never out of the docs. A page ends with "Related".

## The app is React

The pages are React components (`.tsx`), because fumadocs is a React framework. The house rules apply as everywhere else; the package's exemptions are in `vite.config.ts`, each with its reason.
