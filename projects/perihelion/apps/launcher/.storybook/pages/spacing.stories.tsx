import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, Option } from 'effect';
import type { ReactElement } from 'react';
import { expect } from 'storybook/test';

import { Length } from '#.storybook/length.tsx';
import { below, beside, Miniature } from '#.storybook/miniature.tsx';
import preview from '#.storybook/preview.ts';
import { Sheet, SheetFigure, SheetPart } from '#.storybook/sheet.tsx';
import { OPENING_WINDOW } from '#.storybook/surroundings.tsx';
import { groupsOn, type Token } from '#.storybook/token-groups.ts';
import { TokenList } from '#.storybook/token-list.tsx';

/**
 * Props of {@link Comparison}.
 */
interface ComparisonProps {
  readonly token: Token;
}

/**
 * Where each space can be seen on a real screen, and what goes wrong there once it is worth something else.
 */
const EXAMPLES = LookupTable.make({
  '--space-between': {
    marks: [below('.page-title', '.page-rule'), below('.page-rule', '.facts'), below('.facts', '.page-foot')],
    right: 'The title, the facts and the buttons are three groups at a glance.',
    screen: 'the question beside a ready Stage',
    wrong: 'As near as a label to its facts, they run into one another.',
    wrongWorth: 'calc(var(--space-within) * 0.6)',
  },
  '--space-buttons': {
    marks: [beside('.page-actions > :first-child', '.page-actions > :nth-child(2)')],
    right: 'Two answers to one question: near each other, and clearly two.',
    screen: 'the question beside a ready Stage',
    wrong: 'They look like one button with two halves, and are easily missed.',
    wrongWorth: 'calc(3 * var(--unit))',
  },
  '--space-columns': {
    marks: [beside('.page-actions > :last-child', '.note')],
    right: 'The note explains the buttons, and is read by itself.',
    screen: 'the question beside a ready Stage',
    wrong: 'It touches the button, as if it were a part of its label.',
    wrongWorth: 'calc(4 * var(--unit))',
  },
  '--space-edge': {
    marks: [below('.header', '.title')],
    right: 'The title has air above it, and the header stays in the background.',
    screen: 'the question beside a ready Stage',
    wrong: 'The header sits on the title, and reads like its first line.',
    wrongWorth: 'calc(var(--space-within) * 0.3)',
  },
  '--space-field': {
    marks: [below('.field-label', '.text-field'), below('.text-field', '.field-help')],
    right: 'The label, the line to type in and its help are one thing.',
    screen: 'a Show to be started',
    wrong: 'The label drifts off, and the help could be anything’s.',
    wrongWorth: 'var(--space-within)',
  },
  '--space-header': {
    marks: [beside('.header .status', '.header .status + *')],
    right: 'The button follows from what the words say.',
    screen: 'the question beside a ready Stage',
    wrong: 'The words are pressed against the frame.',
    wrongWorth: '0.2rem',
  },
  '--space-name': {
    marks: [below('.page-foot', '.name')],
    right: 'The name is the ground the page stands on, and no part of it.',
    screen: 'the question beside a ready Stage',
    wrong: 'The brightest thing in the window pushes against the buttons.',
    wrongWorth: 'calc(var(--space-within) * 0.6)',
  },
  '--space-within': {
    marks: [below('.facts-caption', '.facts-items')],
    right: 'The label is nearer to its facts than to the rule above it.',
    screen: 'the question beside a ready Stage',
    wrong: 'As far from its facts as from the rule, it belongs to neither.',
    wrongWorth: 'var(--space-between)',
  },
  '--space-word': {
    marks: [beside('.header .status > :first-child', '.header .figure')],
    right: 'The figure is the next word of the sentence.',
    screen: 'the question during a download',
    wrong: 'The words and the figure run together.',
    wrongWorth: 'calc(1.5 * var(--unit))',
  },
});

/**
 * The same screen with the space as it is, and with another one in its place.
 */
const Comparison = ({ token }: ComparisonProps): ReactElement => {
  const { marks, right, screen, wrong, wrongWorth } = Option.getOrThrowWith(EXAMPLES.lookup(token.name), () => {
    return new Error(`${token.name} has no example on the page about spacing`);
  });

  return (
    <div className="sheet-figures">
      <SheetFigure says={right} verdict="Right">
        <Miniature marks={marks} screen={screen} zoom={0.75} />
      </SheetFigure>
      <SheetFigure says={wrong} verdict="Wrong">
        <Miniature
          marks={marks}
          otherTokens={{
            [token.name]: wrongWorth,
          }}
          screen={screen}
          zoom={0.75}
        />
      </SheetFigure>
    </div>
  );
};

/**
 * Every space, read from the stylesheet the app itself uses, and shown on the app's own screens.
 */
const meta = preview.meta({
  globals: OPENING_WINDOW.globals,
  parameters: {
    undecided: [
      {
        // axe counts the clipped rest of an enlarged window as lying over the words round it.
        reason: 'The same words on the same ground are measured on the page Gestalt, whose windows are not enlarged.',
        rule: 'color-contrast',
        target: '.sheet *',
      },
    ],
  },
  tags: ['!autodocs'],
  title: 'Foundations/Spacing',
});

/**
 * The spaces by the relation each stands for, right and wrong.
 */
export const Spacing = meta.story({
  render: () => {
    return (
      <Sheet lead={['A distance says what belongs together.', 'Text never stands squeezed between two things.']} title="Spacing">
        {Array.map(groupsOn('spacing'), ({ explanation, name, tokens }) => {
          return (
            <SheetPart explanation={explanation} key={name} name={name} place="below">
              <TokenList
                show={(token) => {
                  return (
                    <>
                      <Length token={token} />
                      <Comparison token={token} />
                    </>
                  );
                }}
                tokens={tokens}
              />
            </SheetPart>
          );
        })}
      </Sheet>
    );
  },
});

Spacing.test('shows a wrong example that differs', async ({ canvasElement }) => {
  const comparisons = canvasElement.querySelectorAll('.sheet-figures');

  await expect(comparisons.length).toBeGreaterThan(0);

  const alike = Array.filter(Array.fromIterable(comparisons), (comparison) => {
    const marks = Array.map(Array.fromIterable(comparison.querySelectorAll('.miniature')), (miniature) => {
      return miniature.querySelector('.miniature-mark')?.getAttribute('style');
    });

    return Array.dedupe(marks).length < marks.length;
  });

  await expect(alike).toHaveLength(0);
});
