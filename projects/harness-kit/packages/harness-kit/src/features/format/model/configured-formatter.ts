import { Predicate } from 'effect';

import type { FormatOnEditOptions } from '#src/features/format/model/format-on-edit-options.ts';
import { FORMATTER_PRESETS } from '#src/features/format/model/formatter-presets.ts';
import { presetTool, writtenTool } from '#src/features/project-tool/model/configured-tool.ts';
import type { ProjectTool } from '#src/features/project-tool/model/project-tool.ts';

/**
 * A formatter entry as the options hold it: written out, or a preset.
 */
type FormatterEntry = FormatOnEditOptions['formatters'][number];

/**
 * A formatter entry as the Policy tries it: a preset with the entry's `glob`
 * and `whenFile` in place of its own, or the formatter the entry writes out.
 */
export const formatterOf = (entry: FormatterEntry): ProjectTool => {
  if (Predicate.hasProperty(entry, 'preset')) {
    return presetTool(FORMATTER_PRESETS.get(entry.preset), entry);
  }

  return writtenTool(entry);
};
