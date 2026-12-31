import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Folded } from '#src/shared/ui/folded.tsx';

/**
 * What most readers can do without. The label says what a press shows.
 *
 * @summary Folds away what is not needed at once; what must be read before a step stays in sight instead.
 */
const meta = preview.meta({
  args: {
    children: 'What was folded away.',
    label: 'Show earlier',
  },
  component: Folded,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Folded',
});

/**
 * As it stands on the page at first.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('opens and closes at a press', async ({ canvas, step, userEvent }) => {
  const button = canvas.getByRole('button', {
    name: 'Show earlier',
  });

  await step('A press shows what was folded away', async () => {
    await userEvent.click(button);
    await expect(canvas.getByText('What was folded away.')).toBeVisible();
  });

  await step('the next press folds it away again', async () => {
    await userEvent.click(button);
    await expect(canvas.getByText('What was folded away.')).not.toBeVisible();
  });
});

Main.test('opens with the keyboard and keeps the focus', async ({ canvas }) => {
  await pressKeys('{Tab}{Enter}');
  await expect(canvas.getByText('What was folded away.')).toBeVisible();
  await expect(canvas.getByRole('button')).toHaveFocus();
});

Main.test('takes a mouse press on its words alone', async ({ canvas }) => {
  await expect(canvas.getByRole('button').getBoundingClientRect().height).toBeLessThanOrEqual(24);
});

/**
 * A label that takes more than one line, with a word that is wider than its place.
 */
export const LongLabel = meta.story({
  args: {
    label: 'Show what was written about the Bestellannahmeschlusszeitenverschiebungsankündigungsformular',
  },
  decorators: [
    (Story) => {
      return (
        <div
          style={{
            inlineSize: 240,
          }}
        >
          <Story />
        </div>
      );
    },
  ],
  name: 'Long label',
  tags: ['picture'],
});

LongLabel.test('stays in its place', async ({ canvas }) => {
  await expect(canvas.getByRole('button').getBoundingClientRect().width).toBeLessThanOrEqual(240);
});

/**
 * The name of something, which looks as its heading does.
 */
export const InHeading = meta.story({
  args: {
    inHeading: (label) => {
      return (
        <h3
          style={{
            fontSize: 'var(--text-name)',
            lineHeight: 'var(--line-name)',
            marginBlock: 16,
          }}
        >
          {label}
        </h3>
      );
    },
    label: 'Taste the new cakes',
  },
  name: 'In a heading',
  tags: ['picture'],
});

InHeading.test('is a heading that opens at a press', async ({ canvas, userEvent }) => {
  await expect(
    canvas.getByRole('heading', {
      name: 'Taste the new cakes',
    }),
  ).toBeVisible();

  await userEvent.click(canvas.getByRole('button'));
  await expect(canvas.getByText('What was folded away.')).toBeVisible();
});
