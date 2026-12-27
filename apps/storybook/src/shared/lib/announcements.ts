import { Array, MutableHashMap, MutableRef, Option, pipe, String } from 'effect';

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
 * What has been heard of a page: the last words of each live region, and everything read out, in order.
 */
interface Hearing {
  readonly heard: MutableRef.MutableRef<readonly string[]>;
  readonly lastWords: MutableHashMap.MutableHashMap<Element, string>;
}

/**
 * Follows what a screen reader says by itself.
 */
export interface Listener {
  /**
   * Stops listening, and gives what was said until then, in order.
   */
  readonly stop: () => readonly string[];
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
const hear = ({ heard, lastWords }: Hearing, region: Element) => {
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
    MutableRef.update(heard, Array.append(words));
  }
};

/**
 * Listens to the live regions of the page from now on.
 */
export const listen = (): Listener => {
  const hearing: Hearing = {
    heard: MutableRef.make<readonly string[]>([]),
    lastWords: MutableHashMap.empty(),
  };

  const observer = new MutationObserver(() => {
    Array.forEach(regionsNow(), (region) => {
      hear(hearing, region);
    });
  });

  observer.observe(document, WATCHED);

  return {
    stop: () => {
      observer.disconnect();

      return MutableRef.get(hearing.heard);
    },
  };
};
