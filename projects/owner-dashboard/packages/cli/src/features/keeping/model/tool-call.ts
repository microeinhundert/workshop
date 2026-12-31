import type { CollectionName } from '@microeinhundert/owner-dashboard-documents';
import { Array, Function, Option, Schema, String } from 'effect';

import type { ToolCall } from '#src/features/keeping/model/hook-call.ts';
import { visibleEvents } from '#src/features/keeping/model/visible-events.ts';
import { DocumentPathSchema } from '#src/shared/model/document-path.ts';
import type { PageId } from '#src/shared/model/page-id.ts';

/**
 * Reads the command of a call of the shell.
 */
const shellCommand = Schema.decodeUnknownOption(
  Schema.Struct({
    command: Schema.String,
  }),
);

/**
 * The documents that a call wrote, by the name each tool that writes has for them.
 */
const WrittenSchema = Schema.Array(
  Schema.Struct({
    path: Schema.String,
  }),
);

/**
 * Reads what a call wrote.
 */
const readWritten = Schema.decodeUnknownOption(
  Schema.Struct({
    files: Schema.optionalKey(WrittenSchema),
    ops: Schema.optionalKey(WrittenSchema),
  }),
);

/**
 * Reads where a document is stored.
 */
const readPath = Schema.decodeOption(DocumentPathSchema);

/**
 * The collections that a call wrote to.
 */
export const writtenCollections = ({ tool_input: input }: ToolCall): readonly CollectionName[] => {
  const written = Option.match(readWritten(input), {
    onNone: Function.constant([]),
    onSome: ({ files = [], ops = [] }) => {
      return [...files, ...ops];
    },
  });

  const paths = Array.map(written, ({ path }) => {
    return readPath(path);
  });

  return Array.map(Array.getSomes(paths), ([collection]) => {
    return collection;
  });
};

/**
 * Whether a call has stored something on the page.
 */
export const isStoring = ({ tool_input: input, tool_name: tool }: ToolCall, page: PageId): boolean => {
  return String.includes(tool, 'db_write') && input.slug === page;
};

/**
 * What a call did that the owner sees; nothing where it is no call of the shell.
 */
export const eventsOf = ({ tool_input: input }: ToolCall): readonly string[] => {
  return Option.match(shellCommand(input), {
    onNone: Array.empty<string>,
    onSome: ({ command }) => {
      return visibleEvents(command);
    },
  });
};
