# @microeinhundert/harness-kit-docs: agent instructions

These instructions add to the root [`AGENTS.md`](../../../../AGENTS.md) and the project's [`AGENTS.md`](../../AGENTS.md). How a docs app plugs into the shell (the contribution module, `vite.config.ts`, `react-router.config.ts`, the base path, the suites) is the shell's [README](../../../../apps/docs/README.md), and [what every project's docs hold to](../../../../apps/docs/AGENTS.md#what-every-projects-docs-hold-to) its `AGENTS.md`; this file holds what is specific to harness-kit.

**Read before you change a page, an example, the landing page or a generator of pages**: that section of the shell's, then [Writing pages](docs/agents/writing-pages.md), where each kind of content goes, what the tests hold it to and the style.

## Checking a change

- **A change to the kit's code**: build the kit before `npx vp test`, which reads its `dist/reference.json` as it is. One of another shape than the docs read stops the run, but an older one that reads the same goes unnoticed. `npm test` builds it.
- **A change to one page** does not need the full run (about 3 minutes, most of it the browser suites). Build once (`npm run build`), then run the suites that read pages by file, limited to the page by `DOCS_PAGES`: `DOCS_PAGES=getting-started/first-steps npx vp test run tests/shared/model/docs-names.docs.test.ts tests/shared/model/code-examples.docs.test.ts tests/files/built-site.accessibility.test.ts tests/files/built-site.copy-markdown.test.ts tests/files/built-site.phone-width.test.ts` (about 15 seconds). Run `npm test` once before the change is done.

## Where things are

- `content/docs/` (the guides and the generated reference, each a tab) and `examples/` (the files the guides embed).
- `src/app/contribution.ts` and `contribution.css`: the profile (`src/shared/model/profile.ts`), the landing page content, the social card, the MDX components and the look (accent, and the colours of the four answers a hook call can get).
- `src/shared/lib/docs-collection.ts` (the `defineDocs` call), `src/app/generate-pages.ts` and `src/shared/lib/generated-pages.ts` (the generation step `npm run build` and `npm run dev` run first), `src/shared/model/` (the generators' and checks' models) and `src/shared/ui/` (`<Decision>` and `<HookFlow>`).
- `tests/`: every test that compares pages or examples with the kit, and the shell's suites run against this sub-site (`tests/files/built-site*.test.ts`).
