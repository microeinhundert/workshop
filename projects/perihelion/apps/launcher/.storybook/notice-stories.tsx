import { Array, Function, pipe, Struct } from 'effect';
import type { ComponentProps, ReactElement } from 'react';
import { expect, type screen, userEvent, waitFor, within } from 'storybook/test';

import { placeOfWords, textsIn } from '#.storybook/place-of-words.ts';
import { EmptyWindow } from '#.storybook/surroundings.tsx';
import { Button } from '#src/shared/ui/button.tsx';
import { Header } from '#src/shared/ui/header.tsx';
import { Notice } from '#src/shared/ui/notice.tsx';

/**
 * What finds the details of a notice in a story.
 */
type DetailsCanvas = Pick<typeof screen, 'findByRole' | 'queryByRole'>;

/**
 * Where a story shows a whole screen with its notice.
 */
interface NoticeContext {
  readonly canvasElement: HTMLElement;
}

/**
 * How what there is to know beside a notice is found: by its name.
 */
export const DETAILS = {
  name: 'Details',
};

/**
 * Opens what there is to know beside the notice of a screen, with the pointer. The notice is the one button of a screen
 * that opens something.
 */
export const openNotice = async ({ canvasElement }: NoticeContext): Promise<void> => {
  const canvas = within(canvasElement);

  await userEvent.hover(
    canvas.getByRole('button', {
      expanded: false,
    }),
  );
  await canvas.findByRole('group', DETAILS);
};

/**
 * The line that stands beside a notice.
 */
const LINK = <Button buttonRef={null} isBusy={false} label="Reports are off" look="quiet" onPress={Function.constVoid} size="small" />;

/**
 * A notice where it stands on every screen, in a window with nothing else in it.
 */
export const NoticeInWindow = (props: ComponentProps<typeof Notice>): ReactElement => {
  return (
    <EmptyWindow>
      <Header link={LINK} notice={<Notice {...props} />} status={null} step={null} />
    </EmptyWindow>
  );
};

/**
 * What there is to know of one thing, with nothing to be done.
 */
export const partOf = (...details: readonly string[]) => {
  return {
    action: null,
    details,
    key: Array.join(details, ' '),
    refusal: [],
  };
};

/**
 * What a screen reader is told of each thing, in their order. The place that says whether the versions were copied is
 * in the details, which are hidden here or say nothing.
 */
export const newsIn = (canvas: Pick<typeof screen, 'getAllByRole'>): readonly (null | string)[] => {
  return pipe(canvas.getAllByRole('status'), Array.takeRight(2), Array.map(Struct.get('textContent')));
};

/**
 * Waits until the details have come and stand: gives them. Details that are on their way out are not shown.
 */
export const shown = async (canvas: DetailsCanvas): Promise<HTMLElement> => {
  const details = await canvas.findByRole('group', DETAILS);

  await Promise.all(
    Array.map(details.getAnimations(), ({ finished }) => {
      return finished;
    }),
  );
  await expect(details).toBeVisible();

  return details;
};

/**
 * How high the strip below the name is that holds the line of a timeline, in pixels. The timeline itself reaches up
 * over the whole name, so that a hand can take it anywhere there.
 */
const TIMELINE_STRIP = 20;

/**
 * The details of a notice lie over the name and over nothing else: whatever is read or pressed below it stays free
 * while they are open.
 */
export const coversNameAlone = async ({ canvasElement }: NoticeContext): Promise<void> => {
  const canvas = within(canvasElement);
  const header = canvas.getByRole('banner');
  const details = await shown(canvas);
  const { bottom } = details.getBoundingClientRect();

  const coveredTexts = Array.filter(textsIn(canvasElement), (text) => {
    return !header.contains(text) && placeOfWords(text).top < bottom;
  });

  const coveredTimelines = Array.filter(canvas.queryAllByRole('slider'), (timeline) => {
    return timeline.getBoundingClientRect().bottom - TIMELINE_STRIP < bottom;
  });

  await expect(coveredTexts).toStrictEqual([]);
  await expect(coveredTimelines).toStrictEqual([]);
};

/**
 * Waits until the details are gone.
 */
export const hidden = async (canvas: DetailsCanvas): Promise<void> => {
  await waitFor(async () => {
    await expect(canvas.queryByRole('group', DETAILS)).toBeNull();
  });
};
