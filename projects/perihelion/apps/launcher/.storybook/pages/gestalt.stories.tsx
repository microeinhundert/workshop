import { Array, Number } from 'effect';
import type { ReactElement } from 'react';
import { expect } from 'storybook/test';

import { PRINCIPLES } from '#.storybook/gestalt-principles.ts';
import { Miniature } from '#.storybook/miniature.tsx';
import preview from '#.storybook/preview.ts';
import { Sheet, SheetFigure, SheetPart } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';

/**
 * How the Launcher applies the gestalt principles, on its own screens.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  tags: ['!autodocs'],
  title: 'Foundations/Gestalt',
});

/**
 * Every principle, each on two screens that depend on it.
 */
const Principles = (): readonly ReactElement[] => {
  return Array.map(PRINCIPLES, ({ explanation, figures, name }) => {
    return (
      <SheetPart explanation={[explanation]} key={name} name={name} place="below">
        <div className="sheet-figures">
          {Array.map(figures, ({ says, verdict, ...miniature }) => {
            return (
              <SheetFigure key={verdict} says={says} verdict={verdict}>
                <Miniature {...miniature} />
              </SheetFigure>
            );
          })}
        </div>
      </SheetPart>
    );
  });
};

/**
 * One principle after the other.
 */
export const Gestalt = meta.story({
  render: () => {
    return (
      <Sheet lead={['People see groups before they read words.', 'The rules are in docs/agents/user-interface.md.']} title="Gestalt">
        <Principles />
      </Sheet>
    );
  },
});

Gestalt.test('shows each screen whole', async ({ canvasElement }) => {
  const proportions = Array.map(Array.fromIterable(canvasElement.querySelectorAll('.miniature')), (miniature) => {
    const { height, width } = miniature.getBoundingClientRect();

    return Number.round(width / height, 1);
  });

  const parts = Array.map(Array.fromIterable(canvasElement.querySelectorAll('.miniature-window')), (shownWindow) => {
    const frame = shownWindow.parentElement;

    return Number.round(shownWindow.getBoundingClientRect().width / (frame?.clientWidth ?? 0), 2);
  });

  await expect(Array.dedupe(proportions)).toStrictEqual([1.6]);
  await expect(Array.dedupe(parts)).toStrictEqual([1]);
});
