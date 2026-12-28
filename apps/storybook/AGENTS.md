# @microeinhundert/storybook: agent instructions

These add to the root [`AGENTS.md`](../../AGENTS.md). What a workspace needs to take part is the [`README.md`](README.md).

## Working on stories, in any workspace

- **The guides.** The skills `write-stories`, `test-stories`, `component-docs` and `ui-review` print Storybook's own guides, which fit the installed version. Read the one for the task before writing a story.
- **The commands.** A guide says `npx storybook tools …`. Run `npm run -s storybook:tools -- …` in the workspace's folder: the script turns telemetry off. A guide itself is printed with `STORYBOOK_DISABLE_TELEMETRY=1 npx --no-install storybook skills <name>` there. What the tools find and a review shows stays on this machine. The same tools answer over MCP for the main checkout alone ([Tools of an agent](../../docs/agents/tools.md), "Storybook").
- **Upgrades are the owner's.** `storybook init`, `add`, `upgrade` and `automigrate` rewrite manifests and settings, so they run only on the owner's word. The skills `storybook-setup` and `storybook-upgrade` are for that day.
- **Our rules win over a guide's** where they differ:
  - A story is made with `preview.meta` and `meta.story` (CSF 4), never `Meta`, `StoryObj` or a default export.
  - Colour schemes, contrast and motion are the shell's globals; a network answer is passed in as a prop. No MSW, `mockdate` or `addon-themes` is added.
  - The tags `ai-generated` and `needs-work` and the `CssCheck` story stay out: a story that is not right is not committed.
  - Names, comments and types follow [`docs/conventions.md`](../../docs/conventions.md), and every story says in its comment what it shows.
  - Stop a server you started once you have looked, and end the report as your brief says, with the review's address in it where a review was asked for.
- **A story test with more than one stage names each** with `step`, in a person's words and with what it leads to ("Escape closes the settings"): a stage is one thing done and what is expected of it. A failure then begins with that name. `house/named-story-steps` holds it for `userEvent`, `fireEvent` and `pressKeys`; a helper that presses is yours to see. A test that does one thing needs none, since its own name says it.
- **A story test compares what a rectangle measures**, its `toJSON()` or the fields it is about, never two `DOMRect`s with `toEqual` or `toStrictEqual`: a `DOMRect` has no own fields, so two of them are always equal (`house/no-dom-rect-equality`).
- **A picture that changed** is looked at before it is kept: `--update` is the last step of a change of look, never the way to a green test.

## The shell names no project

- `contributorFolders` finds the workspaces, and `titlePrefixOf` reads the names in the sidebar off their folders. A project's name here fails `workspace:check`.
- **Each story brings its contributor's preview.** Storybook composes the preview a CSF 4 story was made from, so each contributor keeps its own toolbar values and stylesheet inside the one build. The preview of `.storybook/` here is for pages without a story.
- **One stylesheet at a time.** A contributor passes its stylesheet as text (`?inline`), and `beforeEach` mounts it for the time its story is shown. An `import '…/app.css'` in a preview or a story would stay in the page and style every project's stories, as the stylesheet a part imports for itself does: its class names must be its own; `tests/app/cli/build.test.ts` holds both on a story and on a docs page.

## The look

- **The theme first.** `shellTheme` is Storybook's own theming, for the window (`addons.setConfig`) and for the docs pages (`docs.container`), and takes its colours from `@microeinhundert/site-look`.
- **A rule against Storybook's own elements** is the last way, since their names change with its version. All of them are `FRAME_STYLES` in `src/shared/model/look-head.ts`, each with its reason; one more needs a reason too, and a test in `tests/app/ui/manager.test.ts` or `tests/shared/model/look-head.styles.test.ts`.
- **The window is bundled apart** from the stories, by a compiler that knows JSX only with a `React` in scope, so what `src/app/ui/manager.ts` imports uses `createElement`.
- **Look at a changed look** in the built Storybook, light and dark: a story, a docs page and the settings.

## The accessibility checks

- **An `undecided` answer is the last way.** Find first why axe cannot tell, and remove the cause where it is ours. Its reason names what measures or proves the place, never that it looks fine.
- **A new check gets a faulty story** in `tests/fixtures/faulty/`, whose failure `tests/app/accessibility-setup.test.ts` holds word for word.
- **A changed file in `tests/accessibility/`** is what a screen reader is told from now on: read the difference before `--update`.

## The review of a change of look

- **When.** After a change of how a part or a screen looks, before the owner merges it: run `npm run storybook:review` at the root in the background, open the address it prints and look through it yourself first, then give the address to the owner with the files it names as shown by no story.
- **A page of now.** It shows no "before", so say in the report what looked different. A file no story shows needs a story or a picture of its own; a change of this shell always needs pictures, light and dark.
- **End it.** The address lives as long as the command. Stop the command once the owner has looked, or where nobody will: at the latest before you report the work as done.

## The server for agents

- **One port, for the main checkout.** `dev` asks for port 8112, which `.mcp.json` and `.codex/config.toml` name, only where `.git` is a folder. In a worktree, where it is a file, Storybook takes any free port, so the address never answers for another checkout.
- **`refusePages`** turns away what a web page sends. `@storybook/addon-mcp` lets in the pages of every server on this machine, and Vite tells the browser that they may read the answer.
- **Looked at in 11.1.0:** it listens where Storybook does. It reports its use only with telemetry on, and it fetches only from other Storybooks that `refs` names: there are none.

## Traps

- **Wait for the browser through `awaited`**, which names what it waits for and gives it a limit. A limit in the page does nothing for a page stuck in a script: `watchPage` watches from Node.
- **Never hold `performance.now()` still in a story.** React, Vitest and Playwright's part of the page go by it. Hold the clock the part itself reads.
- **Storybook reads `.storybook/` as text.** It takes `tags` only from a call of a function named `definePreview`, imported from a path with `storybook` in it, and only where the value is written there. So the shell's functions keep Storybook's names, and each preview writes `tags: ['autodocs']` itself.
- **`storybook.lock`** in a `.storybook/` is written by Storybook and committed as it is.
- **The build sets `NODE_ENV` itself.** Under a test run's, React's JSX writes the path of every source file into the pages, which are public.
- **A build is never cached.** The contributors depend on the shell, so the shell's task cannot depend on them, and Turborepo would restore a Storybook of older stories. It takes about two seconds.
- **`dist/sources.json`** records what the pages were built from, hashed before the build; the assembler of the site refuses pages whose sources have changed since. It knows the workspaces that took part then, so one that has joined since goes unnoticed; the site's own build always builds the Storybook first.
- **`@typescript/native`** is TypeScript 7.1 for `docgenSpecifier` alone: 7.0, which checks the workspace, has no API to read a part's props with. It goes once the workspace is on 7.1.

## Raising the version

Every `storybook` and `@storybook/*` package has one exact version, here and in each contributor, and the Storybook skills are pinned to its tag ([`.agents/VENDORED.md`](../../.agents/VENDORED.md)): raise all of them together. Done when the suites here and every contributor's stories pass, and a run of `dev`, with its window opened in a browser, and of `build`, each with its connections watched, still reaches only this machine. `tests/app/preset.network.test.ts` holds it for the start of `dev` and its opened window: whatever that asks of another machine lands at a listener of the test and fails it. Read the source of `@storybook/addon-mcp` again for what it sends and listens on.
