import { Array, Option, pipe, String } from 'effect';

import type { Catalog } from '#src/features/plugin/model/check-options.ts';
import { hasEntry, type PluginSnapshot, textAt } from '#src/features/plugin/model/plugin-snapshot.ts';
import { type Diagnostic, failure } from '#src/shared/model/diagnostic.ts';

/**
 * Where the catalog skill is looked for: the package and its skills folder.
 */
export interface CatalogScope {
  readonly catalog: Catalog;
  readonly folder: string;
  readonly snapshot: PluginSnapshot;
}

/**
 * A numbered list item that opens with bold text, the shape of a stage list.
 */
const STAGE_LIST_ITEM = /^\d+\. \*\*/mu;

/**
 * The problems of a catalog skill's `SKILL.md`: it must name the catalog tool and leave the stages to it.
 */
const manifestDiagnostics = (catalog: Catalog, file: string, text: string): readonly Diagnostic[] => {
  if (!pipe(text, String.includes(catalog.tool))) {
    return [failure('catalog_tool_missing', file, `must defer to the catalog tool ${catalog.tool}`)];
  }

  if (STAGE_LIST_ITEM.test(text)) {
    return [failure('catalog_stage_list', file, `must not restate the numbered stage list that ${catalog.tool} serves`)];
  }

  return [];
};

/**
 * Checks the skill `--catalog-skill` names: it exists and its `SKILL.md` defers to the `--catalog-tool` tool. A
 * `SKILL.md` that cannot be read is left to the skill rules.
 */
export const catalogDiagnostics = (scope: CatalogScope): readonly Diagnostic[] => {
  const folder = `${scope.folder}/${scope.catalog.skill}`;

  if (!hasEntry(scope.snapshot, folder)) {
    return [failure('catalog_skill_missing', scope.folder, `--catalog-skill names no skill: ${scope.catalog.skill}`)];
  }

  const file = `${folder}/SKILL.md`;

  return Option.match(textAt(scope.snapshot, file), {
    onNone: Array.empty<Diagnostic>,
    onSome: (text) => {
      return manifestDiagnostics(scope.catalog, file, text);
    },
  });
};
