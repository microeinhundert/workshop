import { Option, pipe, Result, String } from 'effect';

import { ModuleScriptMissing } from '#src/features/reference/model/reference-failures.ts';

/**
 * The opening tag of the page's module script, whose module-scoped state the hook reads.
 */
const MODULE_SCRIPT = '<script type="module">';

/**
 * The closing tag of a script.
 */
const SCRIPT_END = '</script>';

/**
 * Where the module script of a page closes: the offset of the first closing tag after its opening tag, none where the
 * page has no module script or never closes it.
 */
const moduleScriptEnd = (page: string) => {
  return pipe(
    String.indexOf(page, MODULE_SCRIPT),
    Option.flatMap((start) => {
      return pipe(
        page,
        String.slice(start),
        String.indexOf(SCRIPT_END),
        Option.map((end) => {
          return start + end;
        }),
      );
    }),
  );
};

/**
 * The page with the hook appended to the end of its module script, after the module's own code, on lines of its own,
 * so the hook runs in the module's scope once the page has built its scene. Fails with `ModuleScriptMissing` where the
 * page has no closed module script.
 */
export const requirePatchedPage = (page: string, hook: string): Result.Result<string, ModuleScriptMissing> => {
  return Result.map(
    Result.fromOption(moduleScriptEnd(page), () => {
      return ModuleScriptMissing.make({
        message: `The reference page has no closed ${MODULE_SCRIPT} to append the hook to.`,
      });
    }),
    (end) => {
      return `${String.slice(page, 0, end)}\n${hook}\n${String.slice(page, end)}`;
    },
  );
};
