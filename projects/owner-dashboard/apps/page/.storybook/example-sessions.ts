import { DocumentIdSchema } from '@microeinhundert/owner-dashboard-documents';
import { Option } from 'effect';

import { exampleMoment } from '#.storybook/example-moments.ts';
import { EXAMPLE_ISSUE } from '#.storybook/github-examples.ts';
import type { Gate } from '#src/features/map/model/gate.ts';
import type { Session } from '#src/features/map/model/session.ts';
import type { WorkStream } from '#src/features/map/model/work-stream.ts';

/**
 * A session that waits, and says no more than its name.
 */
export const WAITING_SESSION: Session = {
  activeAt: Option.none(),
  after: [],
  doing: Option.none(),
  engine: Option.none(),
  health: Option.none(),
  healthNote: Option.none(),
  id: DocumentIdSchema.make('ovens'),
  lane: Option.some('engine'),
  links: [EXAMPLE_ISSUE],
  note: Option.none(),
  order: Option.some(2),
  reportedAt: Option.none(),
  sidebar: Option.none(),
  startedAt: Option.none(),
  state: Option.some('waiting'),
  stream: Option.some(DocumentIdSchema.make('ordering')),
  // oxlint-disable-next-line unicorn/no-thenable -- The stored name, and nobody awaits a session.
  then: Option.none(),
  title: Option.some('Orders for the same day'),
  usual: Option.none(),
};

/**
 * A session at work, which has the engine.
 */
export const WORKING_SESSION: Session = {
  ...WAITING_SESSION,
  activeAt: Option.some(exampleMoment('2026-04-15T09:26:00Z')),
  doing: Option.some('Trying the basket with a hundred kinds of bread.'),
  engine: Option.some(true),
  id: DocumentIdSchema.make('basket'),
  order: Option.some(1),
  startedAt: Option.some(exampleMoment('2026-04-15T08:05:00Z')),
  state: Option.some('working'),
  // oxlint-disable-next-line unicorn/no-thenable -- The stored name, and nobody awaits a session.
  then: Option.some('the basket on a phone without a network'),
  title: Option.some('The basket on a phone'),
  usual: Option.some(90),
};

/**
 * What waits for the owner behind a session, not yet.
 */
export const LATER_GATE: Gate = {
  after: WORKING_SESSION.id,
  expected: Option.some({
    from: exampleMoment('2026-04-15T12:00:00Z'),
    to: exampleMoment('2026-04-15T14:00:00Z'),
  }),
  holds: Option.some('the cakes in the shop'),
  id: DocumentIdSchema.make('taste'),
  isDue: false,
  kind: 'task',
  references: [EXAMPLE_ISSUE],
  title: 'Taste the new cakes',
  waits: Option.some('the first cakes'),
  why: Option.some('Only you know how they should taste.'),
};

/**
 * A stream with a ticket in each state.
 */
export const ORDERING: WorkStream = {
  goal: Option.some('Whoever orders in the morning has their bread at noon.'),
  id: DocumentIdSchema.make('ordering'),
  order: Option.none(),
  tickets: [
    {
      issue: Option.some(EXAMPLE_ISSUE),
      state: Option.some('done'),
      title: Option.some('Opening hours'),
    },
    {
      issue: Option.none(),
      state: Option.some('working'),
      title: Option.some('The basket on a phone'),
    },
    {
      issue: Option.none(),
      state: Option.none(),
      title: Option.some('Orders for the same day'),
    },
  ],
  title: Option.some('Ordering'),
};
