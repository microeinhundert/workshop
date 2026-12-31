import { pressKeys } from '@microeinhundert/storybook/keys';
import { Duration } from 'effect';
import { type ComponentProps, type ReactElement, useState } from 'react';
import { expect, fn, type screen, waitFor } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { passing, refusingLateAtFirst, watchedWaits } from '#.storybook/slow-clipboard.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { CopyButton } from '#src/shared/ui/copy-button.tsx';

/**
 * What finds the button in a story.
 */
type CopyCanvas = Pick<typeof screen, 'findByRole' | 'getByRole'>;

/**
 * The button once it says this.
 */
const saying = (canvas: CopyCanvas, name: string) => {
  return canvas.findByRole('button', {
    name,
  });
};

/**
 * What puts a short text on the clipboard, which a person would
 * otherwise have to write down. It stands beside the text.
 *
 * - Its own word says what became of a press, for two seconds: nothing else moves, and no message comes up elsewhere.
 * - It is as wide as its longest word from the start.
 *
 * @summary Copies the short text beside it, and says so in its own word; for any other command, take the button.
 */
const meta = preview.meta({
  args: {
    copy: fn(() => {
      return Promise.resolve();
    }),
    text: 'Launcher 0.1.0, Stage 1.4.0',
  },
  component: CopyButton,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <Story />
        </Ground>
      );
    },
  ],
  title: 'Parts/Copy button',
});

/**
 * Before it is pressed.
 */
export const AtRest = meta.story({
  name: 'At rest',
  tags: ['picture'],
});

AtRest.test('copies its text once for a press, and says so to a screen reader', async ({ args, canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button'));
  await saying(canvas, 'Copied');
  await expect(canvas.getByRole('status')).toHaveTextContent(/^Copied$/u);
  await expect(args.copy).toHaveBeenCalledExactlyOnceWith('Launcher 0.1.0, Stage 1.4.0');
});

/**
 * The text is on the clipboard.
 */
export const Copied = meta.story({
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'));
    await saying(canvas, 'Copied');
  },
});

Copied.test('offers to copy again after a while', async ({ canvas }) => {
  await waitFor(
    async () => {
      await expect(canvas.getByRole('button')).toHaveAccessibleName('Copy');
    },
    {
      timeout: 5000,
    },
  );
  await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
});

AtRest.test('keeps its width whatever it says', async ({ canvas, userEvent }) => {
  const button = canvas.getByRole('button');
  const { width } = button.getBoundingClientRect();

  await userEvent.click(button);
  await saying(canvas, 'Copied');
  await expect(button.getBoundingClientRect().width).toBe(width);
});

AtRest.test('is worked with the keyboard, and keeps the focus', async ({ canvas, step }) => {
  await step('Tab goes to it', async () => {
    await pressKeys('{Tab}');
    await expect(canvas.getByRole('button')).toHaveFocus();
  });

  await step('Enter copies the text, and the focus stays', async () => {
    await pressKeys('{Enter}');

    const button = await saying(canvas, 'Copied');

    await expect(button).toHaveFocus();
  });
});

AtRest.test('says what became of a second press for as long as of the first', async ({ canvas, step, userEvent }) => {
  await step('a press is said', async () => {
    await userEvent.click(canvas.getByRole('button'));
    await saying(canvas, 'Copied');
  });

  await step('the next one is still said when the first would be over', async () => {
    await passing(1500);
    await userEvent.click(canvas.getByRole('button'));
    await passing(1000);
    await expect(canvas.getByRole('button')).toHaveAccessibleName('Copied');
  });
});

AtRest.test(
  'says what became of the last press, though the one before ends after it',
  {
    args: {
      copy: refusingLateAtFirst(),
    },
  },
  async ({ canvas, step, userEvent }) => {
    await step('two presses at once say what became of the second', async () => {
      await userEvent.click(canvas.getByRole('button'));
      await userEvent.click(canvas.getByRole('button'));
      await saying(canvas, 'Copied');
    });

    await step('the first one ends, and nothing is said of it', async () => {
      await passing(1000);
      await expect(canvas.getByRole('button')).toHaveAccessibleName('Copied');
    });
  },
);

/**
 * A button that goes away as it is pressed, before its text is on the clipboard.
 */
const Leaving = ({ copy, text }: ComponentProps<typeof CopyButton>): ReactElement => {
  const [isPressed, setIsPressed] = useState(false);

  if (isPressed) {
    return <p>It is gone.</p>;
  }

  return (
    <CopyButton
      copy={(copied) => {
        setIsPressed(true);

        return copy(copied);
      }}
      text={text}
    />
  );
};

AtRest.test(
  'waits for nothing where it goes away before its text is on the clipboard',
  {
    args: {
      copy: () => {
        return passing(100);
      },
    },
    render: ({ copy, text }) => {
      return <Leaving copy={copy} text={text} />;
    },
  },
  async ({ canvas, userEvent }) => {
    const waits = watchedWaits();

    await userEvent.click(canvas.getByRole('button'));
    await canvas.findByText('It is gone.');
    await passing(200);

    // The clipboard's own wait and this test's, and none of the button's.
    await expect(waits.mock.calls).toStrictEqual([[Duration.millis(100)], [Duration.millis(200)]]);
  },
);

/**
 * The clipboard took nothing. The text beside it can still be selected.
 */
export const Refused = meta.story({
  args: {
    copy: () => {
      return Promise.reject(new Error('the clipboard takes nothing'));
    },
  },
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole('button'));
    await saying(canvas, 'Not copied');
  },
});

Refused.test('keeps its word inside its frame', async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByRole('button'));
  await saying(canvas, 'Not copied');

  const word = canvas
    .getByText('Not copied', {
      selector: 'button *',
    })
    .getBoundingClientRect();

  const frame = canvas.getByRole('button').getBoundingClientRect();

  await expect(word.left - frame.left).toBeGreaterThanOrEqual(12);
  await expect(frame.right - word.right).toBeGreaterThanOrEqual(12);
});
