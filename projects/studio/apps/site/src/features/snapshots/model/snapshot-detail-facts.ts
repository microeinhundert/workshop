import { LookupTable } from '@microeinhundert/effect-kit';
import type { SnapshotCamera } from '@microeinhundert/studio-image-search/shared/model/camera.ts';
import { CaptureDateEvidence } from '@microeinhundert/studio-image-search/shared/model/capture-date.ts';
import type { SnapshotDetail, SnapshotExif } from '@microeinhundert/studio-image-search/shared/model/snapshot-detail.ts';
import type { LocationEvidence, SnapshotLocation } from '@microeinhundert/studio-image-search/shared/model/snapshot-location.ts';
import type { PixelSizeSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { Array, DateTime, Function, Match, Number, Option, pipe, String } from 'effect';

import { authenticityLabel, licenceLabel, obligationsLabel, settingLabel } from '#src/features/snapshots/model/snapshot-facts.ts';
import { locationEvidenceLabel, locationPlacesLabel } from '#src/features/snapshots/model/snapshot-location-label.ts';
import { byteSizeLabel } from '#src/shared/lib/byte-size-label.ts';

/**
 * One fact of a snapshot's detail: what it is called and how it reads.
 */
export interface DetailRow {
  readonly label: string;
  readonly value: string;
}

/**
 * A titled group of the facts of a snapshot's detail.
 */
export interface DetailSection {
  readonly rows: readonly DetailRow[];
  readonly title: string;
}

/**
 * How a fact the provider does not state reads.
 */
const UNKNOWN = 'unknown';

/**
 * How a day reads: the date in UTC, where its ISO form lies. Built once, since building a formatter costs far more than
 * formatting with it.
 */
const DAY_FORMAT = new Intl.DateTimeFormat('en-US', {
  day: 'numeric',
  month: 'long',
  timeZone: 'UTC',
  year: 'numeric',
});

/**
 * How each source of a capture date reads.
 */
const CAPTURE_SOURCES = LookupTable.make<'camera' | 'description', string>({
  camera: 'Written by the camera into the file (EXIF DateTimeOriginal)',
  description: 'Stated on the photograph’s description page',
});

/**
 * What backs an upload date: it is the time the provider received the file, which no capture date ever comes from.
 */
const UPLOAD_EVIDENCE = 'Upload time of the file at the provider, never a capture date';

/**
 * A row of the detail.
 */
const row = (label: string, value: string): DetailRow => {
  return {
    label,
    value,
  };
};

/**
 * A value as the row shows it: the value itself, or that it is unknown when there is none.
 */
const valueOrUnknown = (value: Option.Option<string>) => {
  return Option.getOrElse(value, Function.constant(UNKNOWN));
};

/**
 * A day as text, at the precision its ISO form states: a full date as a long date, anything shorter as it is.
 */
const dayLabel = (iso: string) => {
  return pipe(
    DateTime.make(iso),
    Option.filter(() => {
      return iso.length === 'YYYY-MM-DD'.length;
    }),
    Option.match({
      onNone: Function.constant(iso),
      onSome: (day) => {
        return DateTime.formatIntl(day, DAY_FORMAT);
      },
    }),
  );
};

/**
 * Which way an original's long side runs.
 */
export const orientationLabel = (size: typeof PixelSizeSchema.Type) => {
  return Match.value(Number.sign(size.width - size.height)).pipe(Match.when(1, Function.constant('Landscape')), Match.when(-1, Function.constant('Portrait')), Match.orElse(Function.constant('Square')));
};

/**
 * The file format a media type names: the subtype in capitals (`image/jpeg` as `JPEG`).
 */
export const formatLabel = (mediaType: string) => {
  return pipe(mediaType, String.split('/'), Array.lastNonEmpty, Option.liftPredicate(String.isNonEmpty), Option.map(String.toUpperCase), valueOrUnknown);
};

/**
 * What the capture date is: the date at its precision, that its sources disagree, or that it is unknown.
 */
export const captureDateLabel = (evidence: CaptureDateEvidence) => {
  return CaptureDateEvidence.match(evidence, {
    Conflicting: ({ dates }) => {
      return `Unclear: ${Array.join(dates, ' or ')}`;
    },
    Known: ({ date }) => {
      return dayLabel(date);
    },
    Unknown: Function.constant(UNKNOWN),
  });
};

/**
 * The capture date as a row.
 */
const captureDateRow = (evidence: CaptureDateEvidence) => {
  return row('Capture date', captureDateLabel(evidence));
};

/**
 * What backs the capture date, as a row: where its date comes from, or that its sources disagree.
 */
const captureEvidenceRow = (evidence: CaptureDateEvidence) => {
  return CaptureDateEvidence.match(evidence, {
    Conflicting: Function.constant(row('Capture evidence', 'The description and the camera state different dates')),
    Known: ({ source }) => {
      return row('Capture evidence', CAPTURE_SOURCES.get(source));
    },
    Unknown: Function.constant(row('Capture evidence', UNKNOWN)),
  });
};

/**
 * The camera as one line: its make and model, or unknown without either.
 */
export const cameraLabel = (camera: SnapshotCamera) => {
  const name = pipe(Array.getSomes([Option.fromUndefinedOr(camera.make), Option.fromUndefinedOr(camera.model)]), Array.join(' '));

  if (String.isEmpty(name)) {
    return UNKNOWN;
  }

  return name;
};

/**
 * The exposure as one line: aperture, shutter time, focal length and ISO speed, as far as the file states them, or
 * unknown without any.
 */
export const exposureLabel = (exif: SnapshotExif) => {
  const stated = Array.getSomes([
    Option.map(Option.fromUndefinedOr(exif.aperture), (aperture) => {
      return `ƒ/${aperture}`;
    }),
    Option.map(Option.fromUndefinedOr(exif.exposureTime), (time) => {
      return `${time} s`;
    }),
    Option.map(Option.fromUndefinedOr(exif.focalLength), (length) => {
      return `${length} mm`;
    }),
    Option.map(Option.fromUndefinedOr(exif.iso), (speed) => {
      return `ISO ${speed}`;
    }),
  ]);

  if (Array.isReadonlyArrayEmpty(stated)) {
    return UNKNOWN;
  }

  return Array.join(stated, ' · ');
};

/**
 * A size in bytes in the largest decimal unit below it, to one decimal (`5.2 MB`).
 */
const sizeLabel = (bytes: number) => {
  return byteSizeLabel(bytes, 'decimal');
};

/**
 * The size of the original on disk, or unknown while the provider states none.
 */
export const fileSizeLabel = (detail: SnapshotDetail) => {
  return pipe(Option.fromUndefinedOr(detail.download?.bytes), Option.map(sizeLabel), valueOrUnknown);
};

/**
 * The download variant as one line: the original's format and size on disk, or unknown without a download.
 */
export const downloadLabel = (detail: SnapshotDetail) => {
  return pipe(
    Option.fromUndefinedOr(detail.download),
    Option.map(({ bytes }) => {
      return pipe(
        Option.fromUndefinedOr(bytes),
        Option.match({
          onNone: Function.constant(''),
          onSome: (size) => {
            return ` · ${sizeLabel(size)}`;
          },
        }),
      );
    }),
    Option.map((size) => {
      return `Original ${formatLabel(detail.original.mediaType)}${size}`;
    }),
    valueOrUnknown,
  );
};

/**
 * The credit line a reuser prints: the provider's own attribution text when it gives one, else the title, the creator
 * and the licence.
 */
export const attributionLabel = (detail: SnapshotDetail) => {
  return pipe(
    Option.fromUndefinedOr(detail.attribution),
    Option.orElse(() => {
      return Option.map(Option.fromUndefinedOr(detail.creator), (creator) => {
        return `“${detail.title}” by ${creator}, ${licenceLabel(detail.licence)}`;
      });
    }),
    valueOrUnknown,
  );
};

/**
 * The capture date and the upload date, apart, each with its evidence.
 */
const datesSection = (detail: SnapshotDetail): DetailSection => {
  return {
    rows: [
      captureDateRow(detail.captureDate),
      captureEvidenceRow(detail.captureDate),
      row('Upload date', valueOrUnknown(Option.map(Option.fromUndefinedOr(detail.uploadDate), dayLabel))),
      row(
        'Upload evidence',
        Option.match(Option.fromUndefinedOr(detail.uploadDate), {
          onNone: Function.constant(UNKNOWN),
          onSome: Function.constant(UPLOAD_EVIDENCE),
        }),
      ),
    ],
    title: 'Dates',
  };
};

/**
 * The camera, its lens and the exposure the file's EXIF states, without serial numbers.
 */
const cameraSection = (detail: SnapshotDetail): DetailSection => {
  return {
    rows: [row('Camera', cameraLabel(detail.camera)), row('Lens', valueOrUnknown(Option.fromUndefinedOr(detail.exif.lens))), row('Exposure', exposureLabel(detail.exif))],
    title: 'Camera',
  };
};

/**
 * Whether an evidence class states something: anything but unknown.
 */
const isStated = (evidence: LocationEvidence) => {
  return evidence !== 'unknown';
};

/**
 * The coordinates the camera recorded, to four decimals, or unknown without any.
 */
const pointLabel = (location: SnapshotLocation) => {
  return pipe(
    Option.fromUndefinedOr(location.point),
    Option.map(({ lat, lon }) => {
      return `${Number.round(lat, 4)}, ${Number.round(lon, 4)}`;
    }),
    valueOrUnknown,
  );
};

/**
 * Where the photograph was taken: its country and place, the evidence class that supports them and the coordinates
 * when it has them, each unknown while nothing supports it, and whether it was taken indoors or outdoors.
 */
const locationSection = (detail: SnapshotDetail): DetailSection => {
  const { location } = detail;

  return {
    rows: [
      row('Location', valueOrUnknown(Option.liftPredicate(locationPlacesLabel(location), String.isNonEmpty))),
      row('Location evidence', valueOrUnknown(Option.liftPredicate(location.evidence, isStated).pipe(Option.map(locationEvidenceLabel)))),
      row('Coordinates', pointLabel(location)),
      row('Setting', valueOrUnknown(settingLabel(detail.setting))),
    ],
    title: 'Location',
  };
};

/**
 * Who made the photograph and on what terms it may be reused.
 */
const rightsSection = (detail: SnapshotDetail): DetailSection => {
  return {
    rows: [
      row('Creator', valueOrUnknown(Option.fromUndefinedOr(detail.creator))),
      row('Licence', licenceLabel(detail.licence)),
      row('Conditions', obligationsLabel(detail.licence.kind)),
      row('Attribution', attributionLabel(detail)),
      row('Restrictions', Array.isReadonlyArrayEmpty(detail.restrictions) ? 'none stated' : Array.join(detail.restrictions, ', ')),
    ],
    title: 'Rights',
  };
};

/**
 * How far the photograph can be taken as unprocessed, with the reasons that explain it.
 */
const authenticitySection = (detail: SnapshotDetail): DetailSection => {
  const { reasons, status } = detail.authenticity;

  return {
    rows: [
      row('Assessment', authenticityLabel(status)),
      ...Array.map(reasons, (reason) => {
        return row('Reason', reason);
      }),
    ],
    title: 'Authenticity',
  };
};

/**
 * Every fact of a snapshot's detail beyond its key facts, in sections, each missing fact reading unknown.
 */
export const detailSections = (detail: SnapshotDetail): readonly DetailSection[] => {
  return [datesSection(detail), cameraSection(detail), locationSection(detail), rightsSection(detail), authenticitySection(detail)];
};
