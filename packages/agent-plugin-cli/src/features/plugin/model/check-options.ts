import { Option, Result, Schema } from 'effect';

import type { PlatformId } from '#src/features/plugin/model/platform.ts';
import { type ValidationFailed, validationFailed } from '#src/shared/model/validation-failures.ts';

/**
 * What a plugin is checked for: installing it as a local or workspace package, or submitting it to the public
 * directory, which adds the listing and review rules.
 */
export const TargetSchema = Schema.Literals(['package', 'submission']);

/**
 * What a plugin is checked for: a local or workspace package, or a submission to the public directory.
 */
export type Target = typeof TargetSchema.Type;

/**
 * A skill that must defer to a catalog tool instead of restating its stages, named by the command's flags.
 */
export interface Catalog {
  readonly skill: string;
  readonly tool: string;
}

/**
 * How one plugin is checked.
 */
export interface CheckOptions {
  readonly catalog: Option.Option<Catalog>;
  /**
   * The platform the command's flag names, none to recognise it by the plugin's manifest.
   */
  readonly platform: Option.Option<PlatformId>;
  readonly target: Target;
}

/**
 * The catalog the command's flags name: both flags together name one, neither names none, and one alone is refused.
 */
export const requireCatalog = (skill: Option.Option<string>, tool: Option.Option<string>): Result.Result<Option.Option<Catalog>, ValidationFailed> => {
  if (Option.isSome(skill) && Option.isSome(tool)) {
    return Result.succeed(
      Option.some({
        skill: skill.value,
        tool: tool.value,
      }),
    );
  }

  if (Option.isNone(skill) && Option.isNone(tool)) {
    return Result.succeed(Option.none());
  }

  return Result.fail(validationFailed('--catalog-skill and --catalog-tool name a catalog together: give both or neither'));
};
