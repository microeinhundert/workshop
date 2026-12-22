import { LookupTable } from '@microeinhundert/effect-kit';
import { Array, DateTime, Function, Option, pipe, Schema, SchemaTransformation, String } from 'effect';

/**
 * The attributes of an Atlassian Document Format node that the Markdown reads; Jira sends more, which decoding ignores.
 */
const AdfAttrsSchema = Schema.Struct({
  language: Schema.String.pipe(Schema.NullOr, Schema.optionalKey),
  level: Schema.Int.pipe(Schema.optionalKey),
  order: Schema.Int.pipe(Schema.optionalKey),
  state: Schema.String.pipe(Schema.optionalKey),
  text: Schema.String.pipe(Schema.optionalKey),
  timestamp: Schema.String.pipe(Schema.optionalKey),
  title: Schema.String.pipe(Schema.NullOr, Schema.optionalKey),
  url: Schema.String.pipe(Schema.optionalKey),
});

/**
 * A mark of an Atlassian Document Format text node, such as `strong` or a `link` with its `href`.
 */
const AdfMarkSchema = Schema.Struct({
  attrs: Schema.Struct({
    href: Schema.String.pipe(Schema.optionalKey),
  }).pipe(Schema.optionalKey),
  type: Schema.String,
});

/**
 * A mark of a text node.
 */
type AdfMark = typeof AdfMarkSchema.Type;

/**
 * A node of Atlassian Document Format (ADF), Jira's rich text: a document, a block, an inline node or text, with its
 * children.
 */
export interface AdfNode {
  readonly attrs?: typeof AdfAttrsSchema.Type;
  /**
   * The children of the node.
   */
  readonly content?: readonly AdfNode[];
  readonly marks?: readonly AdfMark[];
  readonly text?: string;
  readonly type: string;
}

/**
 * Reads an ADF node, its children included; a node of a type the Markdown does not know still decodes.
 */
export const AdfNodeSchema: Schema.Codec<AdfNode> = Schema.Struct({
  attrs: AdfAttrsSchema.pipe(Schema.optionalKey),
  content: Schema.suspend((): Schema.Codec<AdfNode> => {
    return AdfNodeSchema;
  }).pipe(Schema.Array, Schema.optionalKey),
  marks: AdfMarkSchema.pipe(Schema.Array, Schema.optionalKey),
  text: Schema.String.pipe(Schema.optionalKey),
  type: Schema.String,
});

/**
 * Renders any node as Markdown; each renderer gets it for the children of its node.
 */
type Render = (node: AdfNode) => string;

/**
 * Renders one kind of node as Markdown, its children with the given `render`.
 */
type Renderer = (node: AdfNode, render: Render) => string;

/**
 * A pipe escaped, so it does not end a table cell.
 */
const ESCAPED_PIPE = globalThis.String.raw`\|`;

/**
 * The children of a node.
 */
const childrenOf = (node: AdfNode) => {
  return node.content ?? Array.empty<AdfNode>();
};

/**
 * Renders the children of a node, joined by the given separator.
 */
const joinedBy = (separator: string): Renderer => {
  return (node, render) => {
    return pipe(childrenOf(node), Array.map(render), Array.join(separator));
  };
};

/**
 * The children of a block rendered as blocks, a blank line between each two.
 */
const blocks = joinedBy('\n\n');

/**
 * The children of a block rendered as one line of inline text.
 */
const inline = joinedBy('');

/**
 * How each mark wraps the text it marks.
 */
const MARKS = LookupTable.make({
  code: (text: string) => {
    return `\`${text}\``;
  },
  em: (text: string) => {
    return `_${text}_`;
  },
  link: (text: string, mark: AdfMark) => {
    return `[${text}](${mark.attrs?.href ?? ''})`;
  },
  strike: (text: string) => {
    return `~~${text}~~`;
  },
  strong: (text: string) => {
    return `**${text}**`;
  },
});

/**
 * A text node with its marks applied in their order; a mark the Markdown does not know leaves the text as it is.
 */
const markedText: Renderer = (node) => {
  return Array.reduce(node.marks ?? Array.empty<AdfMark>(), node.text ?? '', (text, mark) => {
    return pipe(
      MARKS.lookup(mark.type),
      Option.match({
        onNone: Function.constant(text),
        onSome: (wrap) => {
          return wrap(text, mark);
        },
      }),
    );
  });
};

/**
 * A list whose items get the marker the given function gives each by its position, every further line of an item
 * indented to stand below its text.
 */
const list = (marker: (node: AdfNode, index: number) => string): Renderer => {
  return (node, render) => {
    return pipe(
      childrenOf(node),
      Array.map((item, index) => {
        const lead = marker(node, index);
        const indent = pipe(' ', String.repeat(lead.length));

        return pipe(lead, String.concat(pipe(render(item), String.replaceAll('\n', `\n${indent}`))));
      }),
      Array.join('\n'),
    );
  };
};

/**
 * An ordered list's marker, counted from its `order` attribute (1 when absent).
 */
const orderedMarker = (node: AdfNode, index: number) => {
  return `${(node.attrs?.order ?? 1) + index}. `;
};

/**
 * The check box of a task item by its state; any state but `DONE` is open.
 */
const TASK_BOXES = LookupTable.make({
  DONE: '- [x] ',
  TODO: '- [ ] ',
});

