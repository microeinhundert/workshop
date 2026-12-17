import { Array, Option, pipe, Result, type Schema, String } from 'effect';

import { HEX_COLOR } from '#src/features/chatgpt/model/brand-colors.ts';
import { requireDeclaredImage } from '#src/features/chatgpt/model/declared-asset.ts';
import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';
import { fieldOf, matching, requireString, textDiagnostics, type TextRule, type Violation } from '#src/shared/model/text-field.ts';

/**
 * Where a skill's `agents/openai.yaml` is: the package, the file and the skill folder its paths are relative to.
 */
export interface AgentScope {
  readonly file: string;
  readonly folder: string;
  readonly snapshot: PluginSnapshot;
}

/**
 * A text field of the skill's interface: its snake_case name, whether it is required, its most characters and the
 * format it must have.
 */
interface InterfaceText {
  readonly absent: TextRule['absent'];
  readonly field: string;
  readonly format: Option.Option<(text: string) => Option.Option<Violation>>;
  readonly maxLength: number;
}

/**
 * The text fields of a skill's interface.
 */
const INTERFACE_TEXTS: readonly InterfaceText[] = [
  {
    absent: 'missing',
    field: 'display_name',
    format: Option.none(),
    maxLength: 80,
  },
  {
    absent: 'missing',
    field: 'short_description',
    format: Option.none(),
    maxLength: 240,
  },
  {
    absent: 'allowed',
    field: 'default_prompt',
    format: Option.none(),
    maxLength: 512,
  },
  {
    absent: 'allowed',
    field: 'brand_color',
    format: Option.some(matching(HEX_COLOR, 'format', 'must be a six-digit hex color, such as #1ABCFE')),
    maxLength: 7,
  },
];

/**
 * The icon fields of a skill's interface.
 */
const INTERFACE_ICONS: readonly string[] = ['icon_small', 'icon_large'];

/**
 * The problems of one text field of the interface.
 */
const textFieldDiagnostics = (scope: AgentScope, iface: Schema.JsonObject, text: InterfaceText): readonly Diagnostic[] => {
  const rule: TextRule = {
    absent: text.absent,
    code: `skill_agent_${text.field}`,
    file: scope.file,
    label: `interface.${text.field}`,
    lines: 'one',
    maxLength: text.maxLength,
  };

  return Option.match(text.format, {
    onNone: () => {
      return textDiagnostics(rule, fieldOf(iface, text.field));
    },
    onSome: (format) => {
      return textDiagnostics(rule, fieldOf(iface, text.field), format);
    },
  });
};

/**
 * Requires an icon field to hold a path string that is not blank.
 */
const requireIconPath = (scope: AgentScope, field: string, value: Schema.Json): Result.Result<string, Diagnostic> => {
  return pipe(
    requireString(value, failure(`skill_agent_${field}_wrong_type`, scope.file, `interface.${field} must be a relative file path`)),
    Result.flatMap((text) => {
      if (String.isEmpty(String.trim(text))) {
        return Result.fail(failure(`skill_agent_${field}_empty`, scope.file, `interface.${field} must not be empty; name a file such as assets/icon.png`));
      }

      return Result.succeed(text);
    }),
  );
};

/**
 * The problems of one icon field: a path inside the skill to an image the host accepts.
 */
const iconDiagnostics = (scope: AgentScope, iface: Schema.JsonObject, field: string): readonly Diagnostic[] => {
  return pipe(
    fieldOf(iface, field),
    Option.map((value) => {
      return Result.flatMap(requireIconPath(scope, field, value), (path) => {
        return requireDeclaredImage(
          scope.snapshot,
          {
            base: scope.folder,
            file: scope.file,
            label: `interface.${field}`,
            rootPrefix: false,
          },
          path,
        );
      });
    }),
    Option.flatMap(Result.getFailure),
    Option.toArray,
  );
};

/**
 * Checks the `interface` mapping of a skill's `agents/openai.yaml`: its texts, colour and icons.
 */
export const interfaceDiagnostics = (scope: AgentScope, iface: Schema.JsonObject): readonly Diagnostic[] => {
  return [
    ...Array.flatMap(INTERFACE_TEXTS, (text) => {
      return textFieldDiagnostics(scope, iface, text);
    }),
    ...Array.flatMap(INTERFACE_ICONS, (field) => {
      return iconDiagnostics(scope, iface, field);
    }),
  ];
};
