import { Array, MutableHashMap, MutableRef, Option, pipe, String } from 'effect';

import type { Spoken } from '#src/shared/model/spoken-twice.ts';

/**
 * What a screen reader reads out by itself when its words change.
 */
const LIVE_REGIONS = '[role="alert"], [role="status"], [role="log"], [aria-live="polite"], [aria-live="assertive"]';

/**
 * What nobody is told of: the parts of a page a screen reader leaves out.
 */
const LEFT_OUT = '[aria-hidden="true"], [inert]';

/**
 * What the page is watched for: each change that can make a screen reader say something.
 */
const WATCHED: MutationObserverInit = {
  attributeFilter: ['aria-hidden', 'aria-live', 'inert', 'role'],
  attributes: true,
  characterData: true,
  childList: true,
  subtree: true,
};

/**
 * What a person does to a page that it may answer in words: a press of a key or of the pointer. A click is among them
 * for a test that sends one without the pointer.
 */
const DEEDS = ['keydown', 'pointerdown', 'click'];

/**
 * What has been heard of a page: how often the person has pressed something, the last words of each live region, and
 * everything read out, in order.
 */
interface Hearing {
  readonly done: MutableRef.MutableRef<number>;
  readonly heard: MutableRef.MutableRef<readonly Spoken[]>;
  readonly lastWords: MutableHashMap.MutableHashMap<Element, string>;
}

/**
 * Follows what a screen reader says by itself.
 */
export interface Listener {
  /**
   * Stops listening, and gives what was said until then, in order, each with how often the person had pressed
   * something by then.
   */
  readonly stop: () => readonly Spoken[];
}

/**
 * The words of a live region, in one line.
 */
const wordsOf = (region: Element): string => {
  return pipe(region.textContent, String.replaceAll(/\s+/gu, ' '), String.trim);
};

/**
 * Whether a live region is read out as it comes with its words in it. Only an alert is: of any other region a screen
 * reader first has to know before it hears a change.
 */
const isReadOnArrival = (region: Element): boolean => {
  return region.matches('[role="alert"], [aria-live="assertive"]');
};

/**
 * The live regions of the page a screen reader knows of.
 */
const regionsNow = (): readonly Element[] => {
  return Array.filter(Array.fromIterable(document.querySelectorAll(LIVE_REGIONS)), (region) => {
    return !region.matches(`:is(${LEFT_OUT}) *, ${LEFT_OUT}`);
  });
};

/**
 * Notes what a live region says now, and whether it is read out: a region that says something else is, and so is an
 * alert that comes.
 */
const hear = ({ done, heard, lastWords }: Hearing, region: Element) => {
  const words = wordsOf(region);

  const isNews = Option.match(MutableHashMap.get(lastWords, region), {
    onNone: () => {
      return isReadOnArrival(region);
    },
    onSome: (last) => {
      return last !== words;
    },
  });

  MutableHashMap.set(lastWords, region, words);

  if (isNews && String.isNonEmpty(words)) {
    MutableRef.update(
      heard,
      Array.append({
        after: MutableRef.get(done),
        words,
      }),
    );
  }
};

/**
 * Listens to the live regions of the page from now on.
 */
export const listen = (): Listener => {
  const hearing: Hearing = {
    done: MutableRef.make(0),
    heard: MutableRef.make<readonly Spoken[]>([]),
    lastWords: MutableHashMap.empty(),
  };

  const observer = new MutationObserver(() => {
    Array.forEach(regionsNow(), (region) => {
      hear(hearing, region);
    });
  });

  const deeds = new AbortController();

  /**
   * Counts one more press.
   */
  const count = () => {
    MutableRef.increment(hearing.done);
  };

  observer.observe(document, WATCHED);

  // In the capture phase, so that a part that stops the event is counted too.
  Array.forEach(DEEDS, (deed) => {
    document.addEventListener(deed, count, {
      capture: true,
      signal: deeds.signal,
    });
  });

  return {
    stop: () => {
      observer.disconnect();
      deeds.abort();

      return MutableRef.get(hearing.heard);
    },
  };
};
