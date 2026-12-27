import { expect } from 'storybook/test';

import { Length } from '#.storybook/length.tsx';
import preview from '#.storybook/preview.ts';
import { TokenSheet } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { groupsOn } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';

/**
 * Every size, read from the stylesheet the app itself uses: whatever is no colour, type, space, stroke or movement.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Sizes',
});

/**
 * The sizes the window, its header, its buttons and the name have.
 */
export const Sizes = meta.story({
  render: () => {
    return (
      <TokenSheet
        groups={groupsOn('sizes')}
        lead={['What is read grows with the window.', 'In a low one, the name gives way first.']}
        place="below"
        show={({ tokens }) => {
          return (
            <TokenList
              show={(token) => {
                return <Length token={token} />;
              }}
              tokens={tokens}
            />
          );
        }}
        title="Sizes"
      />
    );
  },
});

Sizes.test('says how long each is', async ({ canvas }) => {
  await expect(canvas.getAllByText(/^\d+\.\d px in this window$/u).length).toBeGreaterThan(20);
});
