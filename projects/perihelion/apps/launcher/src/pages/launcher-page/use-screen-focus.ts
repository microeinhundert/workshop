import { MutableRef, Option, Predicate } from 'effect';
import { type Ref, type RefObject, useCallback, useEffect, useRef } from 'react';

import type { LauncherView } from '#src/pages/launcher-page/launcher-view.ts';
import type { FieldName } from '#src/pages/launcher-page/opening-fields.ts';
import type { ScreenAction, ScreenKey } from '#src/pages/launcher-page/screen-parts.ts';
import { useMutableRef } from '#src/shared/lib/use-mutable-ref.ts';

/**
 * The parts of the window that take the focus: the line that opens the page about reports, and the title.
 */
interface FocusParts {
  readonly linkRef: RefObject<HTMLButtonElement | null>;
  readonly titleRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * What holds each field of the page before a Show.
 */
export type FieldRefs = { readonly [Name in FieldName]: RefObject<HTMLInputElement | null> };

/**
 * Takes the focus to the field that holds the Show up, each time the person has asked for it: once what is wrong
 * stands beside the field, so that a screen reader reads both.
 */
export const useFieldFocus = (faulty: Option.Option<FieldName>): FieldRefs => {
  const artist = useRef<HTMLInputElement>(null);
  const sayAs = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (Option.contains(faulty, 'artist')) {
      artist.current?.focus();
    }

    if (Option.contains(faulty, 'sayAs')) {
      sayAs.current?.focus();
    }
  }, [faulty]);

  return {
    artist,
    sayAs,
  };
};

/**
 * Whether somebody works something with the keyboard, which a screen that comes
 * by itself leaves alone. What had the focus and is gone has left it to the body.
 */
const isFocusHeld = (): boolean => {
  const { activeElement, body } = document;

  return Predicate.isNotNull(activeElement) && activeElement !== body;
};

/**
 * Hands the focus of a button that goes to the main one beside it, as from "Skip" once the
 * Opening is over: gives what holds a button of a place, by its rank. Where the whole
 * screen goes, the main button goes with it, and the title of the next one takes the focus.
 */
export const useButtonFocus = (): ((rank: ScreenAction['rank']) => Ref<HTMLButtonElement>) => {
  const mainRef = useRef<HTMLButtonElement>(null);

  // One and the same for every render: React lets go of a button and takes it again where this is another one.
  const otherRef = useCallback((button: HTMLButtonElement | null) => {
    return () => {
      // React asks before it takes the button out of the page, while it still has the focus.
      if (button === document.activeElement) {
        mainRef.current?.focus();
      }
    };
  }, []);

  return (rank) => {
    if (rank !== 'main') {
      return otherRef;
    }

    return mainRef;
  };
};

/**
 * Whether the screen is a page about reports.
 */
const isAboutReports = (key: ScreenKey): boolean => {
  return key === 'question' || key === 'reports';
};

/**
 * Takes the focus to the title of a screen as it comes, so that the keyboard and a
 * screen reader follow the change: what led to it is gone by then. Back from a page
 * about reports it goes to the line that opens it. What still has the focus keeps it.
 *
 * It is done by hand: the library's `FocusScope` takes the focus to the first part that can
 * be worked and back to where it was, neither of which is the title of a screen that took
 * the place of another, and its landmarks are for a person who goes from one to the next.
 */
export const useScreenFocus = ({ screen, stageKey }: LauncherView): FocusParts => {
  const linkRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { key } = screen;

  const before = useMutableRef({
    key,
    stageKey,
  });

  useEffect(() => {
    const last = MutableRef.get(before);
    const isBack = isAboutReports(last.key) && last.stageKey === key;

    if (!isFocusHeld()) {
      (isBack ? linkRef : titleRef).current?.focus();
    }
  }, [before, key]);

  useEffect(() => {
    MutableRef.set(before, {
      key,
      stageKey,
    });
  }, [before, key, stageKey]);

  return {
    linkRef,
    titleRef,
  };
};
