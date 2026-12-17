import { Array, Match, Option, pipe, Record, Result, Schema, String } from 'effect';
import { Url } from 'effect/http';

import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { requireValue } from '#src/shared/model/json-shape.ts';

/**
 * How a text field of a manifest is checked: the prefix of its codes (`plugin_display_name` gives
 * `plugin_display_name_too_long`), the file it is in, the name a message gives it, what an absent value is (allowed, or
 * reported with the suffix it names), whether it may span lines and its most characters.
 */
export interface TextRule {
  readonly absent: 'allowed' | 'empty' | 'missing' | 'required';
  readonly code: string;
  readonly file: string;
  readonly label: string;
  readonly lines: 'many' | 'one';
  readonly maxLength: number;
}

/**
 * What a format check found wrong with a text: the code suffix and the rest of the sentence after the field's name.
 */
export interface Violation {
  readonly message: string;
  readonly suffix: string;
}

/**
 * A text field as read: its problems, and its text when it has one and no problem.
 */
export interface TextReading {
  readonly diagnostics: readonly Diagnostic[];
  readonly value: Option.Option<string>;
}

/**
 * The code suffixes an HTTPS URL check reports: one for another scheme or no host, one for a user name or password.
 */
interface UrlSuffixes {
  readonly credentials: string;
  readonly scheme: string;
}

/**
 * Characters a one-line text cannot hold: control characters, line and paragraph separators and invisible formatting
 * characters, except the zero-width joiner that joins emoji.
 */
