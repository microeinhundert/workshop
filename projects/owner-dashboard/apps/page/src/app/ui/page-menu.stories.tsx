import preview from '#.storybook/preview.ts';
import { PageMenu } from '#src/app/ui/page-menu.tsx';

/**
 * Leads to the parts of the page.
 *
 * @summary Stands once on the page, under its top. A count is there only while something waits for the owner.
 */
const meta = preview.meta({
  args: {
    parts: [
      {
        anchor: 'merges',
        count: 2,
        name: 'Merge',
      },
      {
        anchor: 'tasks',
        count: 0,
        name: 'Do',
      },
      {
        anchor: 'decisions',
        count: 0,
        name: 'Decisions',
      },
      {
        anchor: 'log',
        count: 0,
        name: 'Log',
      },
    ],
  },
  component: PageMenu,
  title: 'Page menu',
});

/**
 * With two merges that wait.
 */
export const Main = meta.story({
  tags: ['picture'],
});

/**
 * All names fit on a phone.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'small',
    },
  },
  tags: ['picture'],
});
