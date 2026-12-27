import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { StageName } from '#src/shared/ui/stage-name.tsx';

/**
 * The name as the page of a screen holds it, in full light unless a story says otherwise.
 */
const meta = preview.meta({
  args: {
    light: 'full',
    lit: 1,
  },
  component: StageName,
  decorators: [
    (Story) => {
      return (
        <main>
          <Story />
        </main>
      );
    },
  ],
  parameters: {
    layout: 'fullscreen',
  },
});

/**
 * The Stage plays.
 */
export const Full = meta.story();

/**
 * The Stage is not here yet.
 */
export const Absent = meta.story({
  args: {
    light: 'absent',
    lit: 0,
  },
});

/**
 * Four tenths of the Stage have arrived.
 */
export const Arriving = meta.story({
  args: {
    light: 'arriving',
    lit: 0.4,
  },
});

/**
 * In the smallest window the Launcher opens in, whose width the name still fills.
 */
export const SmallestWindow = Full.extend({
  globals: {
    viewport: {
      value: 'small',
    },
  },
  play: async () => {
    await expect([window.innerWidth, window.innerHeight]).toStrictEqual([960, 600]);
  },
});

/**
 * For a reader who asks for higher contrast: the blank letters stand out more from the ground.
 */
export const HigherContrast = Absent.extend({
  globals: {
    contrast: 'more',
  },
  play: async () => {
    await expect(getComputedStyle(document.documentElement).getPropertyValue('--color-blank')).toBe('#55555b');
  },
});

/**
 * In the reader's own palette, where the letters are plain text.
 */
export const ForcedColors = Full.extend({
  globals: {
    forcedColors: 'active',
  },
  play: async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByText('Perihelion')).backgroundImage).toBe('none');
  },
});

/**
 * For a reader who asks for less motion: nothing sweeps over the name.
 */
export const ReducedMotion = Full.extend({
  globals: {
    motion: 'reduce',
  },
  play: async ({ canvasElement }) => {
    const shade = canvasElement.querySelector('.name-shade');

    await expect(shade && getComputedStyle(shade, '::before').animationName).toBe('none');
  },
});
