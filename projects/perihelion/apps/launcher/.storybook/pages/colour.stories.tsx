import { expect } from 'storybook/test';

import { ColorToken } from '#.storybook/color-token.tsx';
import preview from '#.storybook/preview.ts';
import { TokenSheet } from '#.storybook/sheet.tsx';
import { HIGHER_CONTRAST, OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { groupsOn } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';

/**
 * Every colour of the Launcher, read from the stylesheet the app itself uses.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Colour',
});

/**
 * The colours by what they are for, each with its contrast.
 */
export const Colour = meta.story({
  render: () => {
    return (
      <TokenSheet
        groups={groupsOn('colour')}
        lead={['Each colour has one job.', 'The light in the name brings all the others.']}
        place="beside"
        show={({ tokens }) => {
          return (
            <TokenList
              show={(token) => {
                return <ColorToken token={token} />;
              }}
              tokens={tokens}
            />
          );
        }}
        title="Colour"
      />
    );
  },
});

/**
 * No colour is without a use or has less contrast than its use takes.
 */
const holds = async ({ canvasElement }: { readonly [Key in 'canvasElement']: HTMLElement }) => {
  await expect(canvasElement.querySelectorAll('[data-holds="true"]').length).toBeGreaterThan(0);
  await expect(canvasElement.querySelectorAll('[data-holds="false"]')).toHaveLength(0);
};

Colour.test('has the contrast each use takes', holds);

Colour.test('has it with higher contrast', HIGHER_CONTRAST, holds);
