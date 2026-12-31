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
};
