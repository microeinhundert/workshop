import { Function, Option } from 'effect';
import { type ReactElement, useState } from 'react';
import { expect } from 'storybook/test';

import { placeOf } from '#.storybook/place-of-words.ts';
import preview from '#.storybook/preview.ts';
import { EmptyWindow, SMALLEST_WINDOW, WINDOW_PARAMETERS } from '#.storybook/surroundings.tsx';
import { ButtonCommand } from '#src/shared/ui/button.tsx';
import { FactList } from '#src/shared/ui/fact-list.tsx';
import { Lead } from '#src/shared/ui/lead.tsx';
import { Lines } from '#src/shared/ui/lines.tsx';
import { Note } from '#src/shared/ui/note.tsx';
import { Page } from '#src/shared/ui/page.tsx';
import { Title } from '#src/shared/ui/title.tsx';

/**
 * A screen to read and to decide on. A person who must know something
 * before they press takes a page; one who only watches takes a poster.
 *
 * - It is read from the upper left to the lower right: what it is about, the
 *   sentence that matters, a line, what is to be known, and what can be done.
 * - Its two columns begin below the P and the second E of the name,
 *   and nothing begins anywhere else but the facts, halfway between.
 * - A button is half the first column wide, alone as well as beside another, so
 *   every page has the same buttons, and one more can join while the page stands.
 * - It has three groups with one space between them. The window's height never takes from it: the name below does.
 *
 * @summary A screen to read and decide on before a person presses; where they only watch, take the poster.
 */
const meta = preview.meta({
  args: {
    actions: <ButtonCommand buttonRef={null} isBusy={false} label="Try again" look="main" onPress={Function.constVoid} size="normal" />,
    facts: <FactList caption={Option.none()} facts={[['Check your internet connection, then try again.'], ['What has arrived so far is kept.']]} />,
    factsAnchor: 'facts',
    lead: <Lead lines={['The Launcher couldn’t reach the download.']} tone="plain" />,
    leadAnchor: 'lead',
    note: <Note lines={[]} tone="plain" />,
    title: (
      <Title describedBy="lead facts" titleRef={null} tone="plain">
        <Lines lines={['The download', 'stopped']} />
      </Title>
    ),
  },
  component: Page,
  decorators: [
    (Story) => {
      return (
        <EmptyWindow>
          <Story />
        </EmptyWindow>
      );
    },
  ],
  parameters: WINDOW_PARAMETERS,
  title: 'Parts/Page',
});

/**
 * With one step.
 */
export const OneStep = meta.story();

/**
 * With a choice of two, whose buttons share the first column, and the note that belongs to them close beside.
 */
export const Choice = meta.story({
  args: {
    actions: (
      <>
        <ButtonCommand buttonRef={null} isBusy={false} label="Yes, send reports" look="other" onPress={Function.constVoid} size="normal" />
        <ButtonCommand buttonRef={null} isBusy={false} label="No, send nothing" look="other" onPress={Function.constVoid} size="normal" />
      </>
    ),
    facts: (
      <FactList
        caption={Option.some('What a report holds:')}
        facts={[
          ['What went wrong and', 'where in the code'],
          ['What came', 'before it'],
          ['How long', 'things took'],
          ['Your Mac’s chip, memory', 'and macOS version'],
        ]}
      />
    ),
    lead: <Lead lines={['We remove your name and address.', 'Your files and screen are never sent.']} tone="plain" />,
    note: <Note lines={['Nothing is sent before a yes.', 'Change your answer at any time, at the top right.']} tone="plain" />,
    title: (
      <Title describedBy="lead facts" titleRef={null} tone="plain">
        <Lines lines={['Tell us what', 'goes wrong?']} />
      </Title>
    ),
  },
  tags: ['picture'],
});

Choice.test('describes its title by what is read with it', async ({ canvas }) => {
  await expect(canvas.getByRole('heading')).toHaveAccessibleDescription(/^We remove your name and address\. Your files and screen are never sent\. What a report holds:/u);
});

/**
 * The buttons of a page that a second one joins once the first is pressed.
 */
const JoinedButtons = (): ReactElement => {
  const [isJoined, setIsJoined] = useState(false);

  return (
    <>
      <ButtonCommand
        buttonRef={null}
        isBusy={false}
        label="Try again"
        look="other"
        onPress={() => {
          setIsJoined(true);
        }}
        size="normal"
      />
      {isJoined && <ButtonCommand buttonRef={null} isBusy={false} label="Restart to update" look="main" onPress={Function.constVoid} size="normal" />}
    </>
  );
};

/**
 * With one step, which another joins while the page stands. It comes behind the
 * first, and the first stays as it is, so that nobody presses the wrong one.
 */
export const Joined = meta.story({
  args: {
    actions: <JoinedButtons />,
  },
});

Joined.test('leaves the first button where it is and as wide as it is', async ({ canvas, userEvent }) => {
  const first = canvas.getByRole('button', {
    name: 'Try again',
  });

  const alone = placeOf(first);

  await userEvent.click(first);

  const joining = await canvas.findByRole('button', {
    name: 'Restart to update',
  });

  await expect(placeOf(first)).toStrictEqual(alone);
  await expect(joining.getBoundingClientRect().width).toBeCloseTo(alone.width, 0);
});

/**
 * Without facts, where the lead says it all: no empty space is left for them.
 */
export const WithoutFacts = meta.story({
  args: {
    facts: null,
  },
  name: 'Without facts',
});

/**
 * A press that did not work, beside the longest choice there is.
 */
export const Refused = meta.story({
  args: {
    actions: (
      <>
        <ButtonCommand buttonRef={null} isBusy={false} label="Play with softened flashes" look="main" onPress={Function.constVoid} size="normal" />
        <ButtonCommand buttonRef={null} isBusy={false} label="Play with full flashes" look="other" onPress={Function.constVoid} size="normal" />
      </>
    ),
    note: <Note lines={['That didn’t work. Try again,', 'or close the Stage and start it again.']} tone="alert" />,
  },
});

Refused.test('stays inside the smallest window', SMALLEST_WINDOW, async ({ canvas }) => {
  await expect(canvas.getByRole('status').getBoundingClientRect().right).toBeLessThan(960 - 25);
});
