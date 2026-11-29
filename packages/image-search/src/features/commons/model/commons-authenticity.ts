import { Array, Function, Option, pipe, String } from 'effect';

import { fileMetadataText, metadataText } from '#src/features/commons/model/commons-metadata.ts';
import type { CommonsImageInfo } from '#src/features/commons/model/commons-responses.ts';
import type { AuthenticityStatus, SnapshotAuthenticity } from '#src/shared/model/authenticity.ts';
import type { SnapshotCamera } from '#src/shared/model/camera.ts';

/**
 * Categories and descriptions that say the image itself was generated: never a subject that is merely artificial
 * intelligence, since a photograph of a robot exhibit is no generated image.
 */
const AI_GENERATED =
  /\b(?:ai[- ]generated|generated (?:by|with|using) (?:an? )?(?:ai|stable diffusion|midjourney|dall-?e|firefly)|created (?:by|with|using) (?:an? )?(?:ai|stable diffusion|midjourney|dall-?e|firefly)|stable diffusion|midjourney|dall-?e|adobe firefly)\b/iu;

/**
 * Categories that name a stylized look.
 */
const STYLIZED = /\b(?:artistic|painterly|filters?|stylized|stylised|tilt[- ]shift)\b/iu;

/**
 * Categories and descriptions that name heavy processing.
 */
const HEAVILY_PROCESSED = /\b(?:hdr|tone[- ]?mapped|tone mapping|composites?|photomontages?|focus[- ]stack(?:ed|ing))\b/iu;

/**
 * Editors an EXIF `Software` field names.
 */
const EDITORS = /photoshop|lightroom|gimp|snapseed|luminar|affinity|capture one|darktable|rawtherapee|dxo|pixelmator|paint\.net|picasa|acdsee|photoscape/iu;

/**
 * The creator's own statement that the photograph is unedited.
 */
const STRAIGHT_OUT_OF_CAMERA = /\b(?:sooc|straight[- ]out[- ]of[- ](?:the[- ])?camera|unedited|not edited|no (?:post[- ]?processing|editing|edits)|without editing)\b/iu;

/**
 * The reason the creator's statement gives, whatever words it used.
 */
const CREATOR_STATEMENT = 'The creator states it is straight out of camera';

/**
 * What a file states of how its photograph was made: its categories, its description and its EXIF software.
 */
interface Statements {
  readonly camera: SnapshotCamera;
  readonly categories: readonly string[];
  readonly description: readonly string[];
  readonly software: readonly string[];
}

/**
 * The parts of a `|`-separated list, trimmed, without the empty ones.
 */
const partsOf = (text: string) => {
  return pipe(
    text,
    String.split('|'),
    Array.flatMap((part) => {
      const trimmed = String.trim(part);

      if (String.isNonEmpty(trimmed)) {
        return [trimmed];
      }

      return [];
    }),
  );
};

/**
 * The statements of a file.
 */
const statementsOf = (info: CommonsImageInfo, camera: SnapshotCamera): Statements => {
  return {
    camera,
    categories: Array.flatMap(Array.fromOption(metadataText(info, 'Categories')), partsOf),
    description: Array.fromOption(metadataText(info, 'ImageDescription')),
    software: Array.fromOption(fileMetadataText(info, 'Software')),
  };
};

/**
 * The texts that fit a pattern, as evidence strings under a label.
 */
const matches = (label: string, texts: readonly string[], pattern: RegExp) => {
  return Array.flatMap(texts, (text) => {
    if (pattern.test(text)) {
      return [`${label}: ${text}`];
    }

    return [];
  });
};

/**
 * The evidence of a pattern in the categories and in the description.
 */
const inCategoriesOrDescription = (statements: Statements, pattern: RegExp) => {
  return [...matches('Category', statements.categories, pattern), ...matches('Description', statements.description, pattern)];
};

/**
 * The creator's statement as one reason, when any category or the description makes it.
 */
const creatorStatement = (statements: Statements) => {
  if (Array.isReadonlyArrayNonEmpty(inCategoriesOrDescription(statements, STRAIGHT_OUT_OF_CAMERA))) {
    return [CREATOR_STATEMENT];
  }

  return [];
};

/**
 * The EXIF camera data as evidence: the model, led by the make unless the model already starts with it.
 */
const cameraEvidence = (statements: Statements) => {
  const { camera } = statements;
  const make = Option.getOrElse(Option.fromUndefinedOr(camera.make), Function.constant(''));
  const model = Option.getOrElse(Option.fromUndefinedOr(camera.model), Function.constant(''));

  if (String.isEmpty(make) && String.isEmpty(model)) {
    return [];
  }

  if (pipe(model, String.toLowerCase, String.startsWith(String.toLowerCase(make)))) {
    return [`EXIF camera: ${model}`];
  }

  return [`EXIF camera: ${String.trim(`${make} ${model}`)}`];
};

/**
 * A status and how the statements of a file support it: the reasons, none when they do not.
 */
interface Tier {
  readonly reasons: (statements: Statements) => readonly string[];
  readonly status: AuthenticityStatus;
}

/**
 * The statuses in the order evidence is read, the strongest first.
 */
const TIERS: readonly Tier[] = [
  {
    reasons: (statements) => {
      return inCategoriesOrDescription(statements, AI_GENERATED);
    },
    status: 'ai-generated',
  },
  {
    reasons: (statements) => {
      return matches('Category', statements.categories, STYLIZED);
    },
    status: 'stylized',
  },
  {
    reasons: (statements) => {
      return inCategoriesOrDescription(statements, HEAVILY_PROCESSED);
    },
    status: 'heavily-processed',
  },
  {
    reasons: (statements) => {
      return matches('EXIF Software', statements.software, EDITORS);
    },
    status: 'edited',
  },
  {
    reasons: creatorStatement,
    status: 'creator-declared-sooc',
  },
  {
    reasons: cameraEvidence,
    status: 'no-guarantee',
  },
];

/**
 * What a file states of how its photograph was made as an authenticity: the strongest status its statements support
 * with its reasons, or `unknown` with none.
 */
export const commonsAuthenticity = (info: CommonsImageInfo, camera: SnapshotCamera): SnapshotAuthenticity => {
  const statements = statementsOf(info, camera);

  return pipe(
    Array.map(TIERS, (tier) => {
      return {
        reasons: tier.reasons(statements),
        status: tier.status,
      };
    }),
    Array.findFirst((judged) => {
      return Array.isReadonlyArrayNonEmpty(judged.reasons);
    }),
    Option.getOrElse(
      Function.constant<SnapshotAuthenticity>({
        reasons: [],
        status: 'unknown',
      }),
    ),
  );
};