const ONE_LINE_UNSUPPORTED = /(?!\u200d)[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * Characters a text of several lines cannot hold: as on one line, except tabs and line breaks.
 */
const MANY_LINES_UNSUPPORTED = /(?![\t\n\r\u200d])[\p{Cc}\p{Cf}\u2028\u2029]/u;

/**
 * A field of a JSON object, with `null` read as absent.
 */
export const fieldOf = (object: Schema.JsonObject, key: string): Option.Option<Schema.Json> => {
  if (!Record.has<string, Schema.Json>(object, key)) {
    return Option.none();
  }

  return Option.fromNullishOr(object[key]);
};

/**
 * Requires a JSON value to be a string.
 */
export const requireString = requireValue(Schema.String);

/**
 * The number of characters in a text, counting an emoji outside the Basic Multilingual Plane once.
 */
export const lengthOf = (text: string) => {
  return Array.fromIterable(text).length;
};

/**
 * The characters a field of the given lines cannot hold.
 */
const unsupportedIn = (lines: TextRule['lines']) => {
  if (lines !== 'many') {
    return ONE_LINE_UNSUPPORTED;
  }

  return MANY_LINES_UNSUPPORTED;
};

/**
 * The sentence a field with an unsupported character is reported with.
 */
const unsupportedMessage = (lines: TextRule['lines']) => {
  if (lines !== 'many') {
    return 'must fit on one line and hold no control or invisible formatting characters';
  }

  return 'must hold no control or invisible formatting characters';
};

/**
 * The diagnostic of a text rule with the given code suffix.
 */
const violated = (rule: TextRule, suffix: string, message: string) => {
  return failure(`${rule.code}_${suffix}`, rule.file, `${rule.label} ${message}`);
};

/**
 * Requires an absent value to be allowed: none when the rule allows it, else the diagnostic it names.
 */
const requireAbsentAllowed = (rule: TextRule): Result.Result<Option.Option<string>, Diagnostic> => {
  return Match.value(rule.absent).pipe(
    Match.when('allowed', () => {
      return Result.succeed(Option.none());
    }),
    Match.when('empty', () => {
      return Result.fail(violated(rule, 'empty', 'is required and must not be empty'));
    }),
    Match.whenOr('missing', 'required', (suffix) => {
      return Result.fail(violated(rule, suffix, 'is required'));
    }),
    Match.exhaustive,
  );
};

/**
 * Requires a string to fit the rule's length and hold only supported characters.
 */
const requireSupportedText = (rule: TextRule, text: string): Result.Result<Option.Option<string>, Diagnostic> => {
  const length = lengthOf(text);

  if (length > rule.maxLength) {
    return Result.fail(violated(rule, 'too_long', `must be at most ${rule.maxLength} characters, not ${length}`));
  }

  if (unsupportedIn(rule.lines).test(text)) {
    return Result.fail(violated(rule, 'character_unsupported', unsupportedMessage(rule.lines)));
  }

  return Result.succeed(Option.some(text));
};

/**
 * Requires a present value to be a string, not blank, within the rule's length and of supported characters.
 */
const requirePresentText = (rule: TextRule, value: Schema.Json): Result.Result<Option.Option<string>, Diagnostic> => {
  return pipe(
    requireString(value, violated(rule, 'wrong_type', 'must be a string')),
    Result.flatMap((text) => {
      if (String.isEmpty(String.trim(text))) {
        return Result.fail(violated(rule, 'empty', 'must not be empty'));
      }

      return requireSupportedText(rule, text);
    }),
  );
};

/**
 * Requires a text field to follow its rule: the text when it holds one, none when it is absent and may be, or the
 * first problem found.
 */
export const requireText = (rule: TextRule, value: Option.Option<Schema.Json>) => {
  return Option.match(value, {
    onNone: () => {
      return requireAbsentAllowed(rule);
    },
    onSome: (present) => {
      return requirePresentText(rule, present);
    },
  });
};

/**
 * A format check that accepts every text.
 */
const anyText = (_text: string): Option.Option<Violation> => {
  return Option.none();
};

/**
 * The diagnostics of a text field: the first problem of its text, else what its format check finds.
 */
export const textDiagnostics = (rule: TextRule, value: Option.Option<Schema.Json>, format: (text: string) => Option.Option<Violation> = anyText): readonly Diagnostic[] => {
  return Result.match(requireText(rule, value), {
    onFailure: Array.of,
    onSuccess: (text) => {
      return pipe(
        text,
        Option.flatMap(format),
        Option.map((violation) => {
          return violated(rule, violation.suffix, violation.message);
        }),
        Option.toArray,
      );
    },
  });
};

/**
 * Reads a text field: its problems, and its text when it holds one without problems.
 */
export const readText = (rule: TextRule, value: Option.Option<Schema.Json>, format: (text: string) => Option.Option<Violation> = anyText): TextReading => {
  const diagnostics = textDiagnostics(rule, value, format);

  if (Array.isReadonlyArrayNonEmpty(diagnostics)) {
    return {
      diagnostics,
      value: Option.none(),
    };
  }

  return {
    diagnostics,
    value: pipe(requireText(rule, value), Result.getSuccess, Option.flatten),
  };
};

/**
 * A format check that refuses a text a pattern does not match, with the given code suffix and message.
 */
export const matching = (pattern: RegExp, suffix: string, message: string) => {
  return (text: string): Option.Option<Violation> => {
    if (pattern.test(text)) {
      return Option.none();
    }

    return Option.some({
      message,
      suffix,
    });
  };
};

/**
 * A format check for an HTTPS URL with a host and without credentials, reporting the given code suffixes.
 */
export const httpsUrl = (suffixes: UrlSuffixes) => {
  return (text: string): Option.Option<Violation> => {
    const url = Result.getSuccess(Url.fromString(text));

    if (Option.isNone(url) || url.value.protocol !== 'https:' || String.isEmpty(url.value.hostname)) {
      return Option.some({
        message: 'must be an HTTPS URL',
        suffix: suffixes.scheme,
      });
    }

    if (String.isNonEmpty(url.value.username) || String.isNonEmpty(url.value.password)) {
      return Option.some({
        message: 'must not hold a user name or password',
        suffix: suffixes.credentials,
      });
    }

    return Option.none();
  };
};