/**
 * A task item with its check box.
 */
const taskItem: Renderer = (node, render) => {
  const box = pipe(TASK_BOXES.lookup(node.attrs?.state ?? 'TODO'), Option.getOrElse(Function.constant(TASK_BOXES.entries.TODO)));

  return pipe(box, String.concat(inline(node, render)));
};

/**
 * A block quoted line by line, a blank line kept as a bare `>`.
 */
const quoted: Renderer = (node, render) => {
  return pipe(
    String.split(blocks(node, render), '\n'),
    Array.map((line) => {
      return String.trimEnd(`> ${line}`);
    }),
    Array.join('\n'),
  );
};

/**
 * A table cell as one line, a pipe in its text escaped so it does not end the cell.
 */
const tableCell: Renderer = (node, render) => {
  return pipe(joinedBy(' ')(node, render), String.replaceAll('\n', ' '), String.replaceAll('|', ESCAPED_PIPE));
};

/**
 * A table row as a line of cells between pipes.
 */
const tableRow: Renderer = (node, render) => {
  return `| ${joinedBy(' | ')(node, render)} |`;
};

/**
 * The line below a table's header row that makes it one, a `---` per cell.
 */
const headerSeparator = (header: AdfNode) => {
  return `|${pipe(childrenOf(header), Array.map(Function.constant(' --- |')), Array.join(''))}`;
};

/**
 * A table: its first row as the header, followed by the separator line Markdown needs below it.
 */
const table: Renderer = (node, render) => {
  const rows = Array.map(childrenOf(node), render);

  return pipe(
    Array.head(childrenOf(node)),
    Option.map(headerSeparator),
    Option.flatMap((separator) => {
      return Array.insertAt(rows, 1, separator);
    }),
    Option.getOrElse(Function.constant(rows)),
    Array.join('\n'),
  );
};

/**
 * Reads the timestamp of a date node: a whole number of milliseconds since the epoch, below 0 for a date before it.
 */
const decodeTimestamp = Schema.decodeOption(Schema.String.check(Schema.isPattern(/^-?\d+$/u)).pipe(Schema.decodeTo(Schema.Int, SchemaTransformation.numberFromString)));

/**
 * A date node, whose timestamp is milliseconds since the epoch, as `YYYY-MM-DD`; nothing for one that names no time.
 */
const date: Renderer = (node) => {
  return pipe(decodeTimestamp(node.attrs?.timestamp ?? ''), Option.flatMap(DateTime.make), Option.map(DateTime.formatIsoDateUtc), Option.getOrElse(Function.constant('')));
};

/**
 * A fenced code block with its language.
 */
const codeBlock: Renderer = (node, render) => {
  return `\`\`\`${node.attrs?.language ?? ''}\n${inline(node, render)}\n\`\`\``;
};

/**
 * An expand: its title in bold above its content.
 */
const expand: Renderer = (node, render) => {
  return `**${node.attrs?.title ?? ''}**\n\n${blocks(node, render)}`;
};

/**
 * A heading, with as many `#` as its level.
 */
const heading: Renderer = (node, render) => {
  return `${pipe('#', String.repeat(node.attrs?.level ?? 1))} ${inline(node, render)}`;
};

/**
 * How each known node type renders. A type not listed renders its own text, or else its children.
 */
const RENDERERS = LookupTable.make({
  blockquote: quoted,
  bulletList: list(Function.constant('- ')),
  codeBlock,
  date,
  doc: blocks,
  emoji: (node: AdfNode) => {
    return node.attrs?.text ?? '';
  },
  expand,
  hardBreak: Function.constant('\n'),
  heading,
  inlineCard: (node: AdfNode) => {
    return `<${node.attrs?.url ?? ''}>`;
  },
  layoutColumn: blocks,
  layoutSection: blocks,
  listItem: joinedBy('\n'),
  media: Function.constant('(attachment)'),
  mention: (node: AdfNode) => {
    return `@${pipe(node.attrs?.text ?? '', String.replace(/^@/u, ''))}`;
  },
  nestedExpand: expand,
  orderedList: list(orderedMarker),
  panel: quoted,
  paragraph: inline,
  rule: Function.constant('---'),
  status: (node: AdfNode) => {
    return `[${node.attrs?.text ?? ''}]`;
  },
  table,
  tableCell,
  tableHeader: tableCell,
  tableRow,
  taskItem,
  taskList: list(Function.constant('')),
  text: markedText,
});

/**
 * Renders Atlassian Document Format as Markdown: marks (`**`, `_`, `` ` ``, `~~`, links), inline nodes (mentions as
 * `@name`, emoji, cards as `<url>`, status as `[TEXT]`, dates as `YYYY-MM-DD`) and blocks (headings, lists, task lists,
 * fenced code with its language, quotes and panels as `> `, rules, tables with escaped pipes, media as `(attachment)`,
 * expands as a bold title, layouts column by column). A document joins its blocks with a blank line; a node of an
 * unknown type shows its text, or its children's.
 */
export const adfToMarkdown = (node: AdfNode): string => {
  return pipe(
    RENDERERS.lookup(node.type),
    Option.match({
      onNone: () => {
        return node.text ?? inline(node, adfToMarkdown);
      },
      onSome: (render: Renderer) => {
        return render(node, adfToMarkdown);
      },
    }),
  );
};
