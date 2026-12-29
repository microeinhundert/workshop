import { Array, Record, String } from 'effect';

import { shaderFindings } from '#src/features/shaders/model/shader-findings.ts';
import { hlslTexts } from '#src/features/sources/model/hlsl-texts.ts';

/**
 * Files by their path from the stage's folder, each with its text.
 */
type StageFiles = {
  readonly [File in string]: string;
};

/**
 * What the check finds in the HLSL of files.
 */
const findingsIn = (files: StageFiles) => {
  return shaderFindings(
    Array.flatMap(Record.toEntries(files), ([file, text]) => {
      return hlslTexts(file, text);
    }),
  );
};

/**
 * What the check finds in the HLSL of files, each as `<file>:<line> <rule>: <message>`.
 */
export const shaderReports = (files: StageFiles) => {
  return Array.map(findingsIn(files), ({ file, line, message, rule }) => {
    return `${file}:${line} ${rule}: ${message}`;
  });
};

/**
 * What the check finds in the statements of a material's HLSL, each
 * as `<line> <rule>: <message>`, its first statement on line 1.
 */
export const statementReports = (statements: string) => {
  const findings = findingsIn({
    'Source/Bar.cpp': `R"hlsl(${statements})hlsl"`,
  });

  return Array.map(findings, ({ line, message, rule }) => {
    return `${line} ${rule}: ${message}`;
  });
};

/**
 * The head of a shader in the style.
 */
const HEAD = '#pragma once\n\n/**\n * The bars.\n */\n\n';

/**
 * What the check finds in the declarations of a shader with a sound head,
 * each as `<line> <rule>: <message>`, its first declaration on line 1.
 */
export const declarationReports = (declarations: string, file = 'Shaders/StageBar.ush') => {
  const above = Array.length(String.split(HEAD, '\n')) - 1;

  const findings = findingsIn({
    [file]: `${HEAD}${declarations}\n`,
  });

  return Array.map(findings, ({ line, message, rule }) => {
    return `${line - above} ${rule}: ${message}`;
  });
};
