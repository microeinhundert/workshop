import { Array, Option } from 'effect';
import type { RenderResult } from 'remix/component/test';

/**
 * The text of every element the selector matches, in document order.
 */
export const textsOf = (view: RenderResult, selector: string) => {
  return Array.map(Array.fromIterable(view.$$(selector)), (element) => {
    return element.textContent;
  });
};

/**
 * The attribute of every element the selector matches, in document order; `null` where an element has none.
 */
export const attributesOf = (view: RenderResult, selector: string, name: string) => {
  return Array.map(Array.fromIterable(view.$$(selector)), (element) => {
    return element.getAttribute(name);
  });
};

/**
 * The attribute of the first element the selector matches, absent when no element matches or it has none.
 */
export const attributeOf = (view: RenderResult, selector: string, name: string) => {
  return Option.fromNullishOr(view.$(selector)?.getAttribute(name));
};
