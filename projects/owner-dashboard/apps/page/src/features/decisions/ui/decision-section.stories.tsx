import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';
import { expect, fn } from 'storybook/test';

import { EXAMPLE_NOW, exampleMoment } from '#.storybook/example-moments.ts';
import { EXAMPLE_ISSUE } from '#.storybook/github-examples.ts';
import { inBand } from '#.storybook/in-band.tsx';
import preview from '#.storybook/preview.ts';
import type { Decision } from '#src/features/decisions/model/decision.ts';
import { DecisionSection } from '#src/features/decisions/ui/decision-section.tsx';

/**
 * A decision nobody has objected to.
 */
const WEIGHT: Decision = {
  at: Option.some(exampleMoment('2026-04-15T06:20:00Z')),
  id: DocumentIdSchema.make('weight'),
  links: [EXAMPLE_ISSUE],
  objected: Option.none(),
  objectedAt: Option.none(),
  text: Option.some('Bread is shown by weight.'),
  why: Option.some('Two loaves of one name can differ by half. The price of a loaf alone would mislead.'),
};

/**
 * A decision the owner objected to.
 */
const OBJECTED: Decision = {
  ...WEIGHT,
  at: Option.some(exampleMoment('2026-04-14T15:00:00Z')),
  id: DocumentIdSchema.make('objected'),
  links: [],
  objected: Option.some(true),
  text: Option.some('Orders close at six in the evening.'),
  why: Option.some('The dough for the next day is made then.'),
};

/**
 * What was decided without the owner. Each can be objected to, and an objection taken back.
 *
 * @summary Decisions that stand unless the owner objects. What waits for the owner before it can go on is a task.
 */
const meta = preview.meta({
  args: {
    decisions: [WEIGHT, OBJECTED],
    now: EXAMPLE_NOW,
    onChange: fn<() => void>(),
  },
  component: DecisionSection,
  decorators: [inBand],
  title: 'Sections/Decisions',
});

/**
 * One that stands, and one with an objection.
 */
export const Main = meta.story({
  tags: ['picture'],
});

Main.test('tells of an objection', async ({ args, canvas, userEvent }) => {
  await userEvent.click(
    canvas.getByRole('button', {
      name: 'Object: Bread is shown by weight.',
    }),
  );
  await expect(args.onChange).toHaveBeenCalledOnce();
});

/**
 * With nothing but an ID that could be read.
 */
export const Incomplete = meta.story({
  args: {
    decisions: [
      {
        ...WEIGHT,
        at: Option.none(),
        links: [],
        text: Option.none(),
        why: Option.none(),
      },
    ],
  },
});
