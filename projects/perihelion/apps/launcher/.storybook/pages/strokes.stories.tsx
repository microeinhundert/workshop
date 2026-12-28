import preview from '#.storybook/preview.ts';
import { TokenSheet } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { groupsOn } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';

/**
 * Every stroke, read from the stylesheet the app itself uses.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Strokes',
});

/**
 * The strokes by what they draw.
 */
export const Strokes = meta.story({
  render: () => {
    return (
      <TokenSheet
        groups={groupsOn('strokes')}
        lead={['What only divides is fine.', 'What a person works with is strong.']}
        place="beside"
        show={({ tokens }) => {
          return (
            <TokenList
              show={({ name }) => {
                return (
                  <div
                    className="sheet-stroke"
                    style={{
                      blockSize: `var(${name})`,
                    }}
                  />
                );
              }}
              tokens={tokens}
            />
          );
        }}
        title="Strokes"
      />
    );
  },
});
