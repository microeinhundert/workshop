# @microeinhundert/storybook

This app is the Storybook shell: one [Storybook](https://storybook.js.org) for the interface parts of every project. The app is private.

- It contains what is the same for every project: the version and settings of Storybook, the toolbar, the tests of each story, the comparison of pictures, and the checks of a design system.
- It shows the stories of each workspace that takes part, below the name of its project.

The shell names no project.

## Usage

Run these commands at the repository root:

```sh
npm run storybook         # open every project's stories, redrawn as you edit a part, a story or a stylesheet
npm run storybook:build   # build them as static pages, into apps/storybook/dist/pages/
npm run storybook:review  # show the stories of what your branch changed, until you end it
```

To let a workspace take part, add the files below. You change nothing in the shell. Add development dependencies on `@microeinhundert/storybook` and on `storybook`, in the version that this package uses.

`.storybook/main.ts`:

```ts
import { defineMain } from '@microeinhundert/storybook/main';

export default defineMain(import.meta.dirname);
```

`.storybook/preview.ts`, with the stylesheet, the background and the window sizes of the workspace. If the stylesheet has a light and a dark scheme, give the token of the background and not a fixed colour:

```ts
import { definePreview } from '@microeinhundert/storybook/preview';

import styles from '#src/app/app.css?inline';

export default definePreview({
  ground: 'var(--color-ground)',
  styles,
  tags: ['autodocs'],
  windows: { small: { height: 600, name: 'Smallest window', width: 960 } },
});
```

`vite.config.ts` runs the stories beside the other tests of the workspace, and adds the lint exemptions that they need:

```ts
import { STORIES_EXEMPTIONS, storiesProject } from '@microeinhundert/storybook/vite';

// exemptions: [...STORIES_EXEMPTIONS, …]
// test.projects: [{ extends: true, test: { name: 'app' } }, storiesProject(import.meta.dirname)]
```

`package.json` imports `.storybook/` as `#.storybook/*`. Its scripts turn off the telemetry of Storybook:

```json
"storybook": "STORYBOOK_DISABLE_TELEMETRY=1 storybook dev --no-version-updates",
"storybook:tools": "STORYBOOK_DISABLE_TELEMETRY=1 storybook tools",
"test": "STORYBOOK_DISABLE_TELEMETRY=1 vp test"
```

If a part has no space of its own around it, give its `meta` the parameter `layout: 'padded'`. Its text then does not touch the edge of the window. Do not use it for a part that fills the window.

Put a story beside its part, in `<part>.stories.tsx`. Put a page that belongs to no part, such as one about the tokens, in `.storybook/pages/`. Storybook reads the `title` from the source text:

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

An agent selects a part by the line after `@summary`. Say what the part is for and when to use it. If two parts are similar, say when to use the other one. Do not describe the look.

One test file registers the checks of the workspace's design system:

```ts
import { designSystemSuite } from '@microeinhundert/storybook/testing';

designSystemSuite({ directory: `${import.meta.dirname}/../..`, parts: 'src/shared/ui', tokens: 'src/shared/ui/tokens.css' });
```

**Releases.** The docs site serves the Storybook at `/storybook/`, and both are released together. List the workspace under `bundles` in `apps/docs/release.config.ts`. For a change to the workspace, add a changeset that names `@microeinhundert/docs`. If nothing on the site changes, add an empty changeset.

## Reference

### What a story is tested for

Every story is a test in headless Chromium, in the `npm test` of its workspace:

- **It renders.** Its `play` and its `.test()`s pass.
- **It is accessible.** [The next section](#what-is-tested-of-accessibility) lists the checks.
- **It looks the same.** This applies to a story with the tag `picture`. The test compares it, pixel by pixel, with the picture in `tests/pictures/` of the workspace. Only a Mac compares pictures, because another system draws text differently. A `.test()` has no picture of its own.

Keep the number of pictures small: give the tag to the story that shows most of a part. A story with the tag but without a picture gets one and fails once. Look at the picture, then commit it.

To accept a change to a picture:

1. Run the stories with `--update`: `npm test -- run --project stories --update`.
2. Look at the change in `git diff`.
3. Commit it.

No story can block the run. Each request of the shell to the browser has 10 seconds, and a failure says what the shell waited for. If a page does not answer for two minutes, for example because of an endless loop, the shell closes it. The run then fails and names the story.

### What is tested of accessibility

`storiesProject` brings all these checks. The workspace adds nothing. A failure names the rule, the place and the setting.

- **[axe](https://github.com/dequelabs/axe-core) finds no problem**, in each story and each `.test()`. If axe cannot decide, for example for text over a picture, the story also fails. See [below](#what-axe-cannot-decide).
- **Every setting of the system works.** axe checks each story again with higher contrast, in forced colours, with reduced motion and on a dark system. Each check uses the one window size of the story.
- **The keyboard works.** The test presses Tab from before the story to after it. The focus must stop at every control and must leave the story again. The order must be the reading order and the order in the window. A dialog can keep the focus.
- **The focus is visible.** At each stop, the test compares the pixels around the element with and without the focus. At least 48 pixels must change, with a contrast of 3 : 1. The test also does this in forced colours, where a browser draws no shadow.
- **A message is read out once.** The test listens to the live regions while the story and its `play` run. The same words fail the story if nothing happened between them. After another press of a key or the pointer, they are not a repeat.
- **The information for a screen reader stays the same.** `tests/accessibility/<story>.txt` of the workspace contains the roles, names and states of each story, and at the end what is read out. A Mac writes the file for a new story. A change fails the test: look at the difference, then accept it with `--update`. While a story has another accessibility problem, the test compares its file but does not write it, also with `--update`.

To press a key in a `.test()`, call `pressKeys('{ArrowRight}')` of `@microeinhundert/storybook/keys`. The `userEvent` of a story only sends the event to the page: it does not move a slider or follow a link.

A test that depends on `pressKeys`, on forced colours or on the dark scheme fails in the browser of a reader. Give it `tags: ['!dev']`. It is then tested but not listed. Write the tag at the test itself, because Storybook reads it from the source text.

### What axe cannot decide

If axe cannot decide, look at the place yourself. Then write the answer and its proof in the parameters of the story. If the part is on many screens, write it in `undecided` of the workspace's `definePreview`. When axe no longer asks, the answer in a story fails, so remove it:

```tsx
export const Figure = meta.story({
  parameters: {
    undecided: [{ reason: 'The page Colour measures each colour of it on the ground.', rule: 'color-contrast', target: '.figure' }],
  },
});
```

The checks use these rules of axe:

- WCAG 2.0 to 2.2, levels A and AA, and the best practices;
- seven rules that axe does not run by default:
  - the size of a target, and a label that is part of the name;
  - the orientation of the screen;
  - the role of an element that takes the focus;
  - a paragraph that looks like a heading;
  - the caption and the headers of a table.

The checks do not use:

- `region`, because a part in a story has no landmark. Its page has one.
- Rules about a whole page, such as its title and language. The page around a story belongs to Storybook. The app must check its own pages.
- WCAG AAA, the rules that axe has deprecated, and `hidden-content`, which only says that something is hidden.
- The contrast in forced colours. The reader sets those colours, but axe measures the colours of the page.

**No test shows how it is to use a screen with a screen reader.** The tests check what a browser gives to a screen reader, not what the screen reader does with it. Nobody has tested with VoiceOver. The text file also does not contain descriptions and the text of a slider's value. Test those in the part itself.

### A story in a page of the docs

The docs of a project can show a story, live, with [`<Story>`](../docs/README.md#a-story-in-a-page). There a story is only a picture. The frame is `inert`, so the story takes no focus. The docs name a story by its id. If you rename or remove the story, the build of the docs fails until the page names another one.

### The settings of a story

In `globals`, a story can set what the toolbar offers: `viewport`, `contrast` and `motion`. It can also set `forcedColors` and `colorScheme`.

- **In the tests**, the browser itself has the setting, also for scripts.
- **In the open Storybook**, a page cannot change its browser. The toolbar changes the conditions of the stylesheets instead. A script that asks `matchMedia` still gets the setting of your system. Forced colours and the dark scheme show only if your system uses them.

### What leaves this machine

Nothing leaves this machine: no usage data, crash reports, version checks or news. Fonts and pictures come only from this machine. The scripts also set `STORYBOOK_DISABLE_TELEMETRY=1`, because Storybook reports its start before it reads its settings.

### What agents ask

In the main checkout, `npm run storybook` runs at `http://127.0.0.1:8112/`. Agents ask it at `/mcp` for the parts, their props and their stories. It answers only this machine, and no web page. In a worktree it uses any free port.

### The review of a change

`npm run storybook:review` shows the stories of what your branch changed. It compares the working copy, with commits and open changes, with the commit where the branch left `origin/main`. It then prints the address of a page with the stories of the changed files. To compare with another point, add `-- --since <branch, tag or commit>`. The page is only on this machine. It is gone when you end the command (Ctrl+C).

- The stories are live and show the state after the change. The comparison of pictures shows the state before it.
- The terminal and the top of the page name each change that no story shows, also a change to this package.
- The review does not look at a change to the `main.ts` of a workspace or at a deleted file.

## Limits

- The code of a story on a docs page is light on dark in both colour schemes. Storybook has no setting for this.
- The stories run as tests only in their own workspace. The button that runs them is only in that workspace's Storybook (`npm run storybook` in its folder).
- On a docs page, each story is in its own frame with a height of 600 pixels, because a stylesheet affects a whole document. If a story fills a window, set its height in `parameters.docs.story.height`. The docs page has no controls. The page of each story has them.
- If a part imports its own stylesheet, that stylesheet stays in the page after the story, also in the Storybook of all projects. If two projects use the same class name, each affects the other.
- If a story sets its window size in `globals`, the toolbar cannot change the size.
- A picture depends on the Mac that drew it. A new version of macOS can draw the system font differently. You must then draw the pictures again.

## Development

The suites build a Storybook of two small workspaces in `tests/fixtures/repository/` and open it in Chromium. Install Chromium once: `npx playwright install --only-shell chromium`. The suites also run the stories in `tests/fixtures/faulty/`. Each has one accessibility fault, and the suites check what the shell reports. Contributors read [`AGENTS.md`](AGENTS.md).
