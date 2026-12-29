# @microeinhundert/docs

The docs shell: [fumadocs](https://fumadocs.dev) on React Router and Vite, prerendered to static HTML with a static search index. It holds what is the same for every project's docs (routing, layout, search, page metadata, the files for search engines and coding agents, and the checks of a built site) and the assembler that serves the projects' sub-sites, and the other parts of the site, together on GitHub Pages. It is private and names no project: a project contributes its docs from `projects/<project>/apps/docs/`, and the shell finds them by that folder.

## Usage

A project adds a private workspace at `projects/<project>/apps/docs/` that depends on `@microeinhundert/docs`; the shell serves it at `/<project>/` with no change to the shell. The workspace holds:

| File                                    | What it holds                                                                                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `content/docs/`                         | The MDX pages, with a `meta.json` per folder for the sidebar.                                                                                                                   |
| `src/app/contribution.ts`               | The default export, the project's `DocsContribution`: its profile, its pages, MDX components, landing page and social card.                                                     |
| A module with the `defineDocs` call     | `defineDocs` with a literal `dir: 'content/docs'` and `async: true`, since fumadocs-mdx reads both from the source text and rejects a spread.                                   |
| `src/app/contribution.css`              | The project's look: its colours (`@theme`), the styles of its own components and an `@source` for the folders Tailwind should scan.                                             |
| `vite.config.ts`                        | `defineConfig(({ mode }) => docsContributionConfig({ directory: import.meta.dirname, exemptions, mode }))`.                                                                     |
| `react-router.config.ts`                | `docsRouterConfig({ directory: import.meta.dirname, profile })`.                                                                                                                |
| `src/app/virtual.d.ts`, `tsconfig.json` | `/// <reference types="@microeinhundert/docs/virtual-docs-site" />`, and a `tsconfig.json` that excludes `src/app/**/+types`.                                                   |
| `package.json`, `turbo.json`            | A `build` script that generates the project's pages (if any) and runs `react-router build`; the turbo tasks `build`, `test` and `test:coverage` list `DOCS_BASE_PATH` in `env`. |

The project's tests register the suites of `@microeinhundert/docs/testing`: `contributionSuite` in one file, and each that drives a browser in a file of its own, since those take most of the run and a runner spreads files. They run against the project's `dist/pages`, so the project's `pretest` scripts run `node ../../../../apps/docs/src/app/build-if-stale.ts`; a run of `npx vp test` alone does not build. They need Chromium (`npx playwright install --only-shell chromium`, once). `DOCS_PAGES=getting-started npx vp test run <file>` checks only the pages whose path holds that text.

A change to a project's docs app is released with the site: it adds a changeset naming `@microeinhundert/docs` (an empty one where nothing on the site changes), or the repository's release check refuses the pull request.

### Block Markdown inside a component

Leave a blank line after a component's opening tag and before its closing tag, and those of a lowercase HTML element such as `<details>`, when it holds block Markdown (a list, a heading, a block quote, a code block or a table):

```mdx
<Callout title="Before you start">

- First item.
- Second item.

</Callout>
```

Without the blank lines, `vp fmt` (oxfmt) joins the block into the tag's line, and the page renders one run-on line; a list directly before the closing tag takes the tag into its last item. The repository's `component-blocks` check fails on both.

### A story in a page

Every page can show a story of the repository's [Storybook](../storybook/README.md), live:

```mdx
<Story id="acme-app-screens-settings--open" title="The settings, with the theme chosen" width={960} height={600}>
  The settings. Your choice holds from the next start.
</Story>
```

- **`id`** is the end of the story's address in the Storybook (`?path=/story/<id>`). The build fails for one no workspace has.
- **`title`** says what is to be seen, for a reader who does not see it. The line inside is the caption and may be left out.
- **`width` and `height`** are the window the story is drawn in, in pixels. It is then made as wide as the column, as a picture is, so take the smallest window the story is made for: its words stay largest on a phone.

A story is a picture to look at: it takes no focus, no click and no scrolling, and the link below it leads to the Storybook, where it can be tried. Show one only where the page is about what it shows: the first loads some 60 files, some 600 kB as sent.

The docs app's `turbo.json` lists the files of the stories (`<app>/.storybook/**` and `<app>/src/**/*.stories.tsx`, from `$TURBO_ROOT$`) in the `inputs` of its `build`, or a cached build would hide that a story is gone.

## Reference

- **The base path.** GitHub Pages serves a repository's site below its name, so every URL starts with a base path only the deployment knows. `DOCS_BASE_PATH` is that value, `/` when unset. The `site` script reads it as `PAGES_BASE_PATH` and passes it to the builds.
- **For coding agents** every sub-site has `llms.txt`, `llms-full.txt` and each page's Markdown at `markdown/<page URL>.md`. No page links to an outside AI tool.
- **The assembler**, `npm run -s assemble --prefix apps/docs -- <out>`, writes the deployment into `<out>`, which it replaces. It skips a project without built pages, and fails when no project has any.

### Another part of the site

A shared app (`apps/<app>`) whose pages belong to every project becomes a part of the site with a `site-part.json` in its folder:

```json
{ "path": "catalogue", "title": "Catalogue", "description": "What the first page says of it." }
```

Its `build` script writes the pages to `dist/pages/`, with relative links, since it is not told the base path, and `dist/sources.json` beside them: `folders`, the folders it was built from by their path from the repository's root, and `hashes`, what `hashSources` of `@microeinhundert/effect-kit` says of them. The assembler stops where the pages are missing, where a file they were built from has changed since, and where the path is taken by a project or another part.

## Limits

- A remark plugin of a contribution must change the syntax tree in place. fumadocs writes a page's Markdown for agents from its source by node identity, so a plugin that returns a copy of a node garbles that Markdown without failing the build.
- The pages are React. A project's rule of plain `.ts` Effect UI views does not reach its docs app.
- The built-site suites run at the default base path, not under the deployment's.
- `commandLinePage` shows a flag's negated form only where the flag is on in every run that leaves it out. A flag with no default, or one the environment or a prompt may decide, shows none, so its description must name the negated form where it matters. A mapped boolean flag (`Flag.map`, `orElse`) may be shown wrongly.
- `commandLineProblems` reads the command line a page writes as `effect/cli` does, but the reference lists no aliases and no hidden flags or commands, so a page that writes one is told the tool lacks it. An unknown short flag, a missing value, and what follows a `|` between round brackets (`(--a | --b)`) go unnoticed.

## Development

```sh
npx turbo run lint typecheck test --filter=@microeinhundert/docs
```

Run the gates through the package scripts, not the bare tools. The shell's suites run against a fixture project, so they need no project's build. Contributors read [`AGENTS.md`](AGENTS.md).
