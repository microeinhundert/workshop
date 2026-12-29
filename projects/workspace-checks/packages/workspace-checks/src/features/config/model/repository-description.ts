// @public-surface: part of workspace-checks's public surface, so a change here updates its docs in the same change.

import { Effect, Schema } from 'effect';

import { ConsumptionPointSchema, ListedPlaceSchema, RetiredNameSchema } from '#src/features/structure/model/name-lists.ts';

/**
 * Where a repository's projects sit: the folder that holds one folder per
 * project, and the globs of the workspaces inside a project's folder.
 */
const ProjectsLayoutSchema = Schema.Struct({
  folder: Schema.NonEmptyString.annotate({
    description: 'The folder, relative to the repository root, that holds one folder per project.',
    examples: ['projects'],
  }),
  globs: Schema.Array(Schema.NonEmptyString).annotate({
    description: "The globs of the workspaces inside a project's folder, relative to it.",
    examples: [['apps/*', 'packages/*']],
  }),
});

/**
 * Where a repository's workspaces sit: the globs of the shared
 * ones, and where the projects are, if the repository has projects.
 */
export const LayoutSchema = Schema.Struct({
  projects: ProjectsLayoutSchema.annotate({
    description: "Where the projects sit and where workspaces sit inside a project's folder; a repository without projects leaves it out.",
  }).pipe(Schema.optionalKey),
  shared: Schema.Array(Schema.NonEmptyString).annotate({
    description: 'The globs of the shared workspaces, the ones outside every project, relative to the repository root.',
    examples: [['apps/*', 'packages/*']],
  }),
});

/**
 * Where a repository's workspaces sit.
 */
export type Layout = typeof LayoutSchema.Type;

/**
 * How the repository's packages are named: their scope, and the shape of a project's package names.
 */
export const NamingSchema = Schema.Struct({
  projectPackage: Schema.NonEmptyString.annotate({
    description: "The shape of the name of a project's package, of the placeholders `{scope}`, `{project}` and `{name}`; the project's main package may be named `{scope}{project}` alone.",
    examples: ['{scope}{project}-{name}'],
  }).pipe(Schema.withDecodingDefaultKey(Effect.succeed('{scope}{project}-{name}'))),
  scope: Schema.NonEmptyString.annotate({
    description: 'The scope every package name starts with, its slash included.',
    examples: ['@acme/'],
  }),
});

/**
 * How the repository's packages are named.
 */
export type Naming = typeof NamingSchema.Type;

/**
 * The glossary of a project and the map at the repository root that links every project's glossary.
 */
const GlossarySchema = Schema.Struct({
  file: Schema.NonEmptyString.annotate({
    description: "The name of a project's glossary file, in the project's folder.",
    examples: ['GLOSSARY.md'],
  }),
  map: Schema.NonEmptyString.annotate({
    description: "The path, relative to the repository root, of the map that links every project's glossary.",
    examples: ['GLOSSARY-MAP.md'],
  }),
});

/**
 * The files every project holds.
 */
export const ProjectFilesSchema = Schema.Struct({
  glossary: GlossarySchema.annotate({
    description: "A project's glossary and the map that links them; a repository without glossaries leaves it out.",
  }).pipe(Schema.optionalKey),
  required: Schema.Array(Schema.NonEmptyString)
    .annotate({
      description: "The files every project's folder holds, by name.",
      examples: [['README.md', 'AGENTS.md']],
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * The files every project holds.
 */
export type ProjectFiles = typeof ProjectFilesSchema.Type;

/**
 * The names the checks know besides the projects': where a project's name may appear outside its folder, the
 * repository's name with the places it may appear, and the retired names.
 */
export const NamesSchema = Schema.Struct({
  consumptionPoints: Schema.Array(ConsumptionPointSchema)
    .annotate({
      description: "The files outside a project's folder that may name it, because they consume it, each with the projects it names and the reason; a path that ends in `/` covers every file below that folder.",
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
  repository: Schema.Struct({
    name: Schema.String.annotate({
      description: "The repository's name, found as a word of its own in any case.",
      examples: ['acme-shop'],
    }),
    places: Schema.Array(ListedPlaceSchema).annotate({
      description: 'The files the name may appear in.',
    }),
  })
    .annotate({
      description: "The repository's name and the files it may appear in, each with the reason.",
    })
    .pipe(Schema.optionalKey),
  retired: Schema.Array(RetiredNameSchema)
    .annotate({
      description: 'The names that must not come back, each with the files and folders where it still names something real.',
    })
    .pipe(Schema.withDecodingDefaultKey(Effect.succeed([]))),
});

/**
 * The names the checks know besides the projects'.
 */
export type Names = typeof NamesSchema.Type;

/**
 * What a configuration says about the repository it checks, every field with its default: this repository's layout,
 * the files of its projects, and no name lists or naming rule.
 */
export const RepositoryDescriptionSchema = Schema.Struct({
  layout: LayoutSchema.pipe(
    Schema.withDecodingDefaultKey(
      Effect.succeed({
        projects: {
          folder: 'projects',
          globs: ['apps/*', 'packages/*'],
        },
        shared: ['apps/*', 'packages/*'],
      }),
    ),
  ),
  names: NamesSchema.pipe(Schema.withDecodingDefaultKey(Effect.succeed({}))),
  naming: NamingSchema.pipe(Schema.optionalKey),
  projectFiles: ProjectFilesSchema.pipe(
    Schema.withDecodingDefaultKey(
      Effect.succeed({
        glossary: {
          file: 'GLOSSARY.md',
          map: 'GLOSSARY-MAP.md',
        },
        required: ['README.md', 'AGENTS.md'],
      }),
    ),
  ),
});

/**
 * What a configuration says about the repository it checks, once its defaults are applied.
 */
export type RepositoryDescription = typeof RepositoryDescriptionSchema.Type;
