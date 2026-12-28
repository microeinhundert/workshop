import { Array, Option, pipe } from 'effect';

import { emulatedCondition, type MediaFeatures } from '#src/shared/model/media-features.ts';

/**
 * The condition of a media rule.
 */
interface MediaCondition {
  mediaText: string;
}

/**
 * A rule of a stylesheet.
 */
interface StyleRule {
  /**
   * The rules it holds, where it is one that holds others.
   */
  readonly cssRules?: Iterable<StyleRule>;
  readonly cssText: string;
  /**
   * Its condition, where it has one.
   */
  readonly media?: MediaCondition;
}

/**
 * What a stylesheet holds. Reading the rules of one of another origin throws.
 */
interface StyleSheetRules {
  readonly cssRules: Iterable<StyleRule>;
}

/**
 * What a page has of its stylesheets.
 */
interface StyledPage {
  readonly styleSheets: Iterable<StyleSheetRules>;
}

/**
 * The condition each media rule was written with, kept while the rule reads another one.
 */
const WRITTEN_CONDITIONS = new WeakMap<MediaCondition, string>();

/**
 * Every condition among the rules, at any depth: Tailwind nests a media rule inside the rule of a class.
 */
const conditionsOf = (rules: Iterable<StyleRule>): readonly MediaCondition[] => {
  return Array.flatMap(Array.fromIterable(rules), ({ cssRules = [], media }) => {
    return [...Array.fromNullishOr(media), ...conditionsOf(cssRules)];
  });
};

/**
 * The rules of a stylesheet, where the page may read them.
 */
const readableRules = Option.liftThrowable(({ cssRules }: StyleSheetRules) => {
  return cssRules;
});

/**
 * Makes the stylesheets of a page read as they do where the features hold. No page can change the media features its
 * browser reports, so this rewrites the conditions that ask for them, and goes back to the written ones for a feature
 * that is the system's again. A script that asks `matchMedia` still hears of the reader's machine.
 */
export const emulateInStylesheets = ({ styleSheets }: StyledPage, features: MediaFeatures): void => {
  const conditions = pipe(styleSheets, Array.fromIterable, Array.map(readableRules), Array.getSomes, Array.flatMap(conditionsOf));

  Array.forEach(conditions, (condition) => {
    const written = WRITTEN_CONDITIONS.get(condition) ?? condition.mediaText;

    WRITTEN_CONDITIONS.set(condition, written);
    condition.mediaText = emulatedCondition(written, features);
  });
};
