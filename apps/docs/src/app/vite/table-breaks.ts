import { Array, Function, pipe, Predicate, RegExp, String } from 'effect';

import { type HtmlNode, isElement, withElements } from '#src/shared/model/html-tree.ts';

/**
 * A place where a value may break: the break a browser is offered there, and the pattern that finds the place.
 */
interface TableBreak {
  readonly element: HtmlNode;
  readonly pattern: RegExp;
}

/**
 * Where a reader breaks a value, beside the spaces and hyphens a browser breaks at by itself: after a comma, after the
 * colon of a quoted key, after a slash inside a path, after the bar between two alternatives, between two properties of
 * a pattern's characters (`\P{L}\p{Script=Latin}`), and after an underscore of a name of three words or more. A number
 * stays with the comma before it, as in a pattern's `{0,31}`. A browser takes such a break wherever the line is full.
 */
const VALUE_BREAK: TableBreak = {
  element: {
    children: [],
    tagName: 'wbr',
    type: 'element',
  },
  pattern: /(?<=,)(?!-?\d)(?=[^\s)\]}])|(?<=":)(?!-?\d)(?=\S)|(?<=[\w)*.>\]}-]\/)(?=[\w(*.<@[{])|(?<=[\w'"]\|)(?=[\w'"])|(?<=\\[Pp]\{[\w=]+\})(?=\\[Pp]\{)|(?<=[A-Za-z\d]_+[A-Za-z\d]+_+)(?=[A-Za-z\d])|(?<=[A-Za-z\d]_+)(?=[A-Za-z\d]+_+[A-Za-z\d])/u,
};

/**
 * Between a key and its number, which read as one: `app.css` offers this break only in a table too narrow for both.
 */
const NUMBER_BREAK: TableBreak = {
  element: {
    ...VALUE_BREAK.element,
    properties: {
      className: ['number-break'],
    },
  },
  pattern: /(?<=":)(?=-?\d)/u,
};

/**
 * What a name is written in, its call included.
 */
const NAME_CHARACTER = String.String.raw`[\w.[\]()']`;

/**
 * Where a reader breaks a name that is longer than its line: after an underscore, before a capital, before the dot of a
 * member or a file's ending, and after the bracket of a call (`Level.make('Bright')`).
 */
const NAME_PLACE = String.String.raw`(?:(?<=[A-Za-z\d]_+)(?=[A-Za-z\d])|(?<=[a-z\d])(?=[A-Z])|(?<=[\w\]])(?=\.[A-Za-z])|(?<=\w\()(?=['\w]))`;

/**
 * Inside a name longer than the 16 characters a column of a narrow table holds: a shorter
 * one goes to the next line whole. `app.css` offers this break only in a narrow table and
 * in a sentence, since a column of a wide one gives a name the room to stand whole.
 */
const NAME_BREAK: TableBreak = {
  element: {
    ...VALUE_BREAK.element,
    properties: {
      className: ['name-break'],
    },
  },
  pattern: new RegExp.RegExp(`(?<=(?<!${NAME_CHARACTER})(?=${NAME_CHARACTER}{17})${NAME_CHARACTER}*)${NAME_PLACE}`, 'u'),
};

/**
 * Inside a shorter name that is still longer than the 12 characters a column holds on the
 * narrowest phone: `app.css` offers this break only there, in a table of two columns.
 */
const SHORT_NAME_BREAK: TableBreak = {
  element: {
    ...VALUE_BREAK.element,
    properties: {
      className: ['short-name-break'],
    },
  },
  pattern: new RegExp.RegExp(`(?<=(?<!${NAME_CHARACTER})(?=${NAME_CHARACTER}{13})${NAME_CHARACTER}*)${NAME_PLACE}`, 'u'),
};

/**
 * The kinds of break in a text, which has spaces to break at beside them: a name in
 * it, such as the title of a page a link leads to, may be as wide as one in code.
 * The one inside a shorter name comes after the other has taken the long ones.
 */
const TEXT_BREAKS: readonly TableBreak[] = [NAME_BREAK, SHORT_NAME_BREAK];

/**
 * The kinds of break in code, those inside a name last, so that they count the characters of a single name.
 */
const CODE_BREAKS: readonly TableBreak[] = [VALUE_BREAK, NUMBER_BREAK, ...TEXT_BREAKS];

/**
 * A text with the breaks of the given kinds: each kind finds its places in the parts that those before it leave.
 */
const brokenText = (text: string, breaks: readonly TableBreak[]): readonly HtmlNode[] => {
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
 * A node with the breaks of the given kinds in every text in it, and those of code in the code in it.
 */
const withBreaks = (node: HtmlNode, breaks: readonly TableBreak[]): HtmlNode => {
  if (Predicate.isUndefined(node.children)) {
    return node;
  }

  return {
    ...node,
    children: Array.flatMap(node.children, (child) => {
      if (child.type === 'text' && Predicate.isNotUndefined(child.value)) {
        return brokenText(child.value, breaks);
      }

      if (isElement('code')(child)) {
        return [withBreaks(child, CODE_BREAKS)];
      }

      return [withBreaks(child, breaks)];
    }),
  };
};

/**
 * A node with the breaks in every table in it.
 */
const brokenTables = (node: HtmlNode): HtmlNode => {
  return withElements(node, 'table', (table) => {
    return withBreaks(table, TEXT_BREAKS);
  });
};

/**
 * A rehype plugin that offers the browser a break (`<wbr>`) in a table wherever a reader would
 * break its code, and inside a long name wherever it stands, so that no part is wider than its
 * column and none breaks inside a word. A break leaves no character in what a reader copies.
 */
export const rehypeTableBreaks = Function.constant(brokenTables);
