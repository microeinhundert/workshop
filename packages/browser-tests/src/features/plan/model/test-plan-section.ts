import { Array, Option, pipe, String } from 'effect';

/**
 * The heading that opens the test plan of a pull request body.
 */
const TEST_PLAN_HEADING = /^##\s+test plan\s*$/iu;

/**
 * Any heading of the same or a higher level, which ends the section.
 */
const SECTION_END = /^#{1,2}\s/u;

/**
 * A list item of the section: a bullet or a number, an optional task checkbox, then the item's text.
 */
const LIST_ITEM = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.+)$/u;

/**
 * The text of a list item line, or none for any other line.
 */
const itemText = (line: string) => {
  return pipe(
    line,
    String.match(LIST_ITEM),
    Option.flatMap((match) => {
      return Array.get(match, 1);
    }),
    Option.map(String.trim),
  );
};

/**
 * The lines of the `## Test plan` section: everything after its heading up to the next heading of the same or a
 * higher level. Empty when the body has no such section.
 */
const sectionLines = (body: string) => {
  const lines = String.split(body, /\r?\n/u);

  const afterHeading = Array.dropWhile(lines, (line) => {
    return !TEST_PLAN_HEADING.test(line);
  });

  return Array.takeWhile(Array.drop(afterHeading, 1), (line) => {
    return !SECTION_END.test(line);
  });
};

/**
 * The items of a pull request body's `## Test plan` section, in order: each list item is one case its author wants
 * tested. A plan always includes them.
 */
export const testPlanItems = (body: string): readonly string[] => {
  return Array.getSomes(Array.map(sectionLines(body), itemText));
};
