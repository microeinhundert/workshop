import { EXAMPLE_SESSIONS, EXAMPLE_STREAMS } from '#.storybook/example-work.ts';
import type { StoredCollections } from '#.storybook/stored-documents.ts';

/**
 * An invented dashboard, as it is stored: somebody builds a bakery's ordering page.
 */
export const EXAMPLE_DOCUMENTS: StoredCollections = {
  decisions: {
    'order-deadline': {
      at: '2026-04-14T15:00:00Z',
      objected: true,
      text: 'Orders close at six in the evening.',
      why: 'The dough for the next day is made then.',
    },
    'shown-by-weight': {
      at: '2026-04-15T06:20:00Z',
      links: [
        {
          label: 'Issue 12',
          to: 'issues/12',
        },
      ],
      text: 'Bread is shown by weight.',
      why: 'Two loaves of one name can differ by half. The price of a loaf alone would mislead.',
    },
  },
  log: {
    'basket-merged': {
      at: '2026-04-15T08:42:00Z',
      links: [
        {
          label: 'Pull request 34',
          to: 'pull/34',
        },
        {
          label: 'Issue 12',
          to: 'issues/12',
        },
      ],
      text: 'The basket keeps its bread overnight.',
    },
    'colours-chosen': {
      at: '2026-04-13T14:20:00Z',
      text: 'The page takes the colours of the shop window.',
    },
    'first-order': {
      at: '2026-04-15T07:05:00Z',
      text: 'The first order went through from a phone.',
    },
    'opening-hours': {
      at: '2026-04-14T16:10:00Z',
      links: [
        {
          label: 'Issue 9',
          to: 'issues/9',
        },
      ],
      text: 'Opening hours can differ on a holiday.',
    },
    'pictures-smaller': {
      at: '2026-04-14T09:55:00Z',
      text: 'Pictures of cakes load in half the time.',
    },
    'plan-written': {
      at: '2026-04-12T10:00:00Z',
      links: [
        {
          label: 'The plan',
          to: 'issues/1',
        },
      ],
      text: 'The plan for the ordering page stands.',
    },
    'receipt-readable': {
      at: '2026-04-13T18:30:00Z',
      text: 'A receipt can be read aloud by a screen reader.',
    },
  },
  merges: {
    'basket-kept': {
      order: 1,
      pullRequest: 34,
      state: 'ready',
      title: 'The basket keeps its bread',
      untested: ['With a hundred kinds of bread', 'On a phone without a network'],
      why: 'Whoever comes back finds what they had chosen.',
    },
    'cake-pictures': {
      after: 'photographs',
      expected: {
        from: '2026-04-15T12:00:00Z',
        to: '2026-04-15T14:00:00Z',
      },
      order: 3,
      pullRequest: 38,
      state: 'waiting',
      title: 'Pictures of cakes',
      waits: 'the photographs',
      why: 'A cake sells by its look.',
    },
    'closing-time': {
      after: 'basket',
      order: 2,
      pullRequest: 36,
      state: 'ready',
      title: 'Orders close at six',
      why: 'Nobody orders bread that is not baked any more.',
    },
    'second-version': {
      kind: 'release',
      order: 4,
      pullRequest: 40,
      state: 'ready',
      title: 'Version 2 of the ordering page',
      why: 'Brings the basket to every shop.',
    },
  },
  sessions: EXAMPLE_SESSIONS,
  status: {
    now: {
      checkedAt: '2026-04-15T09:12:00Z',
      line: {
        from: '2026-04-16T13:00:00Z',
        note: 'Four sessions are left, one after another.',
        to: '2026-04-16T19:00:00Z',
      },
      usage: {
        note: 'It lasts until Sunday.',
        percent: 41,
      },
    },
  },
  streams: EXAMPLE_STREAMS,
  tasks: {
    'awning-colour': {
      group: 'now',
      holds: 'the pictures of the shop',
      order: 1,
      title: 'Choose the colour of the awning',
      why: 'The page takes its first colour from it.',
    },
    'card-reader': {
      changedAt: '2026-04-14T09:00:00Z',
      group: 'now',
      order: 5,
      status: 'done',
      title: 'Order the card reader',
      why: 'Half of the customers pay by card.',
    },
    'oven-hours': {
      group: 'any',
      links: [
        {
          label: 'Issue 21',
          to: 'issues/21',
        },
      ],
      order: 3,
      title: 'Say when the oven is free',
      why: 'Then cakes could be ordered for the same day.',
    },
    'print-labels': {
      group: 'now',
      more: 'The printer has to be on, and labels have to be in it.',
      note: 'It takes about a minute.',
      order: 2,
      steps: [
        {
          code: ['bakery labels --check'],
          text: 'See whether the printer answers:',
        },
        {
          code: ['bakery labels --print bread', 'bakery labels --print cakes'],
          text: 'Print both kinds:',
        },
      ],
      title: 'Print the new labels',
      waits: 'the shop to be closed',
      why: 'The labels in the shop still have the old prices.',
    },
    'shop-sign': {
      changedAt: '2026-04-15T07:00:00Z',
      order: 6,
      status: 'done',
      title: 'Hang up the sign with the address',
    },
    'summer-menu': {
      group: 'later',
      order: 4,
      title: 'Write the menu for the summer',
      why: 'Ice cream needs a page of its own.',
    },
    'taste-session': {
      after: 'ovens',
      group: 'later',
      holds: 'the cakes in the shop',
      order: 7,
      title: 'Taste the new cakes',
      why: 'Only you know how they should taste.',
    },
  },
};
