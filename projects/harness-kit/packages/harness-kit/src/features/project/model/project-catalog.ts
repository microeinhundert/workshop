import { Schema } from 'effect';

import { GateEntrySchema } from '#src/features/gate/model/gate.ts';

/**
 * A text with something besides whitespace in it: a name, a branch pattern.
 */
const NonBlankSchema = Schema.String.check(Schema.isPattern(/\S/u));

/**
 * A list that, where it is written, must hold at least one non-blank text: a deploy branches list.
 */
const NonEmptyListSchema = Schema.NonEmptyArray(NonBlankSchema);

/**
 * A gates list, which must hold at least one gate where it is written: command lines or `{ name, run, exclusive?,
 * timeout? }`.
 */
const GatesListSchema = Schema.NonEmptyArray(GateEntrySchema);

/**
 * A group of projects and what its projects share: the tracker projects their issues live in (`tracker.projects`), the
 * docs space (`docs.space`), the notification channel (`notify.channel`) and the error tracker's project
 * (`errors.project`). Every field is optional.
 */
export const ProjectGroupSchema = Schema.Struct({
  docs: Schema.Struct({
    space: NonBlankSchema.annotate({
      description: "The docs space the group's documentation lives in.",
      examples: ['SHOPDOCS'],
    }),
  })
    .annotate({
      description: 'The docs the group shares; none when absent.',
    })
    .pipe(Schema.optionalKey),
  errors: Schema.Struct({
    project: NonBlankSchema.annotate({
      description: "The project of the error tracker the group's errors go to.",
      examples: ['shop-web'],
    }),
  })
    .annotate({
      description: 'The error tracker the group shares; none when absent.',
    })
    .pipe(Schema.optionalKey),
  notify: Schema.Struct({
    channel: NonBlankSchema.annotate({
      description: "The notification channel the group's notices go to.",
      examples: ['#shop-dev'],
    }),
  })
    .annotate({
      description: 'The notifications the group shares; none when absent.',
    })
    .pipe(Schema.optionalKey),
  tracker: Schema.Struct({
    projects: Schema.Array(
      NonBlankSchema.annotate({
        description: 'The key of a tracker project.',
        examples: ['SHOP'],
      }),
    ).annotate({
      description: "The tracker projects the issues of the group's projects live in.",
    }),
  })
    .annotate({
      description: 'The tracker the group shares; none when absent.',
    })
    .pipe(Schema.optionalKey),
}).annotate({
  description: "A group of projects and what they share: the tracker projects, the docs space, the notification channel and the error tracker's project.",
});

/**
 * A group of projects.
 */
export type ProjectGroup = typeof ProjectGroupSchema.Type;

/**
 * A kind of project and the defaults of its projects: `stack`, `gates` and `deploy_branches`; a `stackless` kind (a
 * tool, say) takes no stack, neither its own default nor a project's.
 */
export const ProjectKindSchema = Schema.Struct({
  deployBranches: NonEmptyListSchema.annotate({
    description: 'The branches the projects of this kind deploy from; the default of every project of the kind.',
  }).pipe(Schema.optionalKey),
  gates: GatesListSchema.annotate({
    description: 'The gates the projects of this kind run; the default of every project of the kind.',
  }).pipe(Schema.optionalKey),
  stack: NonBlankSchema.annotate({
    description: 'The stack the projects of this kind use; the default of every project of the kind.',
    examples: ['typescript'],
  }).pipe(Schema.optionalKey),
  stackless: Schema.Boolean.annotate({
    description: "Whether projects of this kind take no stack, neither the kind's nor their own, such as a tool; false when absent.",
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
  }),
  Schema.annotate({
    description: 'A kind of project and the defaults its projects share.',
  }),
);

/**
 * A kind of project.
 */
export type ProjectKind = typeof ProjectKindSchema.Type;

/**
 * A project the catalog lists: its `name`, which a repository's identity is matched against, its `group` and `kind`,
 * and what it sets itself instead of its kind's defaults.
 */
export const ProjectEntrySchema = Schema.Struct({
  deployBranches: NonEmptyListSchema.annotate({
    description: "The branches the project deploys from; its kind's when absent.",
  }).pipe(Schema.optionalKey),
  deprecated: Schema.Boolean.annotate({
    description: 'Whether the project is deprecated; false when absent.',
  }).pipe(Schema.optionalKey),
  gates: GatesListSchema.annotate({
    description: "The gates the project runs; its kind's when absent.",
  }).pipe(Schema.optionalKey),
  group: NonBlankSchema.annotate({
    description: 'The name of the group the project belongs to.',
    examples: ['shop'],
  }),
  kind: NonBlankSchema.annotate({
    description: 'The name of the kind the project is of.',
    examples: ['service'],
  }),
  name: NonBlankSchema.annotate({
    description: "The name of the project, which a repository's identity is matched against.",
    examples: ['acme/shop'],
  }),
  reviewGate: Schema.Boolean.annotate({
    description: "Whether the project's pull requests need a review before they merge; false when absent.",
  }).pipe(Schema.optionalKey),
  stack: NonBlankSchema.annotate({
    description: "The stack the project uses; its kind's when absent.",
    examples: ['typescript'],
  }).pipe(Schema.optionalKey),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
    reviewGate: 'review_gate',
  }),
  Schema.annotate({
    description: 'A project the catalog lists.',
  }),
);

