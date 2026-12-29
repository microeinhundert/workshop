import { Array, Option, pipe, String } from 'effect';

/**
 * A stylesheet, by its path.
 */
interface Stylesheet {
  readonly file: string;
  readonly text: string;
}

/**
 * The declarations of one rule, without those of the rules in it.
 */
const RULE = /[^{}]+/gu;

/**
 * The step of type a rule is set in.
 */
const FONT = /\bfont: var\((?<font>--[\w-]+)\)/u;

/**
 * What a step has beside its font, since `font` alone sets the width
 * and the cut back, and keeps the spacing of whatever stands around.
 */
const COMPANION = /\b(?:font-stretch|font-variation-settings|letter-spacing|word-spacing): var\([^)]+\)/gu;

/**
 * Every rule that is set in a step of type, with what it takes of the step beside the font.
 */
const setRules = ({ file, text }: Stylesheet) => {
  const rules = Array.fromIterable(String.matchAll(text, RULE));

  return Array.flatMap(rules, ([rule]) => {
    const companions = Array.fromIterable(String.matchAll(rule, COMPANION));

    return pipe(
      rule,
      String.match(FONT),
      Option.flatMapNullishOr(({ groups }) => {
        return groups?.font;
      }),
      Option.map((font) => {
        return {
          companions: Array.map(companions, ([companion]) => {
            return companion;
          }),
          file,
          font,
        };
      }),
      Option.toArray,
    );
  });
};

/**
 * What the rules of these stylesheets leave out of the step of type they are set in: whatever another rule in the same
 * font has beside it. A step that a single rule uses has nothing to be held against.
 */
export const brokenTypeSteps = (stylesheets: readonly Stylesheet[]): readonly string[] => {
  const rules = Array.flatMap(stylesheets, setRules);

  return Array.flatMap(rules, ({ companions, file, font }) => {
    const whole = pipe(
      rules,
      Array.filter((other) => {
        return other.font === font;
      }),
      Array.flatMap((other) => {
        return other.companions;
      }),
      Array.dedupe,
    );

    return Array.map(Array.difference(whole, companions), (missing) => {
      return `${file} sets ${font} without ${missing}`;
    });
  });
};
