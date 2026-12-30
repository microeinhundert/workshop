import { pressKeys } from '@microeinhundert/storybook/keys';
import { type ComponentProps, type ReactElement, useState } from 'react';
import { expect, fn } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { FORCED_COLORS, Ground, REDUCED_MOTION, Row } from '#.storybook/surroundings.tsx';
import { Switch } from '#src/shared/ui/switch.tsx';

/**
 * A switch that keeps where it was turned to, as a page does.
 */
const KeptSwitch = ({ isOn, onTurn, ...props }: ComponentProps<typeof Switch>): ReactElement => {
  const [isKeptOn, setIsKeptOn] = useState(isOn);

  return (
    <Switch
      {...props}
      isOn={isKeptOn}
      onTurn={(next) => {
        onTurn(next);
        setIsKeptOn(next);
      }}
    />
  );
};

/**
 * Something that is on or off, and holds at once.
 *
 * - The label names what is on or off, never the act: "Opening", not "Turn the Opening off".
 * - The word beside it says which of the two holds, so that neither colour nor side has to.
 * - It is for a setting that stays. What happens once is a button.
 *
 * @summary Turns a setting that stays on or off, and holds at once; what happens once is a button.
 */
const meta = preview.meta({
  args: {
    help: 'Plays before every Show.',
    isOn: true,
    label: 'Opening',
    onTurn: fn<(isOn: boolean) => void>(),
  },
  component: Switch,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  render: (args) => {
    return <KeptSwitch {...args} />;
  },
  title: 'Parts/Switch',
});

/**
 * It is on: its track is filled, and its knob at the end.
 */
export const On = meta.story();

On.test('is a switch by its label, its help and what holds', async ({ canvas }) => {
  const control = canvas.getByRole('switch', {
    name: 'Opening',
  });

  await expect(control).toBeChecked();
  await expect(control).toHaveAccessibleDescription('Plays before every Show.');
});

On.test('is reached and turned with the keyboard, and shows where it is', async ({ args, canvas, step }) => {
  const control = canvas.getByRole('switch');

  await step('Tab goes to it and draws a line round its track', async () => {
    await pressKeys('{Tab}');
    await expect(control).toHaveFocus();
    await expect(getComputedStyle(control.nextElementSibling ?? control).outlineStyle).toBe('solid');
  });

  await step('the space bar turns it off', async () => {
    await pressKeys(' ');
    await expect(args.onTurn).toHaveBeenLastCalledWith(false);
    await expect(control).not.toBeChecked();
    await expect(canvas.getByText('Off')).toBeVisible();
  });

  await step('and on again', async () => {
    await pressKeys(' ');
    await expect(args.onTurn).toHaveBeenLastCalledWith(true);
    await expect(control).toBeChecked();
  });
});

On.test('takes a press on 44 pixels, on its word and its label too', async ({ args, canvas, userEvent }) => {
  const control = canvas.getByRole('switch').getBoundingClientRect();
  const word = canvas.getByText('On').getBoundingClientRect();

  await expect(control.height).toBeGreaterThanOrEqual(44);
  await expect(control.right).toBeGreaterThanOrEqual(word.right);
  await userEvent.click(canvas.getByText('Opening'));
  await expect(args.onTurn).toHaveBeenCalledWith(false);
});

On.test(
  'has a frame in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    const control = canvas.getByRole('switch');

    await expect(getComputedStyle(control.nextElementSibling ?? control).borderBlockStartStyle).toBe('solid');
  },
);

On.test('jumps to its other side where less motion is asked for', REDUCED_MOTION, async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('switch'));
  await expect(document.getAnimations()).toHaveLength(0);
});

/**
 * It is off: an empty track, and its knob at the beginning.
 */
export const Off = meta.story({
  args: {
    isOn: false,
  },
});

/**
 * Both beside each other: they differ in filling, side and word.
 */
export const Sides = meta.story({
  render: ({ isOn: _isOn, ...args }) => {
    return (
      <Row>
        <KeptSwitch {...args} isOn label="Opening" />
        <KeptSwitch {...args} isOn={false} label="Announcement" />
      </Row>
    );
  },
  tags: ['picture'],
});
