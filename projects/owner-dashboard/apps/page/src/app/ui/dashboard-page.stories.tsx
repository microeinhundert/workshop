import { expect, screen, waitFor } from 'storybook/test';

import { DARK } from '#.storybook/dark.ts';
import { EXAMPLE_DOCUMENTS } from '#.storybook/example-documents.ts';
import { ExamplePage } from '#.storybook/example-page.tsx';
import preview from '#.storybook/preview.ts';

/**
 * A wide window that holds the whole page.
 */
const WHOLE_WINDOW = {
  viewport: {
    value: 'wholeLarge',
  },
};

/**
 * The whole page over documents in memory.
 *
 * @summary The page itself: nothing else renders it.
 */
const meta = preview.meta({
  args: {
    documents: EXAMPLE_DOCUMENTS,
    refusesChanges: false,
  },
  component: ExamplePage,
  play: async ({ canvas }) => {
    await waitFor(async () => {
      await expect(canvas.getByRole('main')).toHaveAttribute('aria-busy', 'false');
    });
  },
  title: 'Page',
});

/**
 * As its owner finds it on a morning of work.
 */
export const Main = meta.story({
  globals: WHOLE_WINDOW,
  tags: ['picture'],
});

Main.test('shows what is stored', async ({ canvas }) => {
  await expect(await canvas.findByText('The basket keeps its bread overnight.')).toBeVisible();
});

Main.test('saves an objection and takes it back, with the focus where it was', async ({ canvas, step, userEvent }) => {
  await step('A press objects, and a message says what follows', async () => {
    await userEvent.click(
      await canvas.findByRole('button', {
        name: 'Object: Bread is shown by weight.',
      }),
    );
    await expect(await screen.findByRole('alert')).toHaveTextContent('I look at it at my next check.');
    await expect(
      canvas.getByRole('button', {
        name: 'Take back: Bread is shown by weight.',
      }),
    ).toHaveFocus();
  });

  await step('the next press takes it back', async () => {
    await userEvent.keyboard('{Enter}');
    await expect(
      await canvas.findByRole('button', {
        name: 'Object: Bread is shown by weight.',
      }),
    ).toHaveFocus();
    await expect(await screen.findByText('Objection taken back.')).toBeVisible();
  });
});

Main.test('saves a tick, and the undo of its message takes it back', async ({ canvas, step, userEvent }) => {
  await step('A press ticks the merge', async () => {
    await userEvent.click(
      canvas.getByRole('checkbox', {
        name: 'I merged: Orders close at six',
      }),
    );
    await expect(
      await canvas.findByRole('checkbox', {
        name: 'Not merged after all: Orders close at six',
      }),
    ).toBeChecked();
  });

  await step('the undo opens it again', async () => {
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Undo',
      }),
    );
    await expect(
      await canvas.findByRole('checkbox', {
        name: 'I merged: Orders close at six',
      }),
    ).not.toBeChecked();
  });
});

Main.test('leaves open what was opened while the documents change', async ({ canvas, step, userEvent }) => {
  await step('A press shows what is not tested', async () => {
    await userEvent.click(
      canvas.getByRole('button', {
        name: '2 things not tested yet',
      }),
    );
    await expect(canvas.getByText('On a phone without a network')).toBeVisible();
  });

  await step('it is still there once another merge is ticked', async () => {
    await userEvent.click(
      canvas.getByRole('checkbox', {
        name: 'I merged: Orders close at six',
      }),
    );
    await canvas.findByRole('checkbox', {
      name: 'Not merged after all: Orders close at six',
    });
    await expect(canvas.getByText('On a phone without a network')).toBeVisible();
  });
});

/**
 * On a phone, where a time stands over what happened.
 */
export const Phone = meta.story({
  globals: {
    viewport: {
      value: 'wholeSmall',
    },
  },
  tags: ['picture'],
});

/**
 * In the dark, as the frame of the page asks for it.
 */
export const Dark = meta.story({
  ...DARK,
  globals: WHOLE_WINDOW,
  tags: ['picture'],
});

/**
 * Where nothing was decided without the owner, the part about it is not there.
 */
export const NothingDecided = meta.story({
  args: {
    documents: {
      ...EXAMPLE_DOCUMENTS,
      decisions: {},
    },
  },
  name: 'Nothing decided',
  tags: ['!autodocs'],
});

NothingDecided.test('has no part about decisions', async ({ canvas }) => {
  await canvas.findByRole('region', {
    name: 'Log',
  });
  await expect(
    canvas.queryByRole('region', {
      name: 'Decided without you',
    }),
  ).toBeNull();
});

/**
 * The database saves nothing: the page says so, and goes on showing what is stored.
 */
export const NotSaved = meta.story({
  args: {
    refusesChanges: true,
  },
  name: 'Not saved',
  tags: ['!autodocs'],
});

NotSaved.test('says that a change was not saved', async ({ canvas, userEvent }) => {
  await userEvent.click(
    await canvas.findByRole('button', {
      name: 'Object: Bread is shown by weight.',
    }),
  );
  await expect(await screen.findByText('That was not saved. Try again.')).toBeVisible();
  await expect(
    canvas.getByRole('button', {
      name: 'Object: Bread is shown by weight.',
    }),
  ).toBeVisible();
});
