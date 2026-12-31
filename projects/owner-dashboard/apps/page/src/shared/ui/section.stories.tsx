import { Option } from 'effect';
import { expect } from 'storybook/test';

import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import { Section } from '#src/shared/ui/section.tsx';

/**
 * A part of the page. The menu leads to it by its anchor, and a screen reader finds it by its title.
 *
 * @summary Holds one part of the page under its name; what stands inside takes parts of its own.
 */
const meta = preview.meta({
  args: {
    anchor: 'example',
    children: 'What the part holds.',
    lead: Option.none(),
    title: 'Log',
  },
  component: Section,
  decorators: [inBand],
  title: 'Parts/Section',
});

/**
 * With a short name, as every part of the page has.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('is a region with its name', async ({ canvas }) => {
  await expect(
    canvas.getByRole('region', {
      name: 'Log',
    }),
  ).toBeVisible();
});

/**
 * With a sentence that says how to read it.
 */
export const WithLead = meta.story({
  args: {
    lead: Option.some('The newest stands first.'),
  },
  name: 'With a lead',
  tags: ['picture'],
});

/**
 * A name that takes more than one line.
 */
export const LongName = meta.story({
  args: {
    title: 'Decided without you while the longest of all shows was being built and nobody was there to ask',
  },
  name: 'Long name',
});
