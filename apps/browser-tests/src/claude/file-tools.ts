import { Schema } from 'effect';
import { Prompt, Tool, Toolkit } from 'effect/ai';

/**
 * A file tool did not do what Claude asked: the path lies outside what it may read, or the file system refused. The
 * message goes back to Claude, which can try something else.
 */
export class FileToolRefused extends Schema.TaggedError<
  FileToolRefused,
  {
    readonly brand: unique symbol;
  }
>()('FileToolRefused', {
  message: Schema.String,
}) {}

/**
 * A path Claude names: absolute, or relative to the checkout.
 */
const PathParameter = Schema.String.annotate({
  description: 'An absolute path, or a path relative to the repository checkout.',
});

/**
 * What reading a file gives: its text, or for a PNG or JPEG image its bytes.
 */
export const FileContentSchema = Schema.TaggedUnion({
  Image: {
    data: Schema.Uint8ArrayFromBase64,
    mediaType: Schema.Literals(['image/jpeg', 'image/png']),
  },
  Text: {
    text: Schema.String,
  },
});

/**
 * The content Claude receives for a file it read: the text, or the image itself to look at.
 */
const fileContentForModel = FileContentSchema.match({
  Image: ({ data, mediaType }): readonly Prompt.ToolModelOutputPart[] => {
    return [
      Prompt.makePart('file', {
        data,
        mediaType,
      }),
    ];
  },
  Text: ({ text }): readonly Prompt.ToolModelOutputPart[] => {
    return [
      Prompt.makePart('text', {
        text,
      }),
    ];
  },
});

/**
 * Reads one file of the checkout or the scratch folder.
 */
const ReadFile = Tool.make('read_file', {
  description: 'Read one file of the repository checkout or the scratch folder. A PNG or JPEG image is shown to you as an image; every other file is returned as text.',
  failure: FileToolRefused,
  failureMode: 'return',
  parameters: Schema.Struct({
    path: PathParameter,
  }),
  success: FileContentSchema,
  toModelOutput: fileContentForModel,
});

/**
 * Lists one folder of the checkout or the scratch folder.
 */
const ListFiles = Tool.make('list_files', {
  description: 'List the entries of one folder of the repository checkout or the scratch folder, sorted; a folder ends in "/".',
  failure: FileToolRefused,
  failureMode: 'return',
  parameters: Schema.Struct({
    path: PathParameter,
  }),
  success: Schema.Array(Schema.String),
});

/**
 * Searches the files under a folder of the checkout or the scratch folder for a regular expression.
 */
const SearchFiles = Tool.make('search_files', {
  description:
    'Search the text files under a folder of the repository checkout or the scratch folder for an extended regular expression. Returns "file:line:text" lines, the file relative to the checkout when it lies there and absolute otherwise, skipping files Git ignores in the checkout.',
  failure: FileToolRefused,
  failureMode: 'return',
  parameters: Schema.Struct({
    path: PathParameter,
    pattern: Schema.String.annotate({
      description: 'An extended regular expression, as grep -E reads it.',
    }),
  }),
  success: Schema.String,
});

/**
 * The tools Claude works with during a task: reading the checkout and the scratch folder, nothing else. It runs no
 * command and writes no file.
 */
export const FileTools = Toolkit.make(ReadFile, ListFiles, SearchFiles);
