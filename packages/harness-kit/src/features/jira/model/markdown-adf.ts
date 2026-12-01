import { Array, Function, Option, pipe, Predicate, Result, String } from 'effect';

import type { AdfNode } from '#src/features/jira/model/adf-markdown.ts';

/**
 * A document of Atlassian Document Format, as Jira takes a description.
 */
export interface AdfDocument {
  readonly content: readonly AdfNode[];
  readonly type: 'doc';
  readonly version: 1;
}

/**
 * A fenced code block of Markdown, with its language and its code captured; splitting text on it keeps both.
 */
const CODE_FENCE = /^```([^\n`]*)\n([\s\S]*?)\n?```[^\n]*$/mu;

/**
 * The blank lines between two blocks of Markdown.
 */
const BLOCK_BREAK = /\n[ \t]*\n/u;

/**
 * A heading line of Markdown: its marks and its text.
 */
const HEADING = /^(?<marks>#{1,6}) (?<text>.+)$/u;

/**
 * An item of a bullet list.
 */
const BULLET = /^[-*] /u;

/**
 * A text node, none for the empty text, which Jira does not take.
 */
const textNodes = (text: string): readonly AdfNode[] => {
  if (String.isEmpty(text)) {
    return [];
  }

  return [
    {
      text,
      type: 'text',
    },
  ];
};

/**
 * The break between two lines of a paragraph.
 */
const HARD_BREAK: AdfNode = {
  type: 'hardBreak',
};

/**
 * A paragraph of the given lines, a hard break between each two.
 */
const paragraph = (lines: readonly string[]): AdfNode => {
  return {
    content: Array.flatMap(lines, (line, index) => {
      if (index === 0) {
        return textNodes(line);
      }

      return [HARD_BREAK, ...textNodes(line)];
    }),
    type: 'paragraph',
  };
};

/**
 * A bullet list of the given item lines.
 */
const bulletList = (lines: readonly string[]): AdfNode => {
  return {
    content: Array.map(lines, (line) => {
      return {
        content: [paragraph([pipe(line, String.replace(BULLET, ''))])],
        type: 'listItem',
      };
    }),
    type: 'bulletList',
  };
};

/**
 * One block of Markdown prose: a heading, a bullet list, or else a paragraph.
 */
const proseBlock = (block: string): AdfNode => {
  const lines = String.split(block, '\n');

  const heading = pipe(
    block,
    String.match(HEADING),
    Option.flatMapNullishOr((match) => {
      return match.groups;
    }),
  );

  if (Predicate.isTupleOf(lines, 1) && Option.isSome(heading)) {
    return {
      attrs: {
        level: heading.value.marks?.length ?? 1,
      },
      content: textNodes(heading.value.text ?? ''),
      type: 'heading',
    };
  }

  const isList = Array.every(lines, (line) => {
    return BULLET.test(line);
  });

  if (isList) {
    return bulletList(lines);
  }

  return paragraph(lines);
};

/**
 * The blocks of Markdown prose, split at blank lines.
 */
const proseBlocks = (prose: string) => {
  return Array.filterMap(String.split(prose, BLOCK_BREAK), (part) => {
    const block = String.trim(part);

    if (String.isEmpty(block)) {
      return Result.failVoid;
    }

    return Result.succeed(proseBlock(block));
  });
};

/**
 * A fenced code block with its language, none when the fence names none.
 */
const codeBlock = (language: string, code: string): AdfNode => {
  return {
    attrs: {
      language: pipe(Option.liftPredicate(language, String.isNonEmpty), Option.getOrNull),
    },
    content: textNodes(code),
    type: 'codeBlock',
  };
};

/**
 * Converts Markdown to the Atlassian Document Format Jira takes a description in: headings, bullet lists, fenced code
 * with its language, and paragraphs, a line break kept as a hard break. Inline marks stay as their Markdown text.
 */
export const markdownToAdf = (markdown: string): AdfDocument => {
  const parts = String.split(markdown, CODE_FENCE);

  const content = Array.flatMap(Array.chunksOf(parts, 3), (chunk) => {
    const code = pipe(
      Option.all([Array.get(chunk, 1), Array.get(chunk, 2)]),
      Option.map(([language, text]) => {
        return [codeBlock(language, text)];
      }),
      Option.getOrElse(Function.constant(Array.empty<AdfNode>())),
    );

    return [...proseBlocks(Array.headNonEmpty(chunk)), ...code];
  });

  return {
    content,
    type: 'doc',
    version: 1,
  };
};
