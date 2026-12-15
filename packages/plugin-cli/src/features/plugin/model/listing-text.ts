import { Array, Function, Option, pipe, Result, Schema } from 'effect';

import type { Target } from '#src/features/plugin/model/check-options.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { requireOptional } from '#src/shared/model/json-shape.ts';
import { fieldOf, readText, requireText, textDiagnostics, type TextRule, type Violation } from '#src/shared/model/text-field.ts';

/**
 * A text field of the listing: its key under `interface`, the prefixes of its codes in a package and at submission,
 * what an absent value is reported as, whether it may span lines and its most characters in each.
 */
interface ListingText {
  readonly absent: TextRule['absent'];
  readonly code: string;
  readonly field: string;
  readonly lines: TextRule['lines'];
  readonly maxLength: number;
  readonly submissionCode: string;
  readonly submissionMaxLength: number;
}

/**
 * Where listing fields are checked: the manifest file, the `interface` object and the target of the check.
 */
export interface ListingScope {
  readonly file: string;
  readonly iface: Schema.JsonObject;
  readonly target: Target;
}

/**
 * The text fields of the listing.
 */
const LISTING_TEXT: readonly ListingText[] = [
  {
    absent: 'empty',
    code: 'plugin_display_name',
    field: 'displayName',
    lines: 'one',
    maxLength: 80,
    submissionCode: 'submission_display_name',
    submissionMaxLength: 30,
  },
  {
    absent: 'missing',
    code: 'plugin_short_description',
    field: 'shortDescription',
    lines: 'one',
    maxLength: 240,
    submissionCode: 'submission_subtitle',
    submissionMaxLength: 30,
  },
  {
    absent: 'empty',
    code: 'plugin_long_description',
    field: 'longDescription',
    lines: 'many',
    maxLength: 4000,
    submissionCode: 'submission_description',
    submissionMaxLength: 4000,
  },
  {
    absent: 'empty',
    code: 'plugin_developer_name',
    field: 'developerName',
    lines: 'one',
    maxLength: 120,
    submissionCode: 'submission_developer_name',
    submissionMaxLength: 80,
  },
];

/**
 * The categories a listing may name.
 */
const CATEGORIES: readonly string[] = ['Productivity', 'Creativity', 'Developer Tools', 'Business & Operations', 'Data & Analytics', 'Communication', 'Education & Research', 'Security', 'Finance', 'Healthcare', 'Travel', 'Entertainment', 'Other'];

/**
 * The most capabilities a listing shows.
 */
const MAX_CAPABILITIES = 20;

/**
 * The rule of a listing text with the given code prefix and length.
 */
const listingRule = (scope: ListingScope, text: ListingText, limit: Pick<TextRule, 'code' | 'maxLength'>): TextRule => {
  return {
    absent: text.absent,
    code: limit.code,
    file: scope.file,
    label: `interface.${text.field}`,
    lines: text.lines,
    maxLength: limit.maxLength,
  };
};

/**
 * The problems of one text field of the listing: the package's limits, then, at submission, the stricter ones on a
 * text that meets them.
 */
const listingTextDiagnostics = (scope: ListingScope, text: ListingText): readonly Diagnostic[] => {
  const reading = readText(listingRule(scope, text, text), fieldOf(scope.iface, text.field));

  if (scope.target !== 'submission') {
    return reading.diagnostics;
  }

  const submission = listingRule(scope, text, {
    code: text.submissionCode,
    maxLength: text.submissionMaxLength,
  });

  const stricter = pipe(
    reading.value,
    Option.map((value) => {
      return textDiagnostics(submission, Option.some(value));
    }),
    Option.getOrElse(Function.constant([])),
  );

  return [...reading.diagnostics, ...stricter];
};

/**
 * A format check refusing a category the listing does not offer.
 */
const knownCategory = (text: string): Option.Option<Violation> => {
  if (Array.contains(CATEGORIES, text)) {
    return Option.none();
  }

  return Option.some({
    message: `must be one of ${Array.join(CATEGORIES, ', ')}`,
    suffix: 'unknown',
  });
};

/**
 * The problems of the listing's category, which a submission requires.
 */
const categoryDiagnostics = (scope: ListingScope): readonly Diagnostic[] => {
  const value = fieldOf(scope.iface, 'category');

  if (scope.target === 'submission' && Option.isNone(value)) {
    return [failure('submission_category_required', scope.file, 'interface.category is required at submission')];
  }

  return textDiagnostics(
    {
      absent: 'allowed',
      code: 'plugin_category',
      file: scope.file,
      label: 'interface.category',
      lines: 'one',
      maxLength: 64,
    },
    value,
    knownCategory,
  );
};

/**
 * The problems of one capability.
 */
const capabilityDiagnostics = (file: string, entry: Schema.Json, index: number): readonly Diagnostic[] => {
  const rule: TextRule = {
    absent: 'allowed',
    code: 'plugin_capability',
    file,
    label: `interface.capabilities[${index}]`,
    lines: 'one',
    maxLength: 120,
  };

  return pipe(requireText(rule, Option.some(entry)), Result.getFailure, Option.toArray);
};

/**
 * The problem of more capabilities than the listing shows.
 */
const countDiagnostics = (file: string, entries: readonly Schema.Json[]): readonly Diagnostic[] => {
  if (entries.length <= MAX_CAPABILITIES) {
    return [];
  }

  return [failure('plugin_capabilities_too_many', file, `interface.capabilities must hold at most ${MAX_CAPABILITIES} entries, not ${entries.length}`)];
};

/**
 * The problems of the capabilities given: how many there are and each one's text.
 */
const entriesDiagnostics = (file: string, entries: readonly Schema.Json[]): readonly Diagnostic[] => {
  return [
    ...countDiagnostics(file, entries),
    ...Array.flatMap(entries, (entry, index) => {
      return capabilityDiagnostics(file, entry, index);
    }),
  ];
};

/**
 * Requires an optional JSON list.
 */
const requireList = requireOptional(Schema.Array(Schema.Json));

/**
 * The problems of the listing's capabilities: a list of at most twenty one-line texts.
 */
const capabilitiesDiagnostics = (scope: ListingScope): readonly Diagnostic[] => {
  const capabilities = requireList(fieldOf(scope.iface, 'capabilities'), failure('plugin_capabilities_wrong_type', scope.file, 'interface.capabilities must be a list of strings'));

  return Result.match(capabilities, {
    onFailure: Array.of,
    onSuccess: (entries) => {
      return entriesDiagnostics(scope.file, Option.getOrElse(entries, Function.constant([])));
    },
  });
};

/**
 * The problems of the listing's texts: its names and descriptions, category and capabilities.
 */
export const listingTextsDiagnostics = (scope: ListingScope): readonly Diagnostic[] => {
  return [
    ...Array.flatMap(LISTING_TEXT, (text) => {
      return listingTextDiagnostics(scope, text);
    }),
    ...categoryDiagnostics(scope),
    ...capabilitiesDiagnostics(scope),
  ];
};
