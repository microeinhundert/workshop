import { Array, Function, Number, Option, String } from 'effect';
import { expect } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { Ground, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { FormRow } from '#src/shared/ui/form-row.tsx';
import { Switch } from '#src/shared/ui/switch.tsx';
import { TextField } from '#src/shared/ui/text-field.tsx';

/**
 * What a page asks for, three things beside each other in place of its facts.
 *
 * - The first is what the page is about, and has the most room.
 * - What it says is the name of the group, which a screen reader reads as it comes to it.
 * - One row is all a page has room for. A page that asks for more asks for too much.
 *
 * @summary Holds up to three things a page asks for, beside each other, in place of its facts; one row to a page.
 */
const meta = preview.meta({
  args: {
    children: (
      <>
        <TextField fault={Option.none()} fieldRef={null} help="Leave it empty for an Opening without a name." isDisabled={false} label="Artist" onChange={Function.constVoid} onEnter={Function.constVoid} value="Sigur Rós" />
        <TextField
          fault={Option.some('Shorten it by 120 characters.')}
          fieldRef={null}
          help="If the voice gets it wrong."
          isDisabled={false}
          label="Say it as"
          onChange={Function.constVoid}
          onEnter={Function.constVoid}
          value={String.repeat('See-ur Rose ', 20)}
        />
        <Switch help="Plays before every Show." isOn label="Opening" onTurn={Function.constVoid} />
      </>
    ),
    label: 'The Opening',
  },
  component: FormRow,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Form row',
});

/**
 * The least there is between two things beside each other, in pixels.
 */
const LEAST_GAP = 16;

/**
 * Two fields and a switch, with the longest sentence each may have below it.
 */
export const Three = meta.story({
  tags: ['picture'],
});

Three.test('is a group with its name', async ({ canvas }) => {
  await expect(
    canvas.getByRole('group', {
      name: 'The Opening',
    }),
  ).toBeInTheDocument();
});

Three.test('keeps its columns apart in the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  const helps = Array.map(['Leave it empty for an Opening without a name.', 'Shorten it by 120 characters.', 'Plays before every Show.'], (help) => {
    return canvas.getByText(help).getBoundingClientRect();
  });

  const gaps = Array.zipWith(helps, Array.drop(helps, 1), (help, next) => {
    return next.left - help.right;
  });

  await expect(gaps).toHaveLength(2);
  await expect(Array.every(gaps, Number.isGreaterThanOrEqualTo(LEAST_GAP))).toBe(true);
  await expect(document.documentElement.scrollWidth).toBe(960);
});

Three.test('has all it asks for on one line', async ({ canvas }) => {
  const [artist, sayAs] = Array.map(canvas.getAllByRole('textbox'), (field) => {
    return field.getBoundingClientRect();
  });

  const control = canvas.getByRole('switch').getBoundingClientRect();

  await expect(sayAs?.top).toBe(artist?.top);
  await expect(control.top).toBe(artist?.top);
  await expect(control.height).toBe(artist?.height);
});
