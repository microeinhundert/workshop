import { Array, String } from 'effect';
import { expect } from 'storybook/test';

import { Miniature } from '#.storybook/miniature.tsx';
import preview from '#.storybook/preview.ts';
import { Sheet, SheetFigure } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { MEASURED_SCREENS } from '#tests/helpers/measured-screens.ts';

/**
 * Every screen that shows by itself, side by side. Those that follow a press have a story of their own.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Screens/All screens',
});

/**
 * The screens nobody has pressed a button on yet.
 */
const UNPRESSED = Array.filter(MEASURED_SCREENS, ({ presses }) => {
  return Array.isReadonlyArrayEmpty(presses);
});

/**
 * The Launcher at a glance.
 */
export const AllScreens = meta.story({
  name: 'All screens',
  render: () => {
    return (
      <Sheet lead={['The Launcher at a glance.', 'What follows a press is in the other stories.']} title="All screens">
        <div className="sheet-figures">
          {Array.map(UNPRESSED, ({ name }) => {
            return (
              <SheetFigure key={name} verdict={String.capitalize(name)}>
                <Miniature screen={name} />
              </SheetFigure>
            );
          })}
        </div>
      </Sheet>
    );
  },
});

AllScreens.test('shows each of them', async ({ canvasElement }) => {
  await expect(canvasElement.querySelectorAll('.miniature .window')).toHaveLength(UNPRESSED.length);
});