/**
 * A project the catalog lists.
 */
export type ProjectEntry = typeof ProjectEntrySchema.Type;

/**
 * A project catalog, the static map a configuration holds or the JSON file it names: the declared `groups` and `kinds`,
 * the `projects`, and the names `excluded` on purpose. Wire names are snake_case, as `spec.md` §2.4 writes them. A key
 * the schema does not name is a problem, so a misspelt one does not pass unnoticed.
 */
export const ProjectCatalogSchema = Schema.Struct({
  excluded: Schema.Array(
    NonBlankSchema.annotate({
      examples: ['acme/sandbox'],
    }),
  )
    .annotate({
      description: 'The names left out of the catalog on purpose; none when absent.',
    })
    .pipe(Schema.optionalKey),
  groups: Schema.Record(Schema.String, ProjectGroupSchema).annotate({
    description: 'The groups of projects, by name.',
  }),
  kinds: Schema.Record(Schema.String, ProjectKindSchema).annotate({
    description: 'The kinds of projects, by name.',
  }),
  projects: Schema.Array(ProjectEntrySchema).annotate({
    description: 'The projects the catalog lists.',
  }),
}).annotate({
  description: 'A project catalog: its groups, kinds and projects, and the names excluded on purpose.',
});

/**
 * A decoded project catalog.
 */
export type ProjectCatalog = typeof ProjectCatalogSchema.Type;

/**
 * A project catalog as it is written.
 */
export type ProjectCatalogInput = typeof ProjectCatalogSchema.Encoded;

/**
 * Decodes a project catalog, reporting every problem at once and refusing unknown keys.
 */
export const decodeProjectCatalog = Schema.decodeUnknownResult(ProjectCatalogSchema, {
  errors: 'all',
  onExcessProperty: 'error',
});

/**
 * A resolved project, what `ProjectResolver.resolve` returns and what a project source command prints: the entry with
 * its kind's defaults and its group's fields filled in. `stack` is none for a stackless kind; the group's fields are
 * none where the group does not set them.
 */
export const ProjectSchema = Schema.Struct({
  deployBranches: Schema.Array(
    Schema.String.annotate({
      examples: ['main'],
    }),
  ).annotate({
    description: 'The branches the project deploys from.',
  }),
  deprecated: Schema.Boolean.annotate({
    description: 'Whether the project is deprecated.',
  }),
  docs: Schema.Struct({
    space: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['SHOPDOCS'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: "The docs space of the project's group; none when the group sets none.",
      }),
    ),
  }).annotate({
    description: "The docs the project's group shares.",
  }),
  errors: Schema.Struct({
    project: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['shop-web'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: "The error tracker's project of the project's group; none when the group sets none.",
      }),
    ),
  }).annotate({
    description: "The error tracker the project's group shares.",
  }),
  gates: Schema.Array(GateEntrySchema).annotate({
    description: "The gates the project runs: its own, or its kind's.",
  }),
  group: Schema.String.annotate({
    description: 'The name of the group the project belongs to.',
    examples: ['shop'],
  }),
  kind: Schema.String.annotate({
    description: 'The name of the kind the project is of.',
    examples: ['service'],
  }),
  name: Schema.String.annotate({
    description: 'The name of the project.',
    examples: ['acme/shop'],
  }),
  notify: Schema.Struct({
    channel: Schema.OptionFromOptionalNullOr(
      Schema.String.annotate({
        examples: ['#shop-dev'],
      }),
    ).pipe(
      Schema.annotateEncoded({
        description: "The notification channel of the project's group; none when the group sets none.",
      }),
    ),
  }).annotate({
    description: "The notifications the project's group shares.",
  }),
  reviewGate: Schema.Boolean.annotate({
    description: "Whether the project's pull requests need a review before they merge.",
  }),
  stack: Schema.OptionFromOptionalNullOr(
    Schema.String.annotate({
      examples: ['typescript'],
    }),
  ).pipe(
    Schema.annotateEncoded({
      description: 'The stack the project uses; none for a stackless kind.',
    }),
  ),
  tracker: Schema.Struct({
    projects: Schema.Array(
      Schema.String.annotate({
        examples: ['SHOP'],
      }),
    ).annotate({
      description: "The tracker projects the project's issues live in.",
    }),
  }).annotate({
    description: "The tracker the project's group shares.",
  }),
}).pipe(
  Schema.encodeKeys({
    deployBranches: 'deploy_branches',
    reviewGate: 'review_gate',
  }),
  Schema.annotate({
    description: "A resolved project: its entry with its kind's defaults and its group's fields filled in.",
  }),
);

/**
 * A resolved project.
 */
export type Project = typeof ProjectSchema.Type;
