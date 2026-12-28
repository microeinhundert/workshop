import { Array, Function, pipe, Predicate, String } from 'effect';

import { type HtmlNode, withElements } from '#src/shared/model/html-tree.ts';

/**
 * A place where a value may break: the break a browser is offered there, and the pattern that finds the place.
 */
interface CodeBreak {
  readonly element: HtmlNode;
  readonly pattern: RegExp;
}

/**
 * Where a reader breaks a value, beside the spaces and hyphens a browser breaks at by itself: after a comma, after the
 * colon of a quoted key, after a slash inside a path, after the bar between two alternatives, and after an underscore
 * of a name of three words or more. A number stays with the comma before it, as in a pattern's `{0,31}`. A browser
 * takes such a break wherever the line is full.
 */
const VALUE_BREAK: CodeBreak = {
  element: {
    children: [],
    tagName: 'wbr',
    type: 'element',
  },
  pattern: /(?<=,)(?!-?\d)(?=[^\s)\]}])|(?<=":)(?!-?\d)(?=\S)|(?<=[\w)*.>\]}-]\/)(?=[\w(*.<@[{])|(?<=[\w'"]\|)(?=[\w'"])|(?<=[A-Za-z\d]_+[A-Za-z\d]+_+)(?=[A-Za-z\d])|(?<=[A-Za-z\d]_+)(?=[A-Za-z\d]+_+[A-Za-z\d])/u,
};

/**
 * Between a key and its number, which read as one: `app.css` offers this break only in a table too narrow for both.
 */
const NUMBER_BREAK: CodeBreak = {
  element: {
    ...VALUE_BREAK.element,
    properties: {
      className: ['number-break'],
    },
  },
  pattern: /(?<=":)(?=-?\d)/u,
};

/**
 * Where a reader breaks a name that is longer than its line: after an underscore, before a capital, before the dot of a
 * member or a file's ending, and after the bracket of a call (`Level.make('Bright')`). Only a name longer than 16
 * characters, its call included, is broken, which is what a column of a narrow table holds: a shorter one goes to the
 * next line whole. `app.css` offers this break only in a narrow table and in a sentence, since a column of a wide one
 * gives a name the room to stand whole.
 */
const NAME_BREAK: CodeBreak = {
  element: {
    ...VALUE_BREAK.element,
    properties: {
      className: ['name-break'],
    },
  },
  pattern: /(?<=(?<![\w.[\]()'])(?=[\w.[\]()']{17})[\w.[\]()']*)(?:(?<=[A-Za-z\d]_+)(?=[A-Za-z\d])|(?<=[a-z\d])(?=[A-Z])|(?<=[\w\]])(?=\.[A-Za-z])|(?<=\w\()(?=['\w]))/u,
};

/**
 * The kinds of break, the one inside a name last, so that it counts the characters of a single name.
 */
const CODE_BREAKS: readonly CodeBreak[] = [VALUE_BREAK, NUMBER_BREAK, NAME_BREAK];

/**
 * A text of code with the breaks of the given kinds: each kind finds its places in the parts that those before it
 * leave.
 */
const brokenText = (text: string, breaks: readonly CodeBreak[]): readonly HtmlNode[] => {
  return Array.matchLeft(breaks, {
    onEmpty: () => {
      return [
        {
          type: 'text',
          value: text,
        },
      ];
    },
    onNonEmpty: ({ element, pattern }, rest) => {
      return pipe(
        String.split(text, pattern),
        Array.map((part) => {
          return brokenText(part, rest);
        }),
        Array.intersperse(Array.of(element)),
        Array.flatten,
      );
    },
  });
};

/**
 * An element of code with the breaks of every text in it.
 */
const brokenCode = (code: HtmlNode): HtmlNode => {
  if (Predicate.isUndefined(code.children)) {
    return code;
  }

  return {
    ...code,
    children: Array.flatMap(code.children, (child) => {
      if (child.type === 'text' && Predicate.isNotUndefined(child.value)) {
        return brokenText(child.value, CODE_BREAKS);
      }

      return [brokenCode(child)];
    }),
  };
};

/**
 * A node with the breaks in the code of every table in it.
 */
const brokenTables = (node: HtmlNode): HtmlNode => {
  return withElements(node, 'table', (table) => {
    return withElements(table, 'code', brokenCode);
  });
};

/**
 * A rehype plugin that offers the browser a break (`<wbr>`) in the code of a table wherever a reader would break it, so
 * that a value wider than its column never breaks inside a word. A break leaves no character in what a reader copies.
 */
export const rehypeTableBreaks = Function.constant(brokenTables);
