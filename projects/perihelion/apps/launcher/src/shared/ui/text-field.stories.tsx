import { pressKeys } from '@microeinhundert/storybook/keys';
import { Option, String } from 'effect';
import { type ComponentProps, type ReactElement, useState } from 'react';
import { expect, fn, within } from 'storybook/test';

import preview from '#.storybook/preview.ts';
import { FORCED_COLORS, Ground, SMALLEST_WINDOW } from '#.storybook/surroundings.tsx';
import { TextField } from '#src/shared/ui/text-field.tsx';

/**
 * A field whose page wants a name of three letters at most, and says so once Enter was pressed.
 */
const CheckedField = (props: ComponentProps<typeof TextField>): ReactElement => {
  const [isChecked, setIsChecked] = useState(false);
  const [typed, setTyped] = useState('');
  const excess = String.length(typed) - 3;

  return (
    <TextField
      {...props}
      fault={isChecked && excess > 0 ? Option.some(`Shorten it by ${excess}.`) : Option.none()}
      onChange={setTyped}
      onEnter={() => {
        setIsChecked(true);
      }}
      value={typed}
    />
  );
};

/**
 * A field that keeps what is typed, as a page does.
 */
const KeptField = ({ onChange, value, ...props }: ComponentProps<typeof TextField>): ReactElement => {
  const [typed, setTyped] = useState(value);

  return (
    <TextField
      {...props}
      onChange={(next) => {
        onChange(next);
        setTyped(next);
      }}
      value={typed}
    />
  );
};

/**
 * One line to type in, with its label over it and one sentence below it.
 *
 * - The label is what is asked for, in a word or two. It stays while somebody types, so there is no text in its place.
 * - The help says what happens without an answer, or why to give one. It is one line.
 * - What is wrong takes the place of the help, and says what to do. It comes once the person goes on, not while they
 *   type, and stays until it is right.
 * - Nothing is cut off while it is typed: a text that is too long stays, and the fault says by how much.
 * - A screen reader says a fault that comes or changes while the keyboard is in the field, and once more on another
 *   Enter. Where the page takes the keyboard to a field, its fault is read with it.
 *
 * @summary Asks for one line of text, with its label and a sentence of help or of what is wrong; on or off is a switch.
 */
const meta = preview.meta({
  args: {
    fault: Option.none(),
    fieldRef: null,
    help: 'Leave it empty for an Opening without a name.',
    isDisabled: false,
    label: 'Artist',
    onChange: fn<(value: string) => void>(),
    onEnter: fn<() => void>(),
    value: '',
  },
  component: TextField,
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
    return <KeptField {...args} />;
  },
  title: 'Parts/Text field',
});

/**
 * Nothing is typed yet.
 */
export const Empty = meta.story();

Empty.test('is called by its label and described by its help', async ({ canvas }) => {
  const field = canvas.getByRole('textbox', {
    name: 'Artist',
  });

  await expect(field).toHaveAccessibleDescription('Leave it empty for an Opening without a name.');
  await expect(field).toBeValid();
});

Empty.test('is reached, filled in and left with the keyboard alone', async ({ args, canvas, step }) => {
  const field = canvas.getByRole('textbox');

  await step('Tab goes to it and draws its line', async () => {
    await pressKeys('{Tab}');
    await expect(field).toHaveFocus();
    await expect(getComputedStyle(field).outlineStyle).toBe('solid');
  });

  await step('it takes what is typed', async () => {
    await pressKeys('Moderat');
    await expect(field).toHaveValue('Moderat');
    await expect(args.onEnter).not.toHaveBeenCalled();
  });

  await step('Enter goes on', async () => {
    await pressKeys('{Enter}');
    await expect(args.onEnter).toHaveBeenCalledOnce();
  });
});

Empty.test('takes a press on its label', async ({ canvas, userEvent }) => {
  await userEvent.click(canvas.getByText('Artist'));
  await expect(canvas.getByRole('textbox')).toHaveFocus();
});

