import { Detail } from '@microeinhundert/flow-map/parts';
import { constVoid } from 'effect/Function';

import preview from '#.storybook/preview.ts';
import { NextCard } from '#src/features/overview/ui/next-card.tsx';
import { ActionLink } from '#src/shared/ui/action-link.tsx';
import { Check } from '#src/shared/ui/check.tsx';
import { Entry } from '#src/shared/ui/entry.tsx';

/**
 * The one thing that the owner does next.
 *
 * @summary One entry, larger, at the top of the page. Every other one stands in its list.
 */
const meta = preview.meta({
  args: {
    entry: (
      <Entry
        action={
          <ActionLink href="#open" name="Open 34">
            Open 34
          </ActionLink>
        }
        level={3}
        mark={<Check isChecked={false} name="I merged: The basket keeps its bread" onPress={constVoid} />}
        name="The basket keeps its bread"
        state="open"
      >
        <Detail>Whoever comes back finds what they had chosen.</Detail>
      </Entry>
    ),
  },
  component: NextCard,
  parameters: {
    layout: 'padded',
  },
  title: 'Overview/Next card',
});

/**
 * A merge.
 */
export const Main = meta.story({
  tags: ['picture'],
});
