import { Array, Function, Number, Option, pipe, Result, String } from 'effect';

import type { GeoCircle } from '#src/shared/model/geography/geo-circle.ts';

/**
 * What Flickr's search takes of the finder's words: the free text, the tags to match any of, and the box to search in.
 */
export interface FlickrWords {
  readonly bbox: Option.Option<string>;
  readonly tags: readonly string[];
  readonly text: string;
}

/**
 * The `nearcoord:<radius>km,<lat>,<lon>` term of a chosen place.
 */
const NEARCOORD = /\bnearcoord:(\d+(?:\.\d+)?)km,(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/u;

/**
 * The scene's synonyms: one parenthesised group of quoted phrases OR-ed.
 */
const SYNONYM_GROUP = /\(("[^"]+"(?: OR "[^"]+")*)\)/u;

/**
 * Everything of a phrase that is no letter or digit (the quotes included): Flickr matches a tag by its letters and
 * digits alone.
 */
const NOT_TAG_CHARACTERS = /[^\p{L}\p{N}]/gu;

/**
 * Kilometres in a degree of latitude.
 */
const KM_PER_DEGREE = 111.32;

/**
 * The smallest cosine of a latitude the box's longitude span divides by, which keeps a box near a pole finite.
 */
const MIN_COSINE = 0.01;

/**
 * Decimals a box edge keeps: about 10 metres.
 */
const EDGE_DECIMALS = 4;

/**
 * The number a capture group of a match holds.
 */
const numberAt = (match: RegExpMatchArray, index: number) => {
  return Option.flatMap(Array.get(match, index), Number.parse);
};

/**
 * The circle a `nearcoord:` term names, when the words hold one.
 */
const circleOf = (query: string): Option.Option<GeoCircle> => {
  return pipe(
    query,
    String.match(NEARCOORD),
    Option.flatMap((match) => {
      return Option.all({
        lat: numberAt(match, 2),
        lon: numberAt(match, 3),
        radiusKm: numberAt(match, 1),
      });
    }),
  );
};

/**
 * Flickr's `bbox` (`min_lon,min_lat,max_lon,max_lat`) of the square that covers a circle.
 */
const bboxOf = (circle: GeoCircle) => {
  const latitudes = circle.radiusKm / KM_PER_DEGREE;
  const longitudes = latitudes / Number.max(Math.cos((circle.lat * Math.PI) / 180), MIN_COSINE);

  return pipe(
    [circle.lon - longitudes, circle.lat - latitudes, circle.lon + longitudes, circle.lat + latitudes],
    Array.map((edge) => {
      return `${Number.round(edge, EDGE_DECIMALS)}`;
    }),
    Array.join(','),
  );
};

/**
 * The tags of the scene's synonym group: each phrase's letters and digits, since Flickr tags carry no spaces.
 */
const tagsOf = (query: string) => {
  return pipe(
    query,
    String.match(SYNONYM_GROUP),
    Option.flatMap(Array.get(1)),
    Option.map(String.split(' OR ')),
    Option.map(
      Array.filterMap((phrase) => {
        return pipe(phrase, String.replaceAll(NOT_TAG_CHARACTERS, ''), String.toLowerCase, Result.liftPredicate(String.isNonEmpty, Function.constVoid));
      }),
    ),
    Option.getOrElse(Array.empty<string>),
  );
};

/**
 * The words of a search for Flickr, which reads no CirrusSearch syntax: the `nearcoord:` term becomes the `bbox` that
 * covers its circle, the scene's OR-ed synonyms become tags of which any may match (Flickr's text search has no OR),
 * and what remains (the place term and the free text as typed) is the text, whose words Flickr ANDs.
 */
export const flickrWordsOf = (query: string): FlickrWords => {
  return {
    bbox: Option.map(circleOf(query), bboxOf),
    tags: tagsOf(query),
    text: pipe(query, String.replace(NEARCOORD, ''), String.replace(SYNONYM_GROUP, ''), String.replaceAll(/\s+/gu, ' '), String.trim),
  };
};
