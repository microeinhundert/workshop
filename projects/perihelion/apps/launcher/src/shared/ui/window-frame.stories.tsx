import { pressKeys } from '@microeinhundert/storybook/keys';
import { Function, Option } from 'effect';
import { expect, fireEvent, fn, mocked } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { REDUCED_MOTION, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { FactList } from '#src/shared/ui/fact-list.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Name } from '#src/shared/ui/name.tsx';
import { Page } from '#src/shared/ui/page.tsx';
import { Title } from '#src/shared/ui/title.tsx';
import { WindowFrame } from '#src/shared/ui/window-frame.tsx';

/**
 * The page of these stories.
 */
const PAGE = (
  <Page
    actions={<ButtonCommand buttonRef={null} isBusy={false} label="Try again" look="main" onPress={Function.constVoid} size="normal" />}
    facts={<FactList caption={Option.none()} facts={[['Restart the computer, then try again.']]} />}
    factsAnchor="facts"
    lead={<Lead lines={['The Launcher keeps the Stage in its own folder, but couldn’t read or write there.']} tone="plain" />}
    leadAnchor="lead"
    note={null}
    title={
      <Title describedBy="lead facts" titleRef={null} tone="plain">
        <Lines lines={['The Launcher can’t', 'use its folder']} />
      </Title>
    }
  />
);

/**
 * The window: its header, the name, and one screen. There is one, and it stays while screens come and go.
 *
 * - A screen that ends goes first, then the name travels where it has to, then the next words come. Two screens are
 *   never read through each other.
 * - Nothing of the one that goes can be pressed or read out any more.
 * - What may be out of date is dimmed, but only once that has lasted two seconds.
 *
 * @summary Holds the header, the name and one screen, and changes that screen; there is one, round everything.
 */
const meta = preview.meta({
  args: {
    children: PAGE,
    currency: 'current',
    entrance: 'words',
    header: <Header link={<ButtonCommand buttonRef={null} isBusy={false} label="Reports are off" look="quiet" onPress={Function.constVoid} size="small" />} notice={null} status={null} step={null} />,
    leaving: null,
    name: (
      <Name
        light={{
          kind: 'outline',
        }}
        place="cropped"
      />
    ),
    onEscape: fn<() => void>(),
    screenKey: 'library-unusable',
  },
  component: WindowFrame,
  parameters: WINDOW_PARAMETERS,
  title: 'Parts/Window frame',
});

/**
 * With all of its parts.
 */
export const Whole = meta.story({
  tags: ['picture'],
});

Whole.test('tells of Escape from a button inside it', async ({ args, canvas, step, userEvent }) => {
  await step('a press leaves the focus on the button', async () => {
    const button = canvas.getByRole('button', {
      name: 'Try again',
    });

    await userEvent.click(button);
    await expect(button).toHaveFocus();
  });

  await step('Escape is told', async () => {
    await pressKeys('{Escape}');
    await expect(args.onEscape).toHaveBeenCalledOnce();
  });
});

Whole.test(
  'tells once of an Escape that is held down, and nothing of one with another key',
  {
    tags: ['!dev'],
  },
  async ({ args, canvas, step }) => {
    canvas
      .getByRole('button', {
        name: 'Try again',
      })
      .focus();

    await step('a held Escape is told once', async () => {
      await pressKeys('{Escape>3}{/Escape}');
      await expect(args.onEscape).toHaveBeenCalledOnce();
    });

    await step('Escape with Shift, Option, Control or Command is not told', async () => {
      mocked(args.onEscape).mockClear();
      await pressKeys('{Shift>}{Escape}{/Shift}{Alt>}{Escape}{/Alt}{Control>}{Escape}{/Control}{Meta>}{Escape}{/Meta}');
      await expect(args.onEscape).not.toHaveBeenCalled();
    });
  },
);

Whole.test('leaves an Escape alone that ends the writing of a character', async ({ args, canvas }) => {
  const button = canvas.getByRole('button', {
    name: 'Try again',
  });

  await fireEvent.keyDown(button, {
    isComposing: true,
    key: 'Escape',
  });
  await expect(args.onEscape).not.toHaveBeenCalled();
});

/**
 * What it says may be out of date, since the Launcher has not answered for a while.
 */
export const OutOfDate = meta.story({
  args: {
    currency: 'outdated',
  },
  name: 'Out of date',
});

/**
 * A screen in the place of another, which is on its way out and takes no press.
 */
export const Changing = meta.story({
  args: {
    entrance: 'travel',
    leaving: <Lead lines={['What stood here before.']} tone="plain" />,
  },
});

Changing.test('takes the screen that goes away at once where less motion is asked for', REDUCED_MOTION, async ({ canvas }) => {
  await expect(canvas.getByText('What stood here before.')).not.toBeVisible();
});
