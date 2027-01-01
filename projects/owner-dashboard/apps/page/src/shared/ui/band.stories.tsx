import { Detail } from '@microeinhundert/flow-map/parts';
import { Option } from 'effect';

import preview from '#.storybook/preview.ts';
import { Band } from '#src/shared/ui/band.tsx';
import { Section } from '#src/shared/ui/section.tsx';

/**
 * A strip across the page. It keeps what stands in it off the edges and no wider than can be read.
 *
 * @summary Gives one or two sections their place on the page; it has no name and no look of its own.
 */
const meta = preview.meta({
  args: {
    children: (
      <>
        <Section anchor="merges" lead={Option.none()} title="Merge">
          <Detail>What only the owner merges.</Detail>
        </Section>
        <Section anchor="tasks" lead={Option.none()} title="Do">
          <Detail>What only the owner can do.</Detail>
        </Section>
      </>
    ),
    columns: 2,
    isTinted: false,
  },
  component: Band,
  title: 'Parts/Band',
});

/**
 * Two parts side by side.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * On a phone they stand one under the other.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'small',
    },
  },
});

/**
 * On a ground of its own.
 */
export const Tinted = meta.story({
  args: {
    isTinted: true,
  },
  tags: ['picture'],
});
