import { Record } from 'effect';

/**
 * The rules axe leaves out by itself and the shell takes in. The first is off by default, the others are among those
 * axe still calls experimental; each says something of WCAG 2.2 A or AA that no other rule does.
 */
const ADDED_RULES: readonly string[] = [
  // 2.5.8, Target size: 24 by 24 pixels, or room around it.
  'target-size',
  // 2.5.3, Label in name: who speaks the words on a button reaches it.
  'label-content-name-mismatch',
  // 1.3.4, Orientation: no stylesheet turns the page against the screen.
  'css-orientation-lock',
  // What the focus reaches has a role that says what it does.
  'focus-order-semantics',
  // 1.3.1, Info and relationships: a heading is one, and not a paragraph that looks like it.
  'p-as-heading',
  // 1.3.1 as well: the caption and the headers of a table are what they look like.
  'table-fake-caption',
  'td-has-header',
];

/**
 * The options that turn rules of axe on or off, and leave the others as they are.
 */
const switched = (rules: readonly string[], isOn: boolean) => {
  return {
    rules: Record.fromIterableWith(rules, (id) => {
      return [
        id,
        {
          enabled: isOn,
        },
      ];
    }),
  };
};

/**
 * What axe is run with for every story: WCAG 2.0 to 2.2 A and AA and axe's best practices, which it runs by default,
 * and {@link ADDED_RULES}. Left out are:
 *
 * - `region`, which Storybook leaves out: a part in its story stands in no landmark, since its page brings it.
 * - `hidden-content`, which only ever says that something is hidden.
 * - the rules of WCAG AAA (`color-contrast-enhanced`, `identical-links-same-purpose`, `meta-refresh-no-exceptions`),
 *   which nobody has asked for.
 * - the rules axe has given up (`deprecated`).
 */
export const AXE_OPTIONS = switched(ADDED_RULES, true);

/**
 * The options that leave out what cannot be asked under a setting.
 */
export const withoutRules = (rules: readonly string[]) => {
  return switched(rules, false);
};
