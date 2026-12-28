import { Struct } from 'effect';
import { expect } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import { DETAILS, DETAILS_OVER_LEAD } from '#.storybook/notice-stories.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * What a newer Stage looks like as it arrives, on the screens it is most often seen on. It holds nothing up: the
 * header says how far it is, and the screen below stays what it was.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a playing Show while a newer Stage arrives',
  },
  component: HeldLauncher,
  title: 'Screens/Updates',
});

/**
 * The Launcher asks whether there is a newer Stage, as it does each time it opens and every few hours after. The light
 * passes through the number of the installed one.
 */
export const LookingForANewerStage = meta.story({
  args: {
    screen: 'a ready Stage while a newer one is looked for',
  },
  name: 'Looking for a newer Stage',
});

LookingForANewerStage.test('fits the smallest window', SMALLEST_WINDOW, fits);

LookingForANewerStage.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * It is downloaded while the Show plays.
 */
export const NewerStageArriving = meta.story({
  args: {
    screen: 'a playing Show while a newer Stage arrives',
  },
  name: 'Newer Stage arriving',
  tags: ['picture'],
});

NewerStageArriving.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerStageArriving.test('fits the largest window', LARGEST_WINDOW, fits);

NewerStageArriving.test('says how much has arrived to whoever asks', async ({ canvas, userEvent }) => {
  await userEvent.hover(
    canvas.getByRole('button', {
      name: 'New Stage 42%',
    }),
  );

  const details = await canvas.findByRole('group', DETAILS);

  await expect(details).toHaveTextContent('Stage 10.21.30 is on its way. 47.1 GB of 110.8 GB');
});

/**
 * All of it has arrived, and is unpacked beside the installed one.
 */
export const NewerStageUnpacking = meta.story({
  args: {
    screen: 'a closed Stage while a newer one is unpacked',
  },
  name: 'Newer Stage unpacking',
});

NewerStageUnpacking.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerStageUnpacking.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * It opens the next time the Stage is started, and says so beside whatever comes first.
 */
export const NewerStageReady = meta.story({
  args: {
    screen: 'a warning while a newer Stage is ready',
  },
  name: 'Newer Stage ready',
  tags: ['picture'],
});

NewerStageReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerStageReady.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * It did not start, so the Stage that was there before it did, on the same press. The notice says it once, until the
 * Stage is started again.
 */
export const NewerStageSetAside = meta.story({
  args: {
    screen: 'a warning after a newer Stage was set aside',
  },
  name: 'Newer Stage set aside',
  tags: ['picture'],
});

NewerStageSetAside.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerStageSetAside.test('fits the largest window', LARGEST_WINDOW, fits);

NewerStageSetAside.test('says which one is in use to whoever asks', Struct.assign(SMALLEST_WINDOW, DETAILS_OVER_LEAD), async ({ canvas, userEvent }) => {
  await userEvent.hover(
    canvas.getByRole('button', {
      name: 'New Stage set aside',
    }),
  );

  const details = await canvas.findByRole('group', DETAILS);

  await expect(details).toHaveTextContent('Stage 10.21.30 didn’t start, so it was set aside. Stage 10.20.30 is in use until a newer one arrives.');
});

/**
 * The disk has too little room for it. The notice counts down as room is made, and the Stage arrives by itself then.
 */
export const NewerStageWaiting = meta.story({
  args: {
    screen: 'a ready Stage while a newer one waits for room',
  },
  name: 'Newer Stage waiting for room',
  tags: ['picture'],
});

NewerStageWaiting.test('fits the smallest window', SMALLEST_WINDOW, fits);

NewerStageWaiting.test('fits the largest window', LARGEST_WINDOW, fits);

NewerStageWaiting.test('says what helps to whoever asks', SMALLEST_WINDOW, async ({ canvas, userEvent }) => {
  await userEvent.hover(
    canvas.getByRole('button', {
      name: 'New Stage needs 110.8 GB more',
    }),
  );

  const details = await canvas.findByRole('group', DETAILS);

  await expect(details).toHaveTextContent('Stage 10.21.30 is waiting for room on this disk. Free 110.8 GB more, and it arrives by itself.');
});

/**
 * The page about reports says what the Stage does, in its longest words, and the notice stands at the edge, since the
 * line that opens the page is not there.
 */
export const BesideTheQuestion = meta.story({
  args: {
    screen: 'the question while a newer Stage is unpacked',
  },
  name: 'Beside the question',
});

BesideTheQuestion.test('fits the smallest window', SMALLEST_WINDOW, fits);

BesideTheQuestion.test('fits the largest window', LARGEST_WINDOW, fits);
