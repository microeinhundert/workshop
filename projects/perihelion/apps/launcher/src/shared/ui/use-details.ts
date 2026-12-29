import { Function, Match, Struct } from 'effect';
import { type Dispatch, type DOMAttributes, type RefObject, type SetStateAction, useRef, useState } from 'react';
import { useFocusWithin } from 'react-aria/useFocusWithin';
import { useInteractOutside } from 'react-aria/useInteractOutside';

import { useEscape } from '#src/shared/lib/use-escape.ts';

/**
 * How details stand: hidden, still hidden while the pointer has come over them and not moved yet, or shown.
 */
type DetailsState = 'hidden' | 'met' | 'shown';

/**
 * What the element around a button and the details beside it follows.
 */
type AroundProps = DOMAttributes<HTMLDivElement>;

/**
 * Whether details beside something are shown, and what shows and hides them.
 */
interface Details {
  readonly aroundProps: AroundProps;
  /**
   * Holds the element around the button and the details.
   */
  readonly aroundRef: RefObject<HTMLDivElement | null>;
  /**
   * Holds the button they stand beside, which takes the keyboard back from them.
   */
  readonly buttonRef: RefObject<HTMLButtonElement | null>;
  readonly isShown: boolean;
  readonly show: () => void;
}

/**
 * How details stand once the pointer is over them.
 */
const met = Match.type<DetailsState>().pipe(Match.withReturnType<DetailsState>(), Match.when('shown', Function.constant('shown')), Match.whenOr('hidden', 'met', Function.constant('met')), Match.exhaustive);

/**
 * How details stand once the pointer moves over them.
 */
const shownFrom = Match.type<DetailsState>().pipe(Match.withReturnType<DetailsState>(), Match.when('hidden', Function.constant('hidden')), Match.whenOr('met', 'shown', Function.constant('shown')), Match.exhaustive);

/**
 * Follows the pointer. Only its own movement shows the details, once each time it has come: what glides under a pointer
 * that rests was not asked for, and what Escape has hidden stays hidden. The library's `useHover` tells that the
 * pointer is there, however it came to be.
 */
const pointerProps = (setState: Dispatch<SetStateAction<DetailsState>>): AroundProps => {
  return {
    onPointerEnter: () => {
      setState(met);
    },
    // A finger that is lifted has tapped and not left, and what the keyboard is on keeps the details.
    onPointerLeave: ({ currentTarget, pointerType }) => {
      if (pointerType === 'mouse' && !currentTarget.matches(':focus-within')) {
        setState('hidden');
      }
    },
    onPointerMove: () => {
      setState(shownFrom);
    },
  };
};

/**
 * Follows the pointer, and hides the details once the keyboard is on something else than the button and them.
 */
const useAroundProps = (setState: Dispatch<SetStateAction<DetailsState>>): AroundProps => {
  const { focusWithinProps } = useFocusWithin({
    onBlurWithin: () => {
      setState('hidden');
    },
  });

  return Struct.assign(focusWithinProps, pointerProps(setState));
};

/**
 * Keeps how details stand, which show themselves once they have an answer.
 */
const useDetailsState = (isAnswer: boolean) => {
  const [state, setState] = useState<DetailsState>('hidden');
  const [wasAnswer, setWasAnswer] = useState(isAnswer);

  // What is shown follows as the answer comes. React renders again at once.
  if (isAnswer !== wasAnswer) {
    setWasAnswer(isAnswer);
    setState(isAnswer ? 'shown' : state);
  }

  return {
    isShown: state === 'shown',
    setState,
  };
};

/**
 * Details that are shown while they are asked for, and as they come to hold the answer to something the person did,
 * wherever that person is by then. Escape hides them, wherever the keyboard is, and nothing else then. So does a press
 * on something else.
 *
 * No part of the library shows such details: its popover takes the focus into itself and writes its place into the page
 * as a style, which the policy of the page refuses, and its tooltip holds nothing that can be pressed.
 */
export const useDetails = (isAnswer: boolean): Details => {
  const aroundRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const { isShown, setState } = useDetailsState(isAnswer);
  const aroundProps = useAroundProps(setState);

  useInteractOutside({
    isDisabled: !isShown,
    onInteractOutside: () => {
      setState('hidden');
    },
    ref: aroundRef,
  });
  useEscape(isShown, () => {
    // The focus on the button shows them, so they are hidden after it.
    if (aroundRef.current?.matches(':focus-within') === true) {
      buttonRef.current?.focus();
    }

    setState('hidden');
  });

  return {
    aroundProps,
    aroundRef,
    buttonRef,
    isShown,
    show: () => {
      setState('shown');
    },
  };
};
