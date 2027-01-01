import { Array, Option } from 'effect';

import type { FlowMapDescription, MapAttachment, MapBlock, MapGroup } from '#src/features/map/model/flow-map-description.ts';
import { placeId } from '#src/features/map/model/place-id.ts';

/**
 * A page that every example links to.
 */
const EXAMPLE_LINK = {
  label: 'Page 12: the order of the day',
  mark: '12',
  url: 'https://example.com/pages/12',
};

/**
 * A block that has not begun, and says no more than its title.
 */
export const OPEN_BLOCK: MapBlock = {
  attachments: [],
  details: [],
  id: placeId('ovens'),
  isActive: false,
  lead: Option.none(),
  links: [EXAMPLE_LINK],
  next: Option.none(),
  status: Option.none(),
  title: 'Heat the ovens',
  warning: Option.none(),
};

/**
 * What hangs on a block, not due yet.
 */
export const LATER_ATTACHMENT: MapAttachment = {
  caption: 'To sign later',
  details: ['Expected at noon.', 'Only the baker knows how it should taste.'],
  id: placeId('taste'),
  isDue: false,
  links: [EXAMPLE_LINK],
  title: 'Taste the first loaf',
};

/**
 * A block that goes on now, with something that hangs on it.
 */
export const ACTIVE_BLOCK: MapBlock = {
  ...OPEN_BLOCK,
  attachments: [LATER_ATTACHMENT],
  details: ['Then: the rolls', '25 min so far, usual is 40 min.'],
  id: placeId('dough'),
  isActive: true,
  lead: Option.some('Kneading the dough for a hundred loaves.'),
  next: Option.some('Leads to: Heat the ovens'),
  status: Option.some('In the kitchen since 05:10'),
  title: 'Make the dough',
};

/**
 * A block beside the line, which one of the line waits for.
 */
const SIDE_BLOCK: MapBlock = {
  ...OPEN_BLOCK,
  id: placeId('wood'),
  next: Option.some('Leads to: Heat the ovens'),
  title: 'Fetch the wood',
};

/**
 * A block that has not begun and has all a block can have, with
 * a word longer than its line and more marks than fit beside it.
 */
const FULL_BLOCK: MapBlock = {
  ...OPEN_BLOCK,
  details: ['As soon as the shop is swept.'],
  id: placeId('baskets'),
  links: Array.map(['1204', '1205', '1206', '1207', '1208'], (mark) => {
    return {
      ...EXAMPLE_LINK,
      label: `Page ${mark}: the baskets`,
      mark,
    };
  }),
  status: Option.some('Waits for the shop'),
  title: 'Set out the Sonnenblumenkernbrotverkaufskörbe',
  warning: Option.some('A basket is missing.'),
};

/**
 * A group with a step in each state.
 */
export const EXAMPLE_GROUP: MapGroup = {
  beside: [SIDE_BLOCK],
  id: placeId('morning'),
  line: [ACTIVE_BLOCK, OPEN_BLOCK],
  progress: Option.some({
    label: 'Show 3 steps',
    steps: [
      {
        link: Option.some(EXAMPLE_LINK),
        progress: 'done',
        status: 'Done',
        title: 'Buy the flour',
      },
      {
        link: Option.none(),
        progress: 'active',
        status: 'Goes on',
        title: 'Make the dough',
      },
      {
        link: Option.none(),
        progress: 'open',
        status: 'To do',
        title: 'Heat the ovens',
      },
    ],
    summary: '1 of 3 done',
  }),
  text: Option.some('Whoever comes at seven finds warm bread.'),
  title: 'The morning',
};

/**
 * A map with every kind of line.
 */
export const EXAMPLE_MAP: FlowMapDescription = {
  connections: [
    {
      from: placeId('dough'),
      isInSequence: true,
      to: placeId('ovens'),
    },
    {
      from: placeId('wood'),
      isInSequence: false,
      to: placeId('ovens'),
    },
  ],
  groups: [EXAMPLE_GROUP],
};

/**
 * The same map with nothing on it to press but links, as an image shows it.
 */
export const STILL_MAP: FlowMapDescription = {
  ...EXAMPLE_MAP,
  groups: [
    {
      ...EXAMPLE_GROUP,
      line: [
        {
          ...ACTIVE_BLOCK,
          attachments: [
            {
              ...LATER_ATTACHMENT,
              details: [],
              links: [],
            },
          ],
          warning: Option.some('The flour runs out.'),
        },
        OPEN_BLOCK,
        FULL_BLOCK,
      ],
      progress: Option.none(),
    },
  ],
};
