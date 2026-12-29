import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { EmptyWindow, FORCED_COLORS, HIGHER_CONTRAST, REDUCED_MOTION, SMALLEST_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { Name } from '#src/shared/ui/name.tsx';

/**
 * The name of the app, as wide as the window, with the Stage in its letters. How much of the picture is there says how
 * much of the Stage there is, and how bright it is says what the Stage does.
 *
 * - It is on every screen, whole over a poster and cropped below a page, and travels between the two.
 * - Its light shows only what is so. It is no loader and no decoration: what nobody knows stays unlit.
 * - The title says the same in words, since not everybody sees the light.
 * - Nothing is ever laid over its letters but the timeline.
 *
 * @summary Tells on every screen what the Stage does and how much of it there is; the title says it in words.
 */
const meta = preview.meta({
  args: {
    light: {
      kind: 'lit',
    },
    place: 'whole',
  },
  component: Name,
  decorators: [
    (Story) => {
      return (
        <EmptyWindow>
          <Story />
        </EmptyWindow>
      );
    },
  ],
  parameters: WINDOW_PARAMETERS,
  title: 'Parts/Name',
});

/**
 * In full light: the Stage is ready.
 */
export const Lit = meta.story();

Lit.test('is as wide as the smallest window without its margins', SMALLEST_WINDOW, async ({ canvas }) => {
  const word = canvas.getAllByText('Perihelion')[0]?.getBoundingClientRect();

  // The face leaves a little room beside the first and the last letter, which stands in the margins. What stands in for
  // the Mac's face where that is missing may be a little narrower, never wider.
  await expect(word?.width).toBeGreaterThan(960 * 0.92);
  await expect(word?.width).toBeLessThan(960 * (1 - 0.0278));
});

Lit.test(
  'is a plain word in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getAllByText('Perihelion')[0] ?? document.body, '::after').display).toBe('none');
  },
);

/**
 * Lit from the left as far as the download is, with a bright edge.
 */
export const Filling = meta.story({
  args: {
    light: {
      kind: 'fill',
      part: 0.42,
    },
  },
  tags: ['picture'],
});

/**
 * The same turned down: what fills it rests, as a paused Opening does.
 */
export const FillingLow = meta.story({
  args: {
    light: {
      kind: 'fill-low',
      part: 0.42,
    },
  },
  name: 'Filling low',
});

/**
 * Unlit letters along which a dim light passes: nothing is known yet.
 */
export const Absent = meta.story({
  args: {
    light: {
      kind: 'absent',
    },
  },
});

Absent.test('stands still where less motion is asked for', REDUCED_MOTION, async () => {
  await expect(document.getAnimations()).toHaveLength(0);
});

Absent.test('stands out more in higher contrast', HIGHER_CONTRAST, async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getAllByText('Perihelion')[0] ?? document.body).color).toBe('rgb(85, 85, 91)');
});

/**
 * All of it is there, but without its colours yet: the Stage is unpacked.
 */
export const Packed = meta.story({
  args: {
    light: {
      kind: 'packed',
    },
  },
});

/**
 * Its light comes up from the middle, as slowly as the Stage takes to start.
 */
export const Rising = meta.story({
  args: {
    light: {
      kind: 'rising',
    },
  },
});

/**
 * Lit up to the moment the Show is at.
 */
export const AtTheLine = meta.story({
  args: {
    light: {
      kind: 'line',
      part: 0.36,
    },
  },
  name: 'At the line',
});

/**
 * The same while the Show rests.
 */
export const AtTheLineLow = meta.story({
  args: {
    light: {
      kind: 'line-low',
      part: 0.36,
    },
  },
  name: 'At the line low',
});

/**
 * Turned down: the Stage has closed, and is still here.
 */
export const Low = meta.story({
  args: {
    light: {
      kind: 'low',
    },
  },
});

/**
 * Going dark: the Stage is asked to close.
 */
export const Falling = meta.story({
  args: {
    light: {
      kind: 'falling',
    },
  },
});

/**
 * The bare outline of the letters, below a page: something failed.
 */
export const Outline = meta.story({
  args: {
    light: {
      kind: 'outline',
    },
    place: 'cropped',
  },
});

/**
 * The plain letters, which leave all light to a warning.
 */
export const Unlit = meta.story({
  args: {
    light: {
      kind: 'unlit',
    },
    place: 'cropped',
  },
});

/**
 * Cropped by the lower edge of the window, below a page. Its light
 * is dimmed, so that it does not pull the eye from what is read.
 */
export const Cropped = meta.story({
  args: {
    place: 'cropped',
  },
});

Cropped.test('is passed over by a screen reader', async ({ canvas }) => {
  await expect(canvas.getAllByText('Perihelion')[0]?.closest('[aria-hidden="true"]')).toBeInTheDocument();
});
