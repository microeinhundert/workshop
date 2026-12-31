import { Detail } from '@microeinhundert/flow-map/parts';
import { constVoid } from 'effect/Function';

import preview from '#.storybook/preview.ts';
import { ActionButton } from '#src/shared/ui/action-button.tsx';
import { Check } from '#src/shared/ui/check.tsx';
import { Entry } from '#src/shared/ui/entry.tsx';

import '#src/shared/ui/entry-list.css';

/**
 * Something with a name in a list.
 *
 * @summary An entry that has a name of its own. A line of the log, which has only a time and a text, is none.
 */
const meta = preview.meta({
  args: {
    action: (
      <ActionButton name="Object: Bread is shown by weight." onPress={constVoid}>
        Object
      </ActionButton>
    ),
    children: <Detail>Two loaves of one name can differ by half.</Detail>,
    level: 3,
    mark: <Check isChecked={false} name="Done: Bread is shown by weight." onPress={constVoid} />,
    name: 'Bread is shown by weight.',
    state: 'open',
  },
  component: Entry,
  decorators: [
    (Story) => {
      return (
        <ul className="entry-list">
          <Story />
        </ul>
      );
    },
  ],
  parameters: {
    layout: 'padded',
  },
  title: 'Parts/Entry',
});

/**
 * With a mark before its name and a button at its end.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * Done, and still there until a session takes it away.
 */
export const Done = meta.story({
  args: {
    action: null,
    mark: <Check isChecked name="Not done after all: Bread is shown by weight." onPress={constVoid} />,
    state: 'done',
  },
  tags: ['picture'],
});

/**
 * Found wrong by the owner.
 */
export const Objected = meta.story({
  args: {
    mark: null,
    state: 'objected',
  },
});
