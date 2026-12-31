import type { StoredCollections } from '#.storybook/stored-documents.ts';

/**
 * The invented sessions that build the ordering page.
 */
export const EXAMPLE_SESSIONS: StoredCollections[string] = {
  basket: {
    activeAt: '2026-04-15T09:26:00Z',
    doing: 'Trying the basket with a hundred kinds of bread.',
    engine: true,
    lane: 'engine',
    links: [
      {
        label: 'Issue 12',
        to: 'issues/12',
      },
      {
        label: 'Pull request 34',
        to: 'pull/34',
      },
    ],
    order: 1,
    startedAt: '2026-04-15T08:05:00Z',
    state: 'working',
    stream: 'ordering',
    // oxlint-disable-next-line unicorn/no-thenable -- The stored name, and nobody awaits a document.
    then: 'the basket on a phone without a network',
    title: 'The basket on a phone',
    usual: 90,
  },
  feedback: {
    links: [
      {
        label: 'Issue 30',
        to: 'issues/30',
      },
    ],
    note: 'Whenever nothing else waits.',
    order: 7,
    state: 'waiting',
    title: 'Answers to the first letters',
  },
  ovens: {
    after: ['basket', 'photographs'],
    lane: 'engine',
    links: [
      {
        label: 'Issue 21',
        to: 'issues/21',
      },
    ],
    order: 3,
    state: 'waiting',
    stream: 'ordering',
    title: 'Orders for the same day',
  },
  photographs: {
    links: [
      {
        label: 'Issue 18',
        to: 'issues/18',
      },
    ],
    order: 2,
    state: 'waiting',
    stream: 'ordering',
    title: 'Photographs of cakes',
  },
  plan: {
    order: 0,
    state: 'done',
    stream: 'ordering',
    title: 'The plan',
  },
  receipts: {
    activeAt: '2026-04-15T08:58:00Z',
    doing: 'Writing a receipt as a file.',
    links: [
      {
        label: 'Issue 25',
        to: 'issues/25',
      },
    ],
    order: 5,
    startedAt: '2026-04-15T06:30:00Z',
    state: 'working',
    stream: 'receipts',
    title: 'Receipts as a file',
    usual: 60,
  },
  taxes: {
    after: ['receipts'],
    links: [
      {
        label: 'Issue 26',
        to: 'issues/26',
      },
    ],
    order: 6,
    state: 'waiting',
    stream: 'receipts',
    title: 'Taxes on a receipt',
  },
};

/**
 * The invented streams that they work in.
 */
export const EXAMPLE_STREAMS: StoredCollections[string] = {
  ordering: {
    goal: 'Whoever orders in the morning has their bread at noon.',
    order: 1,
    tickets: [
      {
        issue: 9,
        state: 'done',
        title: 'Opening hours',
      },
      {
        issue: 12,
        state: 'working',
        title: 'The basket on a phone',
      },
      {
        issue: 18,
        state: 'waiting',
        title: 'Photographs of cakes',
      },
      {
        issue: 21,
        state: 'waiting',
        title: 'Orders for the same day',
      },
    ],
    title: 'Ordering',
  },
  receipts: {
    goal: 'A receipt that an office accepts.',
    order: 2,
    tickets: [
      {
        issue: 25,
        state: 'working',
        title: 'Receipts as a file',
      },
      {
        issue: 26,
        state: 'waiting',
        title: 'Taxes on a receipt',
      },
    ],
    title: 'Receipts',
  },
};
