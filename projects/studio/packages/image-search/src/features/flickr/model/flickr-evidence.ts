import { Array, Option, pipe, String } from 'effect';

import { settingFromNames } from '#src/shared/model/setting-evidence.ts';
import { resolveLocation } from '#src/shared/model/snapshot-location-resolution.ts';
import type { Snapshot } from '#src/shared/model/snapshot.ts';

/**
 * A geotag as Flickr states it: the coordinate and how accurately it was recorded (1 world to 16 street), each left out
 * when Flickr states none.
 */
export interface FlickrGeotag {
  readonly accuracy?: number;
  readonly latitude?: number;
  readonly longitude?: number;
}

/**
 * What a photograph's own words say of where it was taken: its geotag and its tags.
 */
export interface FlickrEvidenceSource {
  readonly point: FlickrGeotag;
  readonly tags: readonly string[];
}

/**
 * The finest recorded accuracy of a Flickr geotag the finder takes as the camera's coordinate: street level (16 of 16);
 * a coarser geotag marks a city or a region, not where the camera stood.
 */
const STREET_ACCURACY = 16;

/**
 * The tags of a photograph: Flickr writes them space-separated, each without spaces. They only infer.
 */
export const tagsOf = (tags: string | undefined) => {
  return pipe(Option.fromNullishOr(tags), Option.map(String.split(' ')), Option.map(Array.filter(String.isNonEmpty)), Option.getOrElse(Array.empty<string>));
};

/**
 * The camera's coordinate: the geotag, when Flickr records it at street level. A geotag at 0, 0 is none.
 */
const cameraPointOf = (geotag: FlickrGeotag) => {
  return pipe(
    Option.all({
      accuracy: Option.fromNullishOr(geotag.accuracy),
      lat: Option.fromNullishOr(geotag.latitude),
      lon: Option.fromNullishOr(geotag.longitude),
    }),
    Option.filter(({ accuracy }) => {
      return accuracy >= STREET_ACCURACY;
    }),
    Option.filter(({ lat, lon }) => {
      return lat !== 0 || lon !== 0;
    }),
    Option.map(({ lat, lon }) => {
      return {
        lat,
        lon,
      };
    }),
  );
};

/**
 * Where a photograph was taken and its setting, from its geotag (the camera's coordinate at street level) and its tags
 * (inferred only).
 */
export const evidenceOf = (source: FlickrEvidenceSource): Pick<Snapshot, 'location' | 'setting'> => {
  return {
    location: resolveLocation({
      cameraPoint: cameraPointOf(source.point),
      captureCountry: Option.none(),
      mentions: source.tags,
    }),
    setting: settingFromNames('Tag', source.tags),
  };
};
