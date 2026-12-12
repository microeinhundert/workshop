import { Array, Function, Option, pipe, String } from 'effect';

/**
 * A character that goes on a file or folder name: a mention one of these touches is part of a longer name.
 */
const NAME_CHARACTER = /[\w.-]/u;

/**
 * A character of a path code writes out: a name character, a separator or the `~` of a home folder.
 */
const PATH_CHARACTER = /[\w.~/-]/u;

/**
 * Whether the character at an index of code matches a pattern; false out of bounds, before the start (`String.charAt`
 * takes only a non-negative index) or past the end.
 */
const characterIs = (pattern: RegExp, code: string, index: number) => {
  if (index < 0) {
    return false;
  }

  return Option.exists(String.charAt(code, index), (character) => {
    return pattern.test(character);
  });
};

/**
 * The offsets at which a mention stands in code, first to last, as the pieces between its occurrences place them.
 */
const offsetsOf = (code: string, mention: string) => {
  const before = Array.dropRight(String.split(code, mention), 1);

  const offsets = Array.scan(before, -mention.length, (previous, piece) => {
    return previous + mention.length + piece.length;
  });

  return Array.drop(offsets, 1);
};

/**
 * The offset at which the path written out around a mention starts: the first of the path characters that run up to
 * the mention without a break.
 */
const pathStart = (code: string, offset: number) => {
  const steps = Array.unfold<number, number>(offset, (at) => {
    if (!characterIs(PATH_CHARACTER, code, at - 1)) {
      return Option.none();
    }

    return Option.some([at - 1, at - 1]);
  });

  return Option.getOrElse(Array.last(steps), Function.constant(offset));
};

/**
 * Whether a segment of a written path may lead anywhere: a step out of its folder (`..`) or a home folder (`~`).
 */
const leadsAnywhere = (segment: string) => {
  return segment === '..' || pipe(segment, String.startsWith('~'));
};

/**
 * Whether the segments of a written path may be the last segments of a file's path: each the same, the first only the
 * end of one, since code may join any text before it (`root + '/harness.config.ts'`).
 */
const endsFile = (segments: readonly string[]) => {
  return (file: string) => {
    const tail = pipe(file, String.split('/'), Array.filter(String.isNonEmpty), Array.takeRight(segments.length));

    if (tail.length !== segments.length) {
      return false;
    }

    return Array.every(segments, (segment, index) => {
      const held = tail[index] ?? '';

      if (index === 0) {
        return pipe(held, String.endsWith(segment));
      }

      return held === segment;
    });
  };
};

/**
 * Whether a path written out in code may name one of the given files: one with a segment that may lead anywhere
 * (`leadsAnywhere`) may, else one whose segments may end a file's path (`endsFile`). `.` and empty segments, which name
 * no folder, are skipped.
 */
const mayNameFile = (written: string, files: readonly string[]) => {
  const segments = Array.filter(String.split(written, '/'), (segment) => {
    return String.isNonEmpty(segment) && segment !== '.';
  });

  if (Array.some(segments, leadsAnywhere)) {
    return true;
  }

  return Array.some(files, endsFile(segments));
};

/**
 * Whether a mention at an offset of code names a place of its area rather than another file whose name or path holds
 * its text: no name character goes on after it (`harness.config.ts.bak`, `.git/harness-kit-notes`); for an area whose
 * places are exact files (`files`, the configuration's), the path written out around it may name one of them
 * (`mayNameFile`; not `fixtures/harness.config.ts`); for the other areas, whose places lie in any folder, no name
 * character comes right before a mention that starts with one (`docs.claude/settings.json`, `webhooks/hooks.json`).
 */
const namesPlace = (code: string, mention: string, files: Option.Option<readonly string[]>) => {
  return (offset: number) => {
    const end = offset + mention.length;

    if (characterIs(NAME_CHARACTER, code, end)) {
      return false;
    }

    return Option.match(files, {
      onNone: () => {
        return !characterIs(NAME_CHARACTER, code, offset - 1) || !characterIs(NAME_CHARACTER, mention, 0);
      },
      onSome: (exact) => {
        return mayNameFile(pipe(code, String.slice(pathStart(code, offset), end)), exact);
      },
    });
  };
};

/**
 * Whether a name at an offset of text starts a name: no name character comes right before it, or only the dot of a
 * hidden name (`.git`), which itself starts one.
 */
const startsName = (text: string, offset: number) => {
  if (!characterIs(NAME_CHARACTER, text, offset - 1)) {
    return true;
  }

  return characterIs(/\./u, text, offset - 1) && !characterIs(NAME_CHARACTER, text, offset - 2);
};

/**
 * Whether text holds a name as a whole name somewhere: no name character goes on after it (`harness-kit-notes`), and
 * none comes right before it but the dot of a hidden name (`.git` and `git rev-parse` hold `git`, `github` and
 * `.gitlab` do not).
 */
export const standsAsName = (text: string, name: string) => {
  return Array.some(offsetsOf(text, name), (offset) => {
    return !characterIs(NAME_CHARACTER, text, offset + name.length) && startsName(text, offset);
  });
};

/**
 * Whether code names a protected place by a mention of it anywhere it may be that place (`namesPlace`), rather than
 * only inside the name or path of another file; `files` are the area's exact files when its places are exact (the
 * configuration's), none for an area whose places lie in any folder. The code is not read for what it does.
 */
export const mentionNamesPlace = (code: string, mention: string, files: Option.Option<readonly string[]>) => {
  return Array.some(offsetsOf(code, mention), namesPlace(code, mention, files));
};
