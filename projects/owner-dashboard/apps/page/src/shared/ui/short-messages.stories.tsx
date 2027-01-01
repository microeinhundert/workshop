import { Function, Option } from 'effect';
import { useState } from 'react';
import { expect, fn, screen } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { makeShortMessages, sayShortly, type ShortMessage, ShortMessages } from '#src/shared/ui/short-messages.tsx';

/**
 * Says a message as soon as it is there.
 */
const Said = (message: ShortMessage) => {
  const [messages] = useState(() => {
    const made = makeShortMessages();

    sayShortly(made, message);

    return made;
  });

  return <ShortMessages messages={messages} />;
};

/**
 * What the page answers to a change. It goes after nine seconds, but stays while the owner points at it.
 *
 * @summary Says once what a change led to, and can take it back. What must stay to be read stands on the page.
 */
const meta = preview.meta({
  args: {
    onUndo: Option.some(fn()),
    text: 'Done: Choose the colour of the awning',
  },
  component: Said,
  parameters: {
    docs: {
      story: {
        // A message stands over the lower edge of the window, and gives its page no height.
        height: '160px',
      },
    },
  },
  title: 'Parts/Short messages',
});

/**
 * With an undo.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('is read out, and goes when its change is taken back', async ({ args, userEvent }) => {
  await expect(await screen.findByRole('alert')).toHaveTextContent('Done: Choose the colour of the awning');
  await userEvent.click(
    screen.getByRole('button', {
      name: 'Undo',
    }),
  );
  await expect(Option.getOrElse(args.onUndo, Function.constant(undefined))).toHaveBeenCalledOnce();
  await expect(screen.queryByRole('alert')).toBeNull();
});

/**
 * Without an undo, where the button that made the change takes it back too.
 */
export const WithoutUndo = meta.story({
  args: {
    onUndo: Option.none(),
    text: 'I look at it at my next check. A comment here helps me see why.',
  },
  name: 'Without an undo',
  tags: ['picture'],
});
