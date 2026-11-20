import { Array, Predicate, Schema, String } from 'effect';

/**
 * Where Claude may read and write during a run: the checkout it reads and the scratch folder it may also write to.
 * Both are absolute paths.
 */
export interface FileAccess {
  readonly checkout: string;
  readonly scratch: string;
}

/**
 * Tools that only read files; they are allowed inside the checkout and the scratch folder.
 */
const READING_TOOLS = ['Read', 'Glob', 'Grep'];

/**
 * Tools that write files; they are allowed inside the scratch folder only.
 */
const WRITING_TOOLS = ['Write', 'Edit'];

/**
 * The built-in tools a run offers Claude; every other tool is unavailable.
 */
export const OFFERED_TOOLS = [...READING_TOOLS, ...WRITING_TOOLS];

/**
 * A decision on one tool call, as the Agent SDK's permission callback returns it.
 */
type Decision = { readonly behavior: 'allow' } | { readonly behavior: 'deny'; readonly message: string };

/**
 * The lexical segments of an absolute path, with `.` and `..` resolved, so a path cannot leave a folder by walking
 * up.
 */
const pathSegments = (path: string) => {
  return Array.reduce(String.split(path, '/'), Array.empty<string>(), (segments, segment) => {
    if (segment === '' || segment === '.') {
      return segments;
    }

    if (segment === '..') {
      return Array.dropRight(segments, 1);
    }

    return Array.append(segments, segment);
  });
};

/**
 * Whether an absolute path is the folder itself or lies inside it.
 */
const isInside = (folder: string) => {
  const prefix = pathSegments(folder);

  return (path: string) => {
    return String.startsWith('/')(path) && Array.makeEquivalence(String.Equivalence)(Array.take(pathSegments(path), prefix.length), prefix);
  };
};

/**
 * What a file tool is called with, as far as access is concerned: the file of a read or write, or the folder of a
 * search.
 */
export const ToolTargetSchema = Schema.Struct({ file_path: Schema.optionalKey(Schema.String), path: Schema.optionalKey(Schema.String) });

/**
 * What a file tool is called with, as far as access is concerned.
 */
type ToolTarget = typeof ToolTargetSchema.Type;

/**
 * The path a tool call targets: its file, else its folder, else the checkout, which a search without a folder
 * covers.
 */
const targetPath = (target: ToolTarget, checkout: string) => {
  return target.file_path ?? target.path ?? checkout;
};

/**
 * Decides one tool call of Claude: reading is allowed inside the checkout and the scratch folder, writing inside the
 * scratch folder only, and nothing else at all.
 */
export const decideToolCall = ({ checkout, scratch }: FileAccess) => {
  const isReadable = Predicate.or(isInside(checkout), isInside(scratch));
  const isWritable = isInside(scratch);

  return (toolName: string, target: ToolTarget): Decision => {
    const path = targetPath(target, checkout);

    if (Array.contains(READING_TOOLS, toolName) && isReadable(path)) {
      return { behavior: 'allow' };
    }

    if (Array.contains(WRITING_TOOLS, toolName) && isWritable(path)) {
      return { behavior: 'allow' };
    }

    return { behavior: 'deny', message: `${toolName} is not allowed on ${path}: read inside the checkout, write only inside ${scratch}.` };
  };
};
