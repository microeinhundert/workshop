import preview from '#.storybook/preview.ts';
import { Ground } from '#.storybook/surroundings.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';

/**
 * The one thing to read by whoever reads no more.
 *
 * - A page has one lead, beside its title. A poster has up to two, the first `plain` and the second `quiet`.
 * - `amount` is for what has arrived of a download. It never breaks, and its digits are of one width.
 * - It is a sentence or two in plain words. What else is to be known are facts.
 *
 * @summary Says the one thing to read for whoever reads no more; what else there is to know goes into facts.
 */
const meta = preview.meta({
  args: {
    lines: ['You can close the Launcher at any time.'],
    tone: 'plain',
  },
  component: Lead,
  decorators: [
    (Story) => {
      return (
        <Ground>
          <div className="surroundings-column">
            <Story />
          </div>
        </Ground>
      );
    },
  ],
  title: 'Parts/Lead',
});

/**
 * What is read first.
 */
export const Plain = meta.story();

/**
 * What goes on from there.
 */
export const Quiet = meta.story({
  args: {
    lines: ['The download picks up where it left off.'],
    tone: 'quiet',
  },
});

/**
 * What has arrived of a download, with the longest amounts there are.
 */
export const Amount = meta.story({
  args: {
    lines: ['108.8 GB of 110.8 GB'],
    tone: 'amount',
  },
});

/**
 * All three beside each other, as a download has them.
 */
export const Tones = meta.story({
  render: () => {
    return (
      <>
        <Lead lines={['You can close the Launcher at any time.']} tone="plain" />
        <br />
        <Lead lines={['The download picks up where it left off.']} tone="quiet" />
        <br />
        <Lead lines={['108.8 GB of 110.8 GB']} tone="amount" />
      </>
    );
  },
  tags: ['picture'],
});

/**
 * The longest lead there is, whose lines break evenly.
 */
export const Longest = meta.story({
  args: {
    lines: ['The list of downloads doesn’t carry the signature this Launcher trusts, so nothing was downloaded.'],
  },
});
