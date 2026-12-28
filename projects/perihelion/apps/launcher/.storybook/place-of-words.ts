import { Array, Option, Predicate, Record, String, Struct, Tuple } from 'effect';

/**
 * Where something is and how large it is, in whole pixels, which a story can compare. The browser's own boxes are no
 * plain records, so a test takes any two of them for equal, and a layout that stays may differ by a hundredth.
 */
export const placeOf = (element: Element) => {
  const { height, left, top, width } = element.getBoundingClientRect();

  return Record.map(
    {
      height,
      left,
      top,
      width,
    },
    Math.round,
  );
};

/**
 * Where something stands across the window and how wide it is, which stays while what stands over it grows.
 */
export const placeAcross = (element: Element) => {
  return Struct.pick(placeOf(element), ['left', 'width']);
};

/**
 * Where the words of something are, which may be less than the room it takes, or more. Of an element with
 * others in it, their boxes count too.
 */
export const placeOfWords = (node: Node): DOMRect => {
  const words = document.createRange();

  words.selectNodeContents(node);

  return words.getBoundingClientRect();
};

/**
 * The Launcher's name, which is drawn from margin to margin and is no text to read.
 */
const NAME = 'Perihelion';

/**
 * Whether the words of something are drawn as narrow as its styles ask for. Only the Mac's own face has a narrow
 * width: another system draws the same words in its wide face, about a sixth longer, and room that is cut for the
 * narrow lines no longer holds them.
 */
export const isDrawnNarrow = (element: Element): boolean => {
  const words = document.createElement('span');

  words.append(NAME);
  element.append(words);

  const asked = words.getBoundingClientRect().width;

  words.style.setProperty('font-stretch', 'normal');

  const wide = words.getBoundingClientRect().width;

  words.remove();

  return asked < wide;
};

/**
 * Whether a piece of text is read: neither empty, nor the name, nor passed over by a screen reader.
 */
const isRead = (node: Node): boolean => {
  const words = String.trim(node.textContent ?? '');

  if (Array.contains(['', NAME], words)) {
    return false;
  }

  return Predicate.isNullish(node.parentElement?.closest('[aria-hidden="true"]'));
};

/**
 * Lets a walk through the page stop at what is read.
 */
const stopWhereRead = (node: Node): number => {
  if (isRead(node)) {
    return NodeFilter.FILTER_ACCEPT;
  }

  return NodeFilter.FILTER_REJECT;
};

/**
 * Every piece of text that a person reads, wherever it stands.
 */
export const textsIn = (canvasElement: HTMLElement): readonly Node[] => {
  const walker = document.createTreeWalker(canvasElement, NodeFilter.SHOW_TEXT, stopWhereRead);

  return Array.unfold(walker, (state) => {
    const next = state.nextNode();

    if (Predicate.isNull(next)) {
      return Option.none();
    }

    return Option.some(Tuple.make(next, state));
  });
};