Empty.test(
  'has a frame in the reader’s own palette',
  {
    ...FORCED_COLORS,
    tags: ['!dev'],
  },
  async ({ canvas }) => {
    await expect(getComputedStyle(canvas.getByRole('textbox')).borderBlockStartStyle).toBe('solid');
  },
);

/**
 * With an answer in it.
 */
export const Filled = meta.story({
  args: {
    value: 'Paul Kalkbrenner',
  },
  tags: ['picture'],
});

/**
 * With an answer in a script that is read from the right, which begins there.
 */
export const RightToLeft = meta.story({
  args: {
    value: 'أم كلثوم',
  },
  name: 'Right to left',
});

RightToLeft.test('begins at the right', async ({ canvas }) => {
  await expect(getComputedStyle(canvas.getByRole('textbox')).direction).toBe('rtl');
});

/**
 * The person went on with something wrong in it. Its frame is bright, and the sentence stands behind a bar, as
 * everywhere that something did not work.
 */
export const Faulty = meta.story({
  args: {
    fault: Option.some('Shorten it by 60 characters.'),
    value: 'The Artist Whose Name Is So Long That No Wall Of Light On Any Stage Of This World Has The Room To Show It, Not Even In Two Lines',
  },
  tags: ['picture'],
});

Faulty.test('says that it is wrong, and what to do', async ({ canvas }) => {
  const field = canvas.getByRole('textbox');

  await expect(field).toBeInvalid();
  await expect(field).toHaveAccessibleDescription('Shorten it by 60 characters.');
});

Faulty.test('leaves the fault to be read with the field, where the keyboard comes to it', async ({ canvas }) => {
  await pressKeys('{Tab}');
  await expect(canvas.getByRole('textbox')).toHaveFocus();
  await expect(canvas.getByRole('status')).toBeEmptyDOMElement();
});

Faulty.test('takes a held Enter for one press', async ({ args }) => {
  await pressKeys('{Tab}{Enter>3/}');
  await expect(args.onEnter).toHaveBeenCalledOnce();
});

Faulty.test('stays inside the smallest window', SMALLEST_WINDOW, async () => {
  await expect(document.documentElement.scrollWidth).toBe(960);
});

/**
 * What is wrong comes while the keyboard is in the field: type more than three letters and press Enter.
 */
export const Checked = meta.story({
  render: (args) => {
    return <CheckedField {...args} />;
  },
});

Checked.test('tells a screen reader of a fault as it comes, as it changes and on another Enter, and not of a right name', async ({ canvas, step, userEvent }) => {
  const status = canvas.getByRole('status');

  await step('nothing is said while the name is typed', async () => {
    await userEvent.click(canvas.getByRole('textbox'));
    await pressKeys('Kygos');
    await expect(status).toBeEmptyDOMElement();
  });

  await step('Enter has the fault said', async () => {
    await pressKeys('{Enter}');
    await expect(status).toHaveTextContent('Shorten it by 2.');
  });

  await step('so has a letter less, which changes it', async () => {
    await pressKeys('{Backspace}');
    await expect(status).toHaveTextContent('Shorten it by 1.');
  });

  await step('and another Enter, with words that are new to a screen reader', async () => {
    const before = within(status).getByText('Shorten it by 1.');

    await pressKeys('{Enter}');
    await expect(before).not.toBeInTheDocument();
    await expect(status).toHaveTextContent('Shorten it by 1.');
  });

  await step('a right name has nothing said', async () => {
    await pressKeys('{Backspace}');
    await expect(status).toBeEmptyDOMElement();
  });
});

/**
 * It takes nothing just now, since something else makes it matter to nobody. What was typed stays.
 */
export const Disabled = meta.story({
  args: {
    isDisabled: true,
    value: 'Paul Kalkbrenner',
  },
});

Disabled.test('is passed over by the keyboard', async ({ canvas }) => {
  await pressKeys('{Tab}');
  await expect(canvas.getByRole('textbox')).not.toHaveFocus();
});
