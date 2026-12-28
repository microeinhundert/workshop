import { Array, Function, Option } from 'effect';
import type { RefObject } from 'react';
import { mergeProps } from 'react-aria/mergeProps';
import { useFocusRing } from 'react-aria/useFocusRing';
import { useSlider, useSliderThumb } from 'react-aria/useSlider';
import { type SliderState, useSliderState } from 'react-stately/useSliderState';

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
const useTimelineState = ({ end, now, text }: TimelineProps, move: (moment: number) => void, letGo: () => void): SliderState => {
  const counted = useSliderState({
    maxValue: end,
    numberFormatter: NUMBERS,
    onChange: (moments) => {
      Option.match(Array.head(moments), {
        onNone: Function.constVoid,
        onSome: move,
      });
    },
    onChangeEnd: letGo,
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
 * Makes a timeline of the library's hooks: gives the props of the whole line, of its knob, and of the input in it.
 *
 * They stand in for the library's `Slider`, which writes the places of its parts into the page as styles that the
 * policy of the page refuses, and reads out a number in place of the moment. The hooks give those styles too, which the
 * timeline leaves out for its stylesheet.
 */
export const useTimeline = (props: TimelineProps, { inputRef, railRef }: TimelineElements) => {
  const hand = useTimelineHand(props, inputRef);
  const state = useTimelineState(props, hand.move, hand.end);

  const { trackProps } = useSlider(
    {
      'aria-label': props.label,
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

  const { focusProps, isFocusVisible } = useFocusRing();

  return {
    // A screen reader moves the timeline a step at a time, without a key or a pointer that is let go.
    inputProps: mergeProps(inputProps, focusProps, {
      onChange: hand.letGo,
    }),
    isFocusVisible,
    knobProps: thumbProps,
    lineProps: mergeProps(trackProps, hand.lineProps),
  };
};
