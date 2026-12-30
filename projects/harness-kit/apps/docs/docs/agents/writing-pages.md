# Writing pages

## The order of the pages

The guides (`content/docs/(guides)/`) have [the shape every project's docs share](../../../../../../apps/docs/AGENTS.md#one-shape-for-every-project). Its sections of harness-kit's own are the guards by the problem they solve (`policies/`) and the hand-off (`adapters/`). The `meta.json` lists each folder with `...folder` under a `---Heading---` separator, so no section is a collapsed folder.

- **A page answers one question and stands alone.** It says first what the reader gets, shows the configuration, then what comes out of it, then what to do when it refuses or does not work.
- **A fact stands on one page**, and every other page links it: what every entry can hold on `configuration/index.mdx`, when a stop check runs and gives up on `policies/stop-checks.mdx`, what a Decision does on `extending/how-a-hook-call-is-decided.mdx`, a message and its cure on `troubleshooting.mdx`.
- **A guide shows the options its example needs** and links the Policy's page of the reference for the rest. The reference is generated: what it should say better is changed in the kit's code.

## Where the content goes

- **Hand-written pages** are MDX files in `content/docs/(guides)/`. Besides fumadocs' defaults a page may use `Steps`, `Tabs`, `Accordions`, the site's `<Decision kind="deny" />` badge (`deny`, `ask`, `allow`, `context`) and `<HookFlow />` (`src/shared/ui/mdx-components.ts`).
  - Every code block names its language (`tests/shared/model/code-examples.docs.test.ts`, every page, the generated ones included): output and what the agent reads is `text`; an `npm` block becomes npm, pnpm and bun tabs.
  - A page writes no TypeScript, JavaScript or JSON inline: it embeds a file of `examples/`, which lies under the page's own path, with fumadocs' `<include>`. The package's type check covers those files.
- **Outputs** are files of `examples/` too, never typed by hand. Each is the `showing(…)` of a step in a session of `tests/shared/model/code-examples.{guides,policies,checkouts,hand-off}.test.ts`, which runs the bundled command line in a git repository of its own (`tests/helpers/example-session.ts`) and fails when it prints something else. To add or change one, write the session, run its file with `--update` after the file's name, and read the file it wrote. A `.txt` file that no session compares or no page embeds fails a test.
- **Get started** (`getting-started.mdx`) is followed word for word by `code-examples.install.test.ts`, from an empty folder and against a stand-in for the npm registry: every `bash` and `npm` block runs, and every output is compared. Only a line that starts Claude Code is left out.
- **The table of what a Decision does on an event** is compared with the kit's answers (`code-examples.decisions.test.ts`), so its cells use the words of the legend below it.
- **Reference pages** are generated from harness-kit's code at build time into `content/docs/reference/`, which git ignores: `src/app/generate-pages.ts` reads `dist/reference.json` beside the kit's bundle (written by the kit's own build from its command tree, configuration Schema, protocol Schemas, constructors and presets) and writes the command line, configuration, protocol and presets pages, and one page per built-in Policy under `reference/policies/` with its defaults and options table (`option-tables.ts`), beside an index.
  - The folder's `meta.json` makes it the sidebar's API reference tab and lists the Policies under the areas of `POLICY_AREAS` (`policy-areas.ts`), each area with the guide that teaches it.
  - The test run writes the pages too, before any suite (`globalSetup`), so the suites pass without a build in the checkout; it stops with what builds the kit when its `reference.json` is missing or of another shape than the docs read.
  - A command, configuration key, operation or preset without a section, a built-in Policy without a page, or a Policy in no area fails a test.
- **Names the docs give** are checked against the code: a hand-written page or the kit's README that names a `harness-kit` command or flag, an entry's `use`, a `preset`, a `contracts.<contract>.<operation>` or a configuration key that `dist/reference.json` does not have fails `tests/shared/model/docs-names.docs.test.ts`.
- **The landing page** is the shell's, filled with this package's content (`src/shared/model/landing.ts`, `src/shared/ui/landing-demo.tsx`); its demo (`LANDING_DEMO`) shows the refusal of `getting-started.mdx`.

An address of a page or a heading can be linked from outside the pages: the kit's messages, its READMEs and the changesets link into `operate/migrating.mdx`, `policies/` and `getting-started.mdx`. `git grep 'harness-kit/docs/'` finds them before you rename one.

## Style guide

On top of the `writing-user-docs` skill, this site keeps:

- **Use the glossary's words.** A Policy, a Decision, a Preset, a Gate, a Touch, a Stack: each in its one sense, a Policy never a "hook" or a "rule", a Decision never a "verdict" or "outcome" (`GLOSSARY.md` lists the words to avoid). Policy and Decision keep their capital, as in the code. A "rule" is a line in `permissions`.
- **Name things as the code does**, in code: `format-on-edit`, `harness-kit settings sync`, `failMode`.
- **Headings in sentence case**, saying what the reader does: "Refuse a call", "Pin the tools". No heading skips a level, and a card or a step is never the first heading under the title.
- **The example world** is the repository `acme` at `/work/acme`, `acme/shop` on GitHub, with the branch `feat/shop-142-cart` and the person Ada.
