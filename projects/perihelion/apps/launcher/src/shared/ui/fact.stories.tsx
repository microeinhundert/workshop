import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Fact } from '#src/shared/ui/fact.tsx';

/**
 * One thing to know before a button is pressed, or one thing to do. It always stands in a list of facts, which gives it
 * its column.
 *
 * - It says one thing, in no more than three lines.
 * - Break it where a sentence or a thought ends. A line without room for it breaks once more by itself, evenly.
 *
 * @summary One thing to know or to do, as an item of a fact list; for the sentence that matters most, take the lead.
 */
const meta = preview.meta({
  args: {
    lines: ['Free up that much, then try again.'],
  },
  component: Fact,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <ul className="surroundings-column">
            <Story />
          </ul>
        </Ground>
      );
    },
  ],
  title: 'Parts/Fact',
});

/**
 * One line.
 */
export const OneLine = meta.story();

/**
 * Two lines, broken where the thought is.
 */
export const TwoLines = meta.story({
  args: {
    lines: ['Your Mac’s chip, memory', 'and macOS version'],
  },
  name: 'Two lines',
  tags: ['picture'],
});

/**
 * The longest fact there is, which breaks its lines by itself where its column ends.
 */
export const Longest = meta.story({
  args: {
    lines: ['Softened, the strobes only glow.', 'That lowers the risk, but doesn’t remove it.'],
  },
});
