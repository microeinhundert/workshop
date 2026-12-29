import { Array, Number, Order } from 'effect';

import { misplacedGuard, missingDescription, oddConstants } from '#src/features/shaders/model/file-rules.ts';
import { oddIncludes, unevenIncludes } from '#src/features/shaders/model/include-rules.ts';
import { writableLocals } from '#src/features/shaders/model/local-rule.ts';
import { misnamedSamplers, passedParameters, plainBooleans, shortenedNames, unprefixedNames } from '#src/features/shaders/model/name-rules.ts';
import type { ShaderFault, ShaderFinding } from '#src/features/shaders/model/shader-finding.ts';
import { shaderReading, type ShaderReading, type ShaderSet, shaderSet } from '#src/features/shaders/model/shader-reading.ts';
import { crowdedBlocks } from '#src/features/shaders/model/spacing-rule.ts';
import { bracelessBodies, nestedConditionals, otherwises, sharedDeclarations } from '#src/features/shaders/model/statement-rules.ts';
import { lateSteps, numberCasts, oddNumbers, otherWords, rawTexts } from '#src/features/shaders/model/token-rules.ts';
import { type HlslText, lineIn } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * A rule: what it finds wrong with an HLSL text, as it stands among the others of the stage.
 */
type Rule = (reading: ShaderReading, set: ShaderSet) => readonly ShaderFault[];

/**
 * The rules of a shader as a file, in the order the findings of one line are listed.
 */
const FILE_RULES: readonly Rule[] = [misplacedGuard, oddIncludes, unevenIncludes, missingDescription, oddConstants, unprefixedNames, misnamedSamplers, passedParameters];

/**
 * The rules of every HLSL text, in the order the findings of one line are listed.
 */
const TEXT_RULES: readonly Rule[] = [rawTexts, crowdedBlocks, shortenedNames, plainBooleans, sharedDeclarations, writableLocals, otherwises, bracelessBodies, nestedConditionals, oddNumbers, numberCasts, lateSteps, otherWords];

/**
 * A finding with its place among those of its text, which are found rule by rule.
 */
interface PlacedFinding {
  readonly finding: ShaderFinding;
  readonly place: number;
}

/**
 * The findings of one text by line, and those of one line by rule: the order itself
 * says so, since `Array.sort` does not promise to keep equal ones as they stood.
 */
const BY_LINE_AND_RULE = Order.combine(
  Order.mapInput(Number.Order, ({ finding }: PlacedFinding) => {
    return finding.line;
  }),
  Order.mapInput(Number.Order, ({ place }: PlacedFinding) => {
    return place;
  }),
);

/**
 * The findings of one text, found rule by rule, in the order they are listed.
 */
const listed = (findings: readonly ShaderFinding[]): readonly ShaderFinding[] => {
  const placed = Array.map(findings, (finding, place): PlacedFinding => {
    return {
      finding,
      place,
    };
  });

  return Array.map(Array.sort(placed, BY_LINE_AND_RULE), ({ finding }) => {
    return finding;
  });
};

/**
 * The rules of an HLSL text: those of a file as well where it is one.
 */
const rulesOf = ({ kind }: HlslText): readonly Rule[] => {
  if (kind !== 'file') {
    return TEXT_RULES;
  }

  return [...FILE_RULES, ...TEXT_RULES];
};

/**
 * What the rules find wrong with the HLSL of the stage, text by text, each by line and then by rule.
 */
export const shaderFindings = (texts: readonly HlslText[]): readonly ShaderFinding[] => {
  const readings = Array.map(texts, shaderReading);
  const set = shaderSet(readings);

  return Array.flatMap(readings, (reading) => {
    const { text } = reading;

    const findings = Array.flatMap(rulesOf(text), (rule) => {
      return Array.map(rule(reading, set), ({ message, rule: name, token }): ShaderFinding => {
        return {
          file: text.file,
          line: lineIn(text, token),
          message,
          rule: name,
        };
      });
    });

    return listed(findings);
  });
};
