import { pressKeys } from '@microeinhundert/storybook/keys';
import { expect } from 'storybook/test';

import { HeldLauncher } from '#.storybook/held-launcher.tsx';
import preview from '#.storybook/preview.ts';
import { fits, SCREEN_META } from '#.storybook/screens.tsx';
import { LARGEST_WINDOW, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * Every screen about the Opening: the page that asks who is on stage, and the poster while it plays. Each stands in the
 * list that the test of the layout measures too, so a new screen goes there first.
 */
const meta = preview.meta({
  ...SCREEN_META,
  args: {
    screen: 'a Show to be started',
  },
  component: HeldLauncher,
  title: 'Screens/Opening',
});

/**
 * The Show waits at its beginning. The page asks who is on stage, which may stay open, and offers one step.
 */
export const BeforeTheShow = meta.story({
  args: {
    screen: 'a Show to be started',
  },
  name: 'Before the Show',
  tags: ['picture'],
});

BeforeTheShow.test('fits the smallest window', SMALLEST_WINDOW, fits);

BeforeTheShow.test('fits the largest window', LARGEST_WINDOW, fits);

BeforeTheShow.test('is worked with the keyboard alone, in the order it is read', async ({ canvas, step, userEvent }) => {
  const artist = canvas.getByRole('textbox', {
    name: 'Artist',
  });

  await step('from the artist to how the name is said', async () => {
    await userEvent.click(artist);
    await pressKeys('Moderat{Tab}');
    await expect(
      canvas.getByRole('textbox', {
        name: 'Say it as',
      }),
    ).toHaveFocus();
  });

  await step('to the switch', async () => {
    await pressKeys('{Tab}');
    await expect(canvas.getByRole('switch')).toHaveFocus();
  });

  await step('to the button that starts the Show', async () => {
    await pressKeys('{Tab}');
    await expect(
      canvas.getByRole('button', {
        name: 'Start the Show',
      }),
    ).toHaveFocus();
  });
});

BeforeTheShow.test('starts the Show from a field with Enter', async ({ canvas, step, userEvent }) => {
  await step('the name is typed and Enter pressed', async () => {
    await userEvent.click(
      canvas.getByRole('textbox', {
        name: 'Artist',
      }),
    );
    await pressKeys('Moderat{Enter}');
  });

  await step('the held Stage is asked, and refuses it', async () => {
    await expect(await canvas.findByText('That didn’t work. Try again,')).toBeInTheDocument();
  });
});

/**
 * The Opening is turned off. Nobody is announced, so the names wait, and what was typed stays.
 */
export const TurnedOff = meta.story({
  args: {
    screen: 'a Show without its Opening',
  },
  name: 'Turned off',
  tags: ['picture'],
});

TurnedOff.test('fits the smallest window', SMALLEST_WINDOW, fits);

TurnedOff.test('fits the largest window', LARGEST_WINDOW, fits);

TurnedOff.test('takes no name', async ({ canvas }) => {
  await expect(
    canvas.getByRole('textbox', {
      name: 'Artist',
    }),
  ).toBeDisabled();
});

/**
 * Both names are longer than the LED wall and the voice take. Each field says by how much, the keyboard is in the
 * first, and the Show has not begun.
 */
export const NamesTooLong = meta.story({
  args: {
    screen: 'names that are too long',
  },
  name: 'Names too long',
  tags: ['picture'],
});

NamesTooLong.test('fits the smallest window', SMALLEST_WINDOW, fits);

NamesTooLong.test('fits the largest window', LARGEST_WINDOW, fits);

NamesTooLong.test('takes the keyboard to the first of them, and lets go once it is right', async ({ canvas, step }) => {
  const artist = canvas.getByRole('textbox', {
    name: 'Artist',
  });

  await step('the first field that is wrong has the keyboard', async () => {
    await expect(artist).toHaveFocus();
    await expect(artist).toBeInvalid();
  });

  await step('a name that fits is right at once', async () => {
    await pressKeys('{Control>}a{/Control}{Meta>}a{/Meta}Moderat');
    await expect(artist).toHaveValue('Moderat');
    await expect(artist).toBeValid();
  });

  await step('Enter leads to the next field that is wrong', async () => {
    const sayAs = canvas.getByRole('textbox', {
      name: 'Say it as',
    });

    await pressKeys('{Enter}');
    await expect(sayAs).toHaveFocus();
    await expect(sayAs).toBeInvalid();
  });
});

/**
 * Both names hold only signs that show nothing. A name of visible signs alone, such as "!!!", is right.
 */
export const NamesNobodyCanSee = meta.story({
  args: {
    screen: 'names nobody can see',
  },
  name: 'Names nobody can see',
});

NamesNobodyCanSee.test('fits the smallest window', SMALLEST_WINDOW, fits);

NamesNobodyCanSee.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Opening plays. The name fills with light until the Show begins, beside how long that still takes, and the Opening
 * can be skipped.
 */
export const Playing = meta.story({
  args: {
    screen: 'a playing Opening',
  },
  tags: ['picture'],
});

Playing.test('fits the smallest window', SMALLEST_WINDOW, fits);

Playing.test('fits the largest window', LARGEST_WINDOW, fits);

Playing.test('has no line to move, since the Opening is no part of the Show', async ({ canvas }) => {
  await expect(canvas.queryByRole('slider')).not.toBeInTheDocument();
  await expect(
    canvas.getByRole('progressbar', {
      name: 'Opening playing',
    }),
  ).toBeInTheDocument();
});

/**
 * The same while its announcement is still made: the first one of a new Launcher takes longest.
 */
export const VoiceGettingReady = meta.story({
  args: {
    screen: 'an Opening whose voice gets ready',
  },
  name: 'Voice getting ready',
});

VoiceGettingReady.test('fits the smallest window', SMALLEST_WINDOW, fits);

VoiceGettingReady.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The same where there is no voice. The Opening plays all the same, and the log says why.
 */
export const WithoutVoice = meta.story({
  args: {
    screen: 'an Opening without its voice',
  },
  name: 'Without voice',
});

WithoutVoice.test('fits the smallest window', SMALLEST_WINDOW, fits);

WithoutVoice.test('fits the largest window', LARGEST_WINDOW, fits);

/**
 * The Opening rests, and its light is turned down. It goes on from here, or the Show goes back to its beginning.
 */
export const Paused = meta.story({
  args: {
    screen: 'a paused Opening',
  },
  tags: ['picture'],
});

Paused.test('fits the smallest window', SMALLEST_WINDOW, fits);

Paused.test('fits the largest window', LARGEST_WINDOW, fits);
