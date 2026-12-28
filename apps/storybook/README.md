# @microeinhundert/storybook

The Storybook shell: one [Storybook](https://storybook.js.org) for the interface parts of every project. It holds what is the same for all of them (Storybook's version and settings, the toolbar, the tests every story runs as, the comparison of pictures and the checks of a design system) and shows the stories of every workspace that takes part under the name of its project. It is private and names no project: it finds the workspaces that take part by their `.storybook/` folder.

## Usage

At the repository's root:

```sh
npm run storybook         # open every project's stories, redrawn as you edit a part, a story or a stylesheet
npm run storybook:build   # build them as static pages, into apps/storybook/dist/pages/
npm run storybook:review  # show the stories of what your branch changed, until you end it
```

A workspace takes part with a development dependency on `@microeinhundert/storybook` and on `storybook` in the version of this package, and these files. Nothing changes here.

`.storybook/main.ts`:

```ts
import { defineMain } from '@microeinhundert/storybook/main';

export default defineMain(import.meta.dirname);
```

`.storybook/preview.ts`, with the workspace's own stylesheet, ground and window sizes:

```ts
import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: '#ffffff',
  styles,
  tags: ['autodocs'],
  windows: { small: { height: 600, name: 'Smallest window', width: 960 } },
});
```

`vite.config.ts` runs the stories beside the workspace's other tests, and takes over the lint exemptions they need:

```ts
import { STORIES_EXEMPTIONS, storiesProject } from '@microeinhundert/storybook/vite';

// exemptions: [...STORIES_EXEMPTIONS, …]
// test.projects: [{ extends: true, test: { name: 'app' } }, storiesProject(import.meta.dirname)]
```

`package.json` imports `.storybook/` as `#.storybook/*`, and its scripts turn Storybook's telemetry off themselves:

```json
"storybook": "STORYBOOK_DISABLE_TELEMETRY=1 storybook dev --no-version-updates",
"storybook:tools": "STORYBOOK_DISABLE_TELEMETRY=1 storybook tools",
"test": "STORYBOOK_DISABLE_TELEMETRY=1 vp test"
```

A story stands beside its part, in `<part>.stories.tsx`. A page that belongs to no part, as one about the tokens, stands in `.storybook/pages/`. Storybook reads the `title` from the text, and the folders of the workspace come before it:

```tsx
import preview from '#.storybook/preview.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';

/**
 * What a person presses.
 *
 * @summary Starts a command; to open another page, take the link.
 */
const meta = preview.meta({ args: { label: 'Start' }, component: ActionButton, title: 'Parts/Action button' });

export const Main = meta.story({ tags: ['picture'] });

Main.test('tells of a press', async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button'));
  await expect(args.onPress).toHaveBeenCalledOnce();
});
```

The line after `@summary` is what an agent chooses the part by: what it is for, when to take it and, where two are close, when to take the other. It is one line, and says nothing of the look. Everything above it is shown on the part's docs page.

One test file registers the checks of the workspace's design system:

```ts
import { designSystemSuite } from '@microeinhundert/storybook/testing';

designSystemSuite({ directory: `${import.meta.dirname}/../..`, parts: 'src/shared/ui', tokens: 'src/shared/ui/tokens.css' });
```

It fails on a part without stories, on one whose stories have no `@summary` over `meta`, and on a colour, a size or a duration that a stylesheet in `parts` writes out where a token belongs. Only the stylesheet that defines the `tokens` may.

The Storybook is online as a part of the documentation's site, at `/storybook/`, and is released with it. The workspace is listed under `bundles` in the site's release configuration (`apps/docs/release.config.ts`), and a change to it adds a changeset naming `@microeinhundert/docs`, or an empty one where nothing on the site changes. The repository's release check refuses a pull request without it.

## Reference

### What a story is tested for

Every story is a test in headless Chromium, in the workspace's own `npm test`:

- It renders, and its `play` and its `.test()`s pass.
- Its accessibility holds, by [what the next section lists](#what-is-tested-of-accessibility).
- **Its picture is the one kept**, where the story has the tag `picture`, in the workspace's `tests/pictures/`, pixel by pixel. Give the tag to the story that says most about a part, so that the pictures stay few. Only a Mac compares pictures: another system draws the same text with other edges. A tagged story without a picture gets one and fails once: look at it, then commit it. To accept a change, run the stories with `--update` (`npm test -- run --project stories --update`), look at what changed in `git diff`, and commit it. A `.test()` has no picture of its own.

No story can hold the run up. What the shell asks of the browser has 10 seconds, and a failure says what was waited for. A page that says nothing for two minutes, as one stuck in a loop, is closed from outside: the run then fails and names the story.

### What is tested of accessibility

`storiesProject` brings all of it, without a line of the workspace's own. A failed story names the rule, the place and the setting.

- **[axe](https://github.com/dequelabs/axe-core) breaks no rule and leaves none open**, for each story and each `.test()`. Where axe cannot decide, as with words over a picture, the story fails too, until someone has looked into it and says what proves it (below).
- **Every setting of the reader's system.** axe runs over each story again with higher contrast, in forced colours and with reduced motion. A story shows a screen in one window size, so that is one size per setting.
- **The keyboard.** Real presses of Tab take the focus from before the story to behind it. It stops at everything that can be worked, in the order in which that is read out and in which it stands in the window, and comes out again. A dialog may keep it.
- **The focus shows.** At each stop the pixels round the element are compared with and without the focus: at least 48 change by a contrast of 3 : 1. That is asked in forced colours, too, where a browser leaves out every shadow.
- **A message is read out once.** The live regions are listened to for as long as the story and its `play` run. The same words after another press of a key or the pointer answer that press and are no repeat; said again with nothing done in between, they fail the story.
- **What a screen reader is given stays the same.** The roles, names and states of each story are kept in the workspace's `tests/accessibility/<story>.txt`, with what is read out by itself at the end. A new story gets its file on a Mac. A change fails: look at the difference, then accept it with `--update`, as with a picture. A story with a finding is compared in the same run, and nothing is written for it, with `--update` either, until the finding is repaired.

A place axe cannot decide is answered in the story's parameters, or in `undecided` of the workspace's `definePreview` where the part is on many screens. A story's own answer fails once axe no longer asks for it:

```tsx
export const Figure = meta.story({
  parameters: {
    undecided: [{ reason: 'The page Colour measures each colour of it on the ground.', rule: 'color-contrast', target: '.figure' }],
  },
});
```

To press a key in a `.test()`, call `pressKeys('{ArrowRight}')` of `@microeinhundert/storybook/keys`. The `userEvent` of a story only tells the page of a key: a slider does not move by it, and a link is not followed. A test that hangs on that, or on forced colours, fails in a reader's browser, so tag it `tags: ['!dev']`: it is tested and not listed. Storybook reads the tag from the text, so it is written at the test and not shared.

The rules of axe that run are those of WCAG 2.0 to 2.2 A and AA, its best practices, and seven it leaves out by itself: the size of a target, a label that is part of the name, the orientation of the screen, the role of what takes the focus, a paragraph that looks like a heading, and the caption and headers of a table. Left out are:

- `region`, since a part in its story stands in no landmark: its page brings it.
- What says something of a whole page, such as its title and language: axe is asked about the story, and the page round it is Storybook's. The app has to hold its own.
- WCAG AAA, `hidden-content`, which only says that something is hidden, and the rules axe has given up.
- The contrast in forced colours, where the colours are the reader's and axe measures the page's.

**What no test here says** is how it is to use a screen with a screen reader. The tests hold what a browser gives one, and not what it makes of it: nobody has listened with VoiceOver. The kept text also leaves out descriptions and the words of a slider's value, which a part's own test asks for.

### The look

The window round the stories and the docs pages have the look of the site they are a part of, from [`@microeinhundert/site-look`](../../packages/site-look/README.md): ink on paper, hairlines, one accent and its typeface. It names no project, and both halves follow the system of whoever reads, light or dark, also while the Storybook is open. The ground behind a story stays the one its workspace gives.

- **The name of the repository** stands at the top left, from the `name` in the root `package.json`. In the Storybook of the site an arrow stands before it, and both lead up to the site.
- **The stories get the room.** The panel with the controls and the checks is closed until you open it (`⌥ A`), and Storybook remembers how you left it.
- **A story with a window size of its own is shown whole.** Where your window is smaller, the story is made smaller as a picture is, and still has the size it asks for.

### A story in a page of the docs

The projects' docs show single stories, live, with [`<Story>`](../docs/README.md#a-story-in-a-page). There a story is a picture: its page holds the frame `inert`, and a story in such a frame takes no focus, whatever it or its `play` asks for. The docs name a story by its id, so one that is renamed or removed fails their build until the page names another.

### The toolbar

| Entry           | What it does                                                                                 |
| --------------- | -------------------------------------------------------------------------------------------- |
| Viewport        | Shows the story in one of the workspace's window sizes.                                      |
| Higher contrast | Applies what the stylesheet does under `prefers-contrast: more`, or `no-preference`.         |
| Reduced motion  | Applies what the stylesheet does under `prefers-reduced-motion: reduce`, or `no-preference`. |

A story sets the same as `globals`: `viewport`, `contrast`, `motion` and `forcedColors`. In the tests the browser itself then has that feature, for scripts too. In the Storybook you open, a page cannot change its browser, so the toolbar rewrites the conditions of the stylesheets instead: a script that asks `matchMedia` still hears what your system says, and forced colours show only where your system forces them.

### What leaves this machine

Nothing: no usage data, crash reports, version checks or news, and no fonts or pictures from elsewhere. The settings say so, and the scripts set `STORYBOOK_DISABLE_TELEMETRY=1` besides, since Storybook reports its start before it has read its settings.

### What agents ask

In the main checkout `npm run storybook` runs at `http://127.0.0.1:8112/`, and agents ask it there, at `/mcp`, for the parts, their props and their stories. It answers this machine alone and no web page. In a worktree it takes any free port. The built Storybook has no such server.

### The review of a change

`npm run storybook:review` compares the working copy with where the branch left `origin/main`, commits and open changes alike, and prints the address of a page with every story those files are part of. `-- --since <branch, tag or commit>` compares with another point. The page is on this machine alone and is gone when you end the command (Ctrl+C).

- The stories are live and as they are now; how they were before is not on the page. The comparison of pictures shows both.
- A changed stylesheet, component, picture or typeface that no story shows is named in the terminal and at the head of the page. A change of this package, such as its theme, is named the same way: it changes the window round the stories, which a review cannot show.
- A change of a workspace's own `.storybook/preview.ts` brings in all its stories. A change of its `main.ts` is not looked at, and neither is a file that is gone.
- If no story shows any of the change, the command says so and starts nothing.

### Entries

| Entry       | Reason                                                                               |
| ----------- | ------------------------------------------------------------------------------------ |
| `./main`    | Loaded by Storybook in Node: `defineMain`.                                           |
| `./keys`    | Bundled for the browser, into stories: `pressKeys`.                                  |
| `./preview` | Bundled for the browser: `definePreview`.                                            |
| `./preset`  | Loaded by Storybook as an addon, which `defineMain` names: the look of its window.   |
| `./vite`    | Loaded by a workspace's `vite.config.ts`: `storiesProject` and `STORIES_EXEMPTIONS`. |
| `./stories` | Loaded by a build in Node: `storyIds`, the id of every story, read without a build.  |
| `./testing` | Loaded by a workspace's tests: `designSystemSuite`.                                  |

## Limits

- The code of a story on a docs page is light on dark in both schemes: Storybook draws it so and takes no other setting.
- The stories run as tests only in their own workspace, so the button that runs them is in that workspace's Storybook (`npm run storybook` in its folder) and not in the one of all.
- On a docs page each story stands in a frame of its own, since a stylesheet styles the whole document it is in. The frame is a window 600 pixels high, of which the page shows as much as the story fills; a story that fills a window says how high it is in `parameters.docs.story.height`. The page therefore lists a part's props and has no controls; those are on the page of each story.
- A part's stylesheet that the part imports itself stays in the page after its story, also in the Storybook of all projects. Two projects whose parts share a class name would style each other's.
- A story that sets its window size in `globals` has it for good: the toolbar cannot change it there.
- A picture is as good as the Mac that drew it: a new version of macOS may draw the system's face anew, and the pictures are then drawn again.

## Development

The suites build a Storybook of two small workspaces in `tests/fixtures/repository/` and open it in Chromium (`npx playwright install --only-shell chromium`, once). They also run the stories of `tests/fixtures/faulty/`, each of which has one fault of accessibility, and hold what the shell says of it. Contributors read [`AGENTS.md`](AGENTS.md).
