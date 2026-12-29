import { thrownText } from '@microeinhundert/effect-kit';
import { format } from '@wasm-fmt/clang-format';
import { Effect } from 'effect';

import { SourceUnformattable } from '#src/features/source-format/model/format-failures.ts';

/**
 * A source file's text as clang-format lays it out in the given style (the text of a `.clang-format` file); the file's
 * name picks the language. Fails with `SourceUnformattable` where clang-format refuses the file or the style.
 */
export const formatSource = (text: string, file: string, style: string) => {
  return Effect.try({
    catch: (cause) => {
      return SourceUnformattable.make({
        cause,
        file,
        message: `clang-format cannot format ${file}: ${thrownText(cause)}`,
      });
    },
    try: () => {
      return format(text, file, style);
    },
  });
};
