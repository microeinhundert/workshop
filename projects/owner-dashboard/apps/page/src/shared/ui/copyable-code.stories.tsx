import { Function } from 'effect';
import { type ReactElement, useState } from 'react';
import { expect, spyOn, waitFor } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';
import { CopyableCode } from '#src/shared/ui/copyable-code.tsx';

/**
 * A command that the owner runs elsewhere.
 *
 * - Its own word says what became of a press, for two seconds.
 * - Where the clipboard takes nothing, the command can still be selected.
 *
 * @summary Shows a command and copies it; what the owner only reads is no code.
 */
const meta = preview.meta({
  args: {
    code: 'bakery labels --print bread',
  },
  component: CopyableCode,
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Copyable code',
});

/**
 * Before it is pressed.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('copies the command, says so, and offers it again after a while', async ({ canvas, step, userEvent }) => {
  const write = spyOn(navigator.clipboard, 'writeText').mockImplementation(Function.constant(Promise.resolve()));

  await step('A press copies', async () => {
    await userEvent.click(canvas.getByRole('button'));
    await waitFor(async () => {
      await expect(canvas.getByRole('status')).toHaveTextContent('Copied');
    });
    await expect(write).toHaveBeenCalledExactlyOnceWith('bakery labels --print bread');
  });

  await step('later the button offers it again', async () => {
    await waitFor(
      async () => {
        await expect(canvas.getByRole('button')).toHaveTextContent('Copy');
      },
      {
        timeout: 4000,
      },
    );
    await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
  });
});

Main.test('says that nothing was copied', async ({ canvas, userEvent }) => {
  spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('The clipboard takes nothing.'));
  await userEvent.click(canvas.getByRole('button'));
  await waitFor(async () => {
    await expect(canvas.getByRole('button')).toHaveTextContent('Select it');
  });
  await expect(canvas.getByRole('status')).toHaveTextContent('Not copied');
});

/**
 * Several lines, one of them longer than its room.
 */
export const LongCode = meta.story({
  args: {
    code: 'bakery labels --check\nbakery labels --print bread --size large --copies 200 --printer the-one-beside-the-oven --paper thick',
  },
  globals: {
    viewport: {
      value: 'small',
    },
  },
  name: 'Long code',
  tags: ['picture'],
});

/**
 * A command that a session changes while the owner looks at it.
 */
const Renewed = (): ReactElement => {
  const [code, setCode] = useState('bakery labels --print bread');

  return (
    <>
      <CopyableCode code={code} />
      <ActionButton
        name="Store another command"
        onPress={() => {
          setCode('bakery labels --print cakes');
        }}
      >
        Store another command
      </ActionButton>
    </>
  );
};

/**
 * The command changes after it was copied.
 */
export const ChangedLater = meta.story({
  name: 'Changed later',
  render: () => {
    return <Renewed />;
  },
  tags: ['!autodocs'],
});

ChangedLater.test('never copies what nobody pressed', async ({ canvas, step, userEvent }) => {
  const write = spyOn(navigator.clipboard, 'writeText').mockImplementation(Function.constant(Promise.resolve()));

  await step('A press copies the command', async () => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: /^Copy/u,
      }),
    );
    await expect(write).toHaveBeenCalledOnce();
  });

  await step('another command in its place is only shown', async () => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: 'Store another command',
      }),
    );
    await expect(canvas.getByText('bakery labels --print cakes')).toBeVisible();
    await expect(write).toHaveBeenCalledExactlyOnceWith('bakery labels --print bread');
  });
});
