import { Array, Function, Option, pipe, Predicate } from 'effect';

import type { FormatOnEditOptions } from '#src/features/format/model/format-on-edit-options.ts';
import { FORMATTER_PRESETS } from '#src/features/format/model/formatter-presets.ts';
import type { Formatter } from '#src/features/format/model/formatter.ts';

/**
 * A formatter entry as the options hold it: written out, or a preset.
 */
type FormatterEntry = FormatOnEditOptions['formatters'][number];

/**
 * One glob or several as a list.
 */
const globList = (glob: NonNullable<FormatterEntry['glob']>): readonly string[] => {
  return Array.ensure<string>(glob);
};

/**
 * A formatter entry as the Policy tries it: a preset with the entry's `glob` and `whenFile` in place of its own, or the
 * formatter the entry writes out.
 */
export const formatterOf = (entry: FormatterEntry): Formatter => {
  if (Predicate.hasProperty(entry, 'preset')) {
    const preset = FORMATTER_PRESETS.get(entry.preset);

    return {
      ...preset,
      globs: pipe(Option.fromUndefinedOr(entry.glob), Option.map(globList), Option.getOrElse(Function.constant(preset.globs))),
      whenFile: Option.orElse(Option.fromUndefinedOr(entry.whenFile), Function.constant(preset.whenFile)),
    };
  }

  return {
    globs: globList(entry.glob),
    missingHint: Option.fromUndefinedOr(entry.missingHint),
    run: entry.run,
    whenFile: Option.fromUndefinedOr(entry.whenFile),
    wrapIf: Option.fromUndefinedOr(entry.wrapIf),
  };
};
