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
 * The keys whose press on a button brings a click with it.
 */
const CLICKING_KEYS = ['Enter', ' '];

/**
 * What has been heard of a page: how often the person has pressed something, whether the last press still brings its
 * click, the last words of each live region, and everything read out, in order.
 */
interface Hearing {
  readonly bringsClick: MutableRef.MutableRef<boolean>;
  readonly done: MutableRef.MutableRef<number>;
  readonly heard: MutableRef.MutableRef<readonly Spoken[]>;
  readonly lastWords: MutableHashMap.MutableHashMap<Element, string>;
}

/**
 * Follows what a screen reader says by itself.
 */
export interface Listener {
  /**
   * Stops listening, and gives what was said until then, in order,
   * each with how often the person had pressed something by then.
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
 * Whether a live region is read out as it comes with its words in it. Only an alert
 * is: of any other region a screen reader first has to know before it hears a change.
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
 * Notes what a live region says now, and whether it is read out: a
 * region that says something else is, and so is an alert that comes.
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
 * Counts a press, and notes whether a click comes with it.
 */
const press = ({ bringsClick, done }: Hearing, brings: boolean) => {
  MutableRef.increment(done);
  MutableRef.set(bringsClick, brings);
};

/**
 * Counts a click that no press brought.
 */
const click = ({ bringsClick, done }: Hearing) => {
  if (!MutableRef.get(bringsClick)) {
    MutableRef.increment(done);
  }

  MutableRef.set(bringsClick, false);
};

/**
 * Counts what the person does to the page that it may answer in words, until the signal ends it:
 * a press of a key or of the pointer. A click that such a press brings is that press, so that
 * words said at both count as said twice; a click a test sends by itself is a press of its own.
 *
 * Two gaps on purpose: a press whose click never comes (Enter on what is no button,
 * a press a part prevents) takes the next click a test sends for its own, and a
 * click on a label counts twice, since the browser sends one more to its control.
 */
const countPresses = (hearing: Hearing, signal: AbortSignal) => {
  // In the capture phase, so that a part that stops the event is counted too.
  const heard: AddEventListenerOptions = {
    capture: true,
    signal,
  };

  document.addEventListener(
    'keydown',
    ({ key }) => {
      press(hearing, Array.contains(CLICKING_KEYS, key));
    },
    heard,
  );
  document.addEventListener(
    'pointerdown',
    () => {
      press(hearing, true);
    },
    heard,
  );
  document.addEventListener(
    'click',
    () => {
      click(hearing);
    },
    heard,
  );
};

/**
 * Listens to the live regions of the page, and to what the person does to it, from now on.
 */
export const listen = (): Listener => {
  const hearing: Hearing = {
    bringsClick: MutableRef.make(false),
    done: MutableRef.make(0),
    heard: MutableRef.make<readonly Spoken[]>([]),
    lastWords: MutableHashMap.empty(),
  };

  // What the story before has said is still there, and is no news.
  Array.forEach(regionsNow(), (region) => {
    MutableHashMap.set(hearing.lastWords, region, wordsOf(region));
  });

  const observer = new MutationObserver(() => {
    Array.forEach(regionsNow(), (region) => {
      hear(hearing, region);
    });
  });

  const deeds = new AbortController();

  observer.observe(document, WATCHED);
  countPresses(hearing, deeds.signal);

  return {
    stop: () => {
      observer.disconnect();
      deeds.abort();

      return MutableRef.get(hearing.heard);
    },
  };
};
