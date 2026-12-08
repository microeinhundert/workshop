import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A key of a YAML mapping line, with its indentation: `      config:`.
 */
const MAPPING_KEY = /^(?<spaces> *)(?<name>[A-Za-z0-9_-]+):/u;

/**
 * The indentation of a line.
 */
const indentOf = (line: string) => {
  return String.length(line) - String.length(String.trimStart(line));
};

/**
 * Whether a line belongs to the block of a key at the given indentation: a blank line, or one indented deeper.
 */
const isInBlock = (depth: number) => {
  return (line: string) => {
    return String.isEmpty(String.trim(line)) || indentOf(line) > depth;
  };
};

/**
 * The lines of the block below the first of the given lines that is the header (`  workflow_call:`), up to the first
 * line indented no deeper than it; none where no line is the header.
 */
const blockBelow = (lines: readonly string[], header: string): Option.Option<readonly string[]> => {
  return Option.map(
    Array.findFirstIndex(lines, (line) => {
      return line === header;
    }),
    (index) => {
      return pipe(Array.drop(lines, index + 1), Array.takeWhile(isInBlock(indentOf(header))));
    },
  );
};

/**
 * The keys of the mapping below a chain of headers, each found within the block of the one before (`  workflow_call:`,
 * then `    inputs:`): the keys two spaces deeper than the last header, in their order; none where a header is missing.
 */
const mappingKeys = (workflow: string, headers: readonly [string, ...string[]]): readonly string[] => {
  const block = Array.reduce(headers, Option.some<readonly string[]>(String.split(workflow, '\n')), (lines, header) => {
    return Option.flatMap(lines, (inside) => {
      return blockBelow(inside, header);
    });
  });

  const depth = indentOf(Array.lastNonEmpty(headers)) + 2;

  return Option.match(block, {
    onNone: Function.constant([]),
    onSome: Array.flatMap((line) => {
      const key = MAPPING_KEY.exec(line);

      if (key?.groups?.spaces?.length !== depth) {
        return [];
      }

      return Array.fromNullishOr(key.groups.name);
    }),
  });
};

/**
 * The inputs a reusable workflow is called with (`on.workflow_call.inputs`), by name.
 */
export const callableInputs = (workflow: string) => {
  return mappingKeys(workflow, ['  workflow_call:', '    inputs:']);
};

/**
 * The inputs a manual run of a workflow takes (`on.workflow_dispatch.inputs`), by name.
 */
export const dispatchInputs = (workflow: string) => {
  return mappingKeys(workflow, ['  workflow_dispatch:', '    inputs:']);
};

/**
 * The inputs a workflow's job passes to the reusable workflow it calls (`jobs.<job>.with`), by name.
 */
export const calledInputs = (workflow: string) => {
  return mappingKeys(workflow, ['jobs:', '    with:']);
};
