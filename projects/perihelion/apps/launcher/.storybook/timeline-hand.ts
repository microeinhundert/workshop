import { fireEvent } from 'storybook/test';

/**
 * Moves a timeline to a moment in one step, as a screen reader does, which presses no key.
 */
export const stepTo = (timeline: HTMLElement, moment: number) => {
  return fireEvent.change(timeline, {
    target: {
      value: `${moment}`,
    },
  });
};

/**
 * Gives what tells the page of a pointer at a part of the timeline: it goes to what lies there, as in the browser.
 */
export const pointerOn = (timeline: HTMLElement, pointerId = 1) => {
  return (part: number, act: 'pointerCancel' | 'pointerDown' | 'pointerMove' | 'pointerUp') => {
    const { height, left, top, width } = timeline.getBoundingClientRect();
    const clientX = left + width * part;
    const clientY = top + height / 2;

    return fireEvent[act](document.elementFromPoint(clientX, clientY) ?? timeline, {
      button: 0,
      clientX,
      clientY,
      pointerId,
      pointerType: 'mouse',
    });
  };
};
