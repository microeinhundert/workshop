import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect, waitFor, within } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import { coversNameAlone, DETAILS, openNotice } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * The button that moves the Launcher.
 */
const MOVE = {
  name: 'Move to Applications',
};

/**
 * What the Launcher shows where it lies somewhere it cannot update itself, and can move
 * to where it can: what is wrong, what the move changes, and the one button that does it.
 *
 * - The words over the button stay while the Launcher moves, and the button keeps the focus of whoever pressed it.
 * - A move that comes to nothing is said over its button, in place of those words, with what to do by hand.
 * - On the two pages that only a newer Launcher helps out of, the button stands among the page's own (Older Launcher).
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a ready Stage in a Launcher that can move',
  },
  component: HeldLauncher,
  title: 'Screens/Launcher moves',
});

/**
 * macOS opened it from a temporary place, as it does with an app that was never moved out of the downloads.
 */
export const Movable = meta.story({
  args: {
    screen: 'a ready Stage in a Launcher that can move',
  },
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

Movable.test('fits the smallest window', SMALLEST_WINDOW, fits);

Movable.test('fits the largest window', LARGEST_WINDOW, fits);

Movable.test('names its button by why it is there, in a group of what follows from it', async ({ canvas }) => {
  const group = canvas.getByRole('group', {
    name: 'macOS runs Perihelion from a temporary place. A copy in the Applications folder can update itself.',
  });

  await expect(within(group).getByRole('button', MOVE)).toBeVisible();
});

Movable.test('is reached and pressed with the keyboard, takes one press, and keeps the focus', async ({ canvas, step }) => {
  const move = canvas.getByRole('button', MOVE);

  // From the button of the ready Stage back to the notice, whose details open under the keyboard as well.
  canvas
    .getByRole('button', {
      name: 'Launcher can’t update',
    })
    .focus();

  await step('Tab goes on from the notice to the button', async () => {
    await pressKeys('{Tab}');
    await expect(move).toHaveFocus();
  });

  await step('Enter presses it, and it can’t be pressed again', async () => {
    await pressKeys('{Enter}');
    // The router says that the command is under way at its next drawing, which the browser's own key does not wait for.
    await waitFor(async () => {
      await expect(move).toHaveAttribute('aria-disabled', 'true');
    });
    await expect(move).toHaveFocus();
  });
});

/**
 * An account that may put apps into its own folder alone, beside a Stage that runs: nothing the notice says is longer.
 */
export const MovableBesideAShow = meta.story({
  args: {
    screen: 'a playing Show in a Launcher that can move',
  },
  name: 'Movable beside a Show',
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

MovableBesideAShow.test('fits the smallest window', SMALLEST_WINDOW, fits);

MovableBesideAShow.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * A newer Stage arrives meanwhile. The notice counts it, since that goes on and is what the person came for; that the
 * Launcher can move stays true until they look. Nothing the notice says takes more room.
 */
export const MovableWhileAStageArrives = meta.story({
  args: {
    screen: 'a playing Show in a Launcher that can move while a newer Stage arrives',
  },
  name: 'Movable while a Stage arrives',
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

MovableWhileAStageArrives.test('fits the smallest window', SMALLEST_WINDOW, fits);

MovableWhileAStageArrives.test('fits the largest window', LARGEST_WINDOW, fits);

MovableWhileAStageArrives.test('covers the name alone in the smallest window', SMALLEST_WINDOW, coversNameAlone);

/**
 * It moves, which takes a few seconds, and quits once it has. Nothing that would be lost with that can be begun.
 */
export const Moving = meta.story({
  args: {
    screen: 'a playing Show in a Launcher that moves',
  },
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

Moving.test('fits the smallest window', SMALLEST_WINDOW, fits);

Moving.test('fits the largest window', LARGEST_WINDOW, fits);

Moving.test('says so, and takes no command that ends with it', async ({ canvas }) => {
  const closing = {
    name: 'Close the Stage',
  };

  await expect(within(canvas.getByRole('group', DETAILS)).getByRole('button', MOVE)).toHaveAttribute('aria-disabled', 'true');
  await expect(canvas.getByRole('button', closing)).toHaveAttribute('aria-disabled', 'true');
  await expect(canvas.getByText('The Launcher is moving to Applications. It opens again by itself.')).toHaveRole('status');
});

/**
 * The Launcher moves to another folder, and quits once it has. A Show that began
 * now would lose its Launcher, so none begins, from the button or from a field.
 */
export const MovingBeforeAShow = meta.story({
  args: {
    screen: 'a Show to be started in a Launcher that moves',
  },
  name: 'Moving before a Show',
});

MovingBeforeAShow.test('starts no Show, with the button or with Enter in a field', async ({ canvas, step, userEvent }) => {
  await step('the button takes no press', async () => {
    await expect(
      canvas.getByRole('button', {
        name: 'Start the Show',
      }),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  await step('the name is typed and Enter pressed', async () => {
    await userEvent.click(
      canvas.getByRole('textbox', {
        name: 'Artist',
      }),
    );
    await pressKeys('Moderat{Enter}');
  });

  await step('the held Stage, which refuses every Show, was not asked', async () => {
    // A later command is answered here once an earlier one would have been, and what became of that would stand first.
    await userEvent.click(
      canvas.getByRole('switch', {
        name: 'Opening',
      }),
    );
    await canvas.findByText('Your choice holds, but could not be saved.');
    await expect(canvas.queryByText('That didn’t work. Try again,')).not.toBeInTheDocument();
  });
});

/**
 * It has moved and opened there. The one it was opened from stays, since macOS
 * does not say where that lies, so it says once that a person can delete it.
 */
export const Moved = meta.story({
  args: {
    screen: 'a ready Stage in a Launcher that has moved',
  },
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

Moved.test('fits the smallest window', SMALLEST_WINDOW, fits);

Moved.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * It finds a newer Launcher and a newer Stage as soon as it has moved.
 * They are what goes on, and what it says of the move stays beside them.
 */
export const MovedWhileBothArrive = meta.story({
  args: {
    screen: 'a playing Show in a Launcher that has moved while both arrive',
  },
  name: 'Moved while both arrive',
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
  tags: ['picture'],
});

MovedWhileBothArrive.test('fits the smallest window', SMALLEST_WINDOW, fits);

MovedWhileBothArrive.test('fits the largest window', LARGEST_WINDOW, fits);

MovedWhileBothArrive.test('covers the name alone in the smallest window', SMALLEST_WINDOW, coversNameAlone);

/**
 * It has moved, and the newer Launcher it finds there is ready. Beside a newer Stage
 * as well there would be no room for what it says of the move, which then gives way.
 */
export const MovedWhileReady = meta.story({
  args: {
    screen: 'a playing Show in a Launcher that has moved while a newer Launcher is ready',
  },
  name: 'Moved while a newer one is ready',
  play: async (context) => {
    await SCREEN_META.play(context);
    await openNotice(context);
  },
});

MovedWhileReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

MovedWhileReady.test('fits the largest window', LARGEST_WINDOW, fits);

MovedWhileReady.test('covers the name alone in the smallest window', SMALLEST_WINDOW, coversNameAlone);

/**
 * Another Launcher lies there already, which nobody but the person may touch.
 */
export const PlaceTaken = meta.story({
  args: {
    screen: 'a move to where another Launcher lies',
  },
  name: 'Place taken',
  tags: ['picture'],
});

PlaceTaken.test('fits the smallest window', SMALLEST_WINDOW, fits);

PlaceTaken.test('fits the largest window', LARGEST_WINDOW, fits);

PlaceTaken.test('says it as it comes, and can be asked again', async ({ canvas }) => {
  await expect(canvas.getByText(/^Another Perihelion is already in Applications\./u).closest('[role="status"]')).not.toBeNull();
  await expect(canvas.getByRole('button', MOVE)).toHaveAttribute('aria-disabled', 'false');
});

/**
 * It could not move, on a page that has the button among its own.
 */
export const NotMoved = meta.story({
  args: {
    screen: 'a move that failed',
  },
  name: 'Not moved',
  tags: ['picture'],
});

NotMoved.test('fits the smallest window', SMALLEST_WINDOW, fits);

NotMoved.test('fits the largest window', LARGEST_WINDOW, fits);
