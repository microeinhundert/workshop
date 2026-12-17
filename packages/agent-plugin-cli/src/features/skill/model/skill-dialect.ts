import type { Option } from 'effect';

import type { PluginSnapshot } from '#src/features/plugin/model/plugin-snapshot.ts';
import type { Diagnostic } from '#src/shared/model/diagnostic.ts';

/**
 * How firmly a host holds a skill to the conventions of `SKILL.md`: `enforced` refuses a skill without front matter, a
 * name that is not the folder's or a missing description; `advised` loads it anyway, names the skill after its folder
 * where it declares no name, and the same findings are warnings.
 */
export type SkillConventions = 'advised' | 'enforced';

/**
 * Where a host's own rules for a skill folder look: the folder and the package it is in.
 */
export interface SkillFolderScope {
  readonly folder: string;
  readonly snapshot: PluginSnapshot;
}

/**
 * The way one host reads skills: the skill format is shared, the host decides how firmly it holds a skill to it, how
 * long a `plugin:skill` identity may be and what else a skill folder may hold.
 */
export interface SkillDialect {
  readonly conventions: SkillConventions;
  /**
   * The host's rules for the files of a skill folder beside `SKILL.md`.
   */
  readonly folderDiagnostics: (scope: SkillFolderScope) => readonly Diagnostic[];
  /**
   * The most characters of a `plugin:skill` identity, none where the host sets no limit.
   */
  readonly maxIdentity: Option.Option<number>;
}
