# @microeinhundert/harness-kit-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, `react-router.config.ts`, the base path, the suites) is the shell's README; this file holds what is specific to harness-kit.

Read before you act:

- **A page, an example, the landing page or a generator of pages**: [Writing pages](docs/agents/writing-pages.md), the two tabs, where each kind of content goes, what the tests hold it to and the style.
- **The first gate or test run**: [The gates run through the package scripts](docs/agents/gates.md), and how to test one page without the full run.

## Where things are

- `content/docs/` (the guides and the generated reference, each a tab) and `examples/` (the files the guides embed).
- `src/app/contribution.ts` and `contribution.css`: the profile (`src/shared/model/profile.ts`), the landing page content, the social card, the MDX components and the look (accent, and the colours of the four answers a hook call can get).
- `src/shared/lib/docs-collection.ts` (the `defineDocs` call), `src/app/cli.ts` and `src/shared/lib/generated-pages.ts` (the generation step `npm run build` and `npm run dev` run first), `src/shared/model/` (the generators' and checks' models) and `src/shared/ui/` (`<Decision>` and `<HookFlow>`).
- `tests/`: every test that compares pages or examples with the kit, and the shell's suites run against this sub-site (`tests/files/built-site*.test.ts`).

## The app is React

The pages are React components (`.tsx`), because fumadocs is a React framework. The house rules apply as everywhere else; the package's exemptions are in `vite.config.ts`, each with its reason.
