import { LookupTable } from '@studio/effect-kit';
import { Array, Option, pipe, Schema, String } from 'effect';

import { optionalField } from '#src/shared/lib/optional-field.ts';
import { CalendarDateSchema } from '#src/shared/model/capture-date.ts';
import type { SnapshotDetail } from '#src/shared/model/snapshot-detail.ts';
import { type SnapshotDownloadVariant, SnapshotDownloadVariantSchema } from '#src/shared/model/snapshot-download-target.ts';
import { SnapshotIdSchema, SnapshotProviderNameSchema } from '#src/shared/model/snapshot-id.ts';
import { RELEASES_NOTICE } from '#src/shared/model/snapshot-releases-notice.ts';
import { SnapshotLicenceSchema } from '#src/shared/model/snapshot.ts';

/**
 * The attribution manifest that downloads beside a photograph: what the reuse of the file must credit and where it
 * came from. It is built from exactly these fields, so it carries no credential, no EXIF (serial numbers included) and no
 * address of the provider's file: the snapshot, its provider and its page, the title, the creator when the provider
 * states one, the licence with its short name and terms, the attribution text, which variant it describes and whether
 * that file is modified, the date the rights were checked, and the notice on releases.
 */
export const SnapshotManifestSchema = Schema.Struct({
  attribution: Schema.String,
  checkedOn: CalendarDateSchema,
  creator: Schema.optionalKey(Schema.String),
  id: SnapshotIdSchema,
  licence: SnapshotLicenceSchema,
  modification: Schema.String,
  modified: Schema.Boolean,
  notice: Schema.String,
  provider: SnapshotProviderNameSchema,
  sourceUrl: Schema.String,
  title: Schema.String,
  variant: SnapshotDownloadVariantSchema,
});

/**
 * The attribution manifest of a download, as {@link SnapshotManifestSchema} decodes it.
 */
export type SnapshotManifest = typeof SnapshotManifestSchema.Type;

/**
 * What each variant says of its modification: the original is the provider's file byte for byte, the preview a smaller
 * rendering the provider made of it.
 */
const MODIFICATIONS = LookupTable.make<SnapshotDownloadVariant, string>({
  original: 'Not modified: the original file as the provider holds it, byte for byte.',
  preview: 'Modified: a smaller rendering the provider made of the original, not the original file.',
});

/**
 * The credit line made of the photograph's own facts: its title, its creator when the provider states one, and its
 * licence with the address of its terms, each when the provider gives it.
 */
const composedCredit = (detail: SnapshotDetail) => {
  return pipe(
    [
      Option.some(`“${detail.title}”`),
      Option.map(Option.fromUndefinedOr(detail.creator), (creator) => {
        return `by ${creator}`;
      }),
      Option.map(Option.fromUndefinedOr(detail.licence.name), (name) => {
        return `is licensed under ${name}`;
      }),
      Option.fromUndefinedOr(detail.licence.url),
    ],
    Array.getSomes,
    Array.join(' '),
  );
};

/**
 * The credit line of the photograph: the creator's own attribution when the provider gives one, and otherwise the line
 * its facts make.
 */
const attributionOf = (detail: SnapshotDetail) => {
  return pipe(
    Option.fromUndefinedOr(detail.attribution),
    Option.filter(String.isNonEmpty),
    Option.getOrElse(() => {
      return composedCredit(detail);
    }),
  );
};

/**
 * What the attribution manifest of a variant of a photograph says, checked on the given day.
 */
export const snapshotManifest = (detail: SnapshotDetail, variant: SnapshotDownloadVariant, checkedOn: string): SnapshotManifest => {
  return SnapshotManifestSchema.make({
    attribution: attributionOf(detail),
    checkedOn,
    ...optionalField('creator', Option.fromUndefinedOr(detail.creator)),
    id: detail.id,
    licence: detail.licence,
    modification: LookupTable.get(MODIFICATIONS, variant),
    modified: variant === 'preview',
    notice: RELEASES_NOTICE,
    provider: detail.provider,
    sourceUrl: detail.sourceUrl,
    title: detail.title,
    variant,
  });
};
