import { Array, Function, Option } from 'effect';
import type { ChangeEvent, DOMAttributes, KeyboardEvent, RefObject } from 'react';
import { mergeProps } from 'react-aria/mergeProps';
import { useFocusRing } from 'react-aria/useFocusRing';
import { useSlider, useSliderThumb } from 'react-aria/useSlider';
import { type SliderState, useSliderState } from 'react-stately/useSliderState';

import { usePointerEnd } from '#src/shared/lib/use-pointer-end.ts';
import { type TimelineListener, useTimelineHand } from '#src/shared/ui/use-timeline-hand.ts';

/**
 * What a timeline moves, the moment it shows and the last one there is, how that is read out, and what follows the
 * person's hand on it.
 */
export interface TimelineProps extends TimelineListener {
  readonly end: number;
  readonly label: string;
  readonly now: number;
  readonly text: string;
}

/**
 * The elements of a timeline that the library measures and moves the focus to.
 */
interface TimelineElements {
  readonly inputRef: RefObject<HTMLInputElement | null>;
  /**
   * What the middle of the knob moves along.
   */
  readonly railRef: RefObject<HTMLDivElement | null>;
}

/**
 * The library writes a number with this where a slider has no words of its own.
 */
const NUMBERS = new Intl.NumberFormat('en');

/**
 * How finely a pointer moves the timeline, in seconds.
 */
const FINEST = 0.001;

/**
 * The library's state of a timeline, which says its moment in the timeline's words.
 */
const useTimelineState = ({ end, now, text }: TimelineProps, move: (moment: number) => void): SliderState => {
  const counted = useSliderState({
    maxValue: end,
    numberFormatter: NUMBERS,
    onChange: (moments) => {
      Option.match(Array.head(moments), {
        onNone: Function.constVoid,
        onSome: move,
      });
    },
    step: FINEST,
    value: [now],
  });

  return {
    ...counted,
    getThumbValueLabel: Function.constant(text),
    // An arrow key goes a hundredth of the way.
    step: end / 100,
  };
};

/**
 * What the knob does with a key: what the library does, but for a key with Shift, at which it moves ten steps at once.
 * That one is the input's, which moves one step, as it does without.
 */
const withoutShift = (onKeyDown: DOMAttributes<HTMLDivElement>['onKeyDown']) => {
  return (event: KeyboardEvent<HTMLDivElement>) => {
    if (!event.shiftKey) {
      onKeyDown?.(event);
    }
  };
};

/**
 * The library's parts of a timeline: the props of the whole line, of its knob, and of the input in it.
 */
const useTimelineParts = (label: string, state: SliderState, { inputRef, railRef }: TimelineElements) => {
  const { trackProps } = useSlider(
    {
      'aria-label': label,
    },
    state,
    railRef,
  );

  const { inputProps, thumbProps } = useSliderThumb(
    {
      inputRef,
      trackRef: railRef,
    },
    state,
  );

  return {
    inputProps,
    knobProps: {
      ...thumbProps,
      onKeyDown: withoutShift(thumbProps.onKeyDown),
    },
    trackProps: {
      ...trackProps,
      // Every key is the knob's. Here the library would only keep an arrow from the input.
      onKeyDown: undefined,
    },
  };
};

/**
 * Makes a timeline of the library's hooks: gives the props of the whole line, of its knob, and of the input in it.
 *
 * They stand in for the library's `Slider`, which writes the places of its parts into the page as styles that the
 * policy of the page refuses, and reads out a number in place of the moment. The hooks give those styles too, which the
 * timeline leaves out for its stylesheet.
 */
export const useTimeline = (props: TimelineProps, elements: TimelineElements) => {
  const hand = useTimelineHand(props, elements.inputRef);
  const state = useTimelineState(props, hand.move);
  const { inputProps, knobProps, trackProps } = useTimelineParts(props.label, state, elements);
  const { focusProps, isFocusVisible } = useFocusRing();

  usePointerEnd(hand.liftPointer, (id) => {
    // The library hears of a pointer that is taken away only once it has moved, and would take no further press.
    if (hand.cancelPointer(id)) {
      state.setThumbDragging(0, false);
    }
  });

  return {
    inputProps: {
      ...mergeProps(inputProps, focusProps),
      // What moves the input itself, as a screen reader does and a key with Shift. The library compares it with the
      // last moment of its own, and says nothing of the same one again after the Stage refused it.
      onChange: ({ currentTarget }: ChangeEvent<HTMLInputElement>) => {
        hand.move(currentTarget.valueAsNumber);
      },
    },
    isFocusVisible,
    knobProps,
    lineProps: mergeProps(trackProps, hand.lineProps),
  };
};
