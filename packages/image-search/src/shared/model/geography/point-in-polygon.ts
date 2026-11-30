import { Array, Option } from 'effect';

import type { GeoPoint } from '#src/shared/model/geography/geo-point.ts';

/**
 * A ring of a boundary as flat longitude and latitude pairs (`lon, lat, lon, lat, …`), open: its last vertex joins its
 * first.
 */
export type GeoRing = readonly number[];

/**
 * One corner of a ring.
 */
interface Vertex {
  readonly lat: number;
  readonly lon: number;
}

/**
 * How many numbers one vertex takes in a ring.
 */
const VERTEX_SIZE = 2;

/**
 * Fewest vertices a ring needs to hold any area.
 */
const MIN_VERTICES = 3;

/**
 * The vertex at a place in a ring, when the ring holds both its numbers.
 */
const vertexAt = (ring: GeoRing, index: number) => {
  return Option.all({
    lat: Array.get(ring, index * VERTEX_SIZE + 1),
    lon: Array.get(ring, index * VERTEX_SIZE),
  });
};

/**
 * The vertices of a ring, in order.
 */
const verticesOf = (ring: GeoRing): readonly Vertex[] => {
  return Array.getSomes(
    Array.makeBy(Math.floor(ring.length / VERTEX_SIZE), (index) => {
      return vertexAt(ring, index);
    }),
  );
};

/**
 * Whether the horizontal ray from the point towards east crosses the edge between two vertices (the even-odd rule).
 */
const crossesEdge = (point: GeoPoint, [from, to]: readonly [Vertex, Vertex]) => {
  if (from.lat > point.lat === to.lat > point.lat) {
    return false;
  }

  return point.lon < from.lon + ((point.lat - from.lat) / (to.lat - from.lat)) * (to.lon - from.lon);
};

/**
 * Whether a point lies inside a ring, by the even-odd rule: a pure function, so a boundary stays testable without any
 * map. A ring of fewer than three vertices holds nothing.
 */
export const isPointInRing = (ring: GeoRing, point: GeoPoint) => {
  const vertices = verticesOf(ring);

  if (vertices.length < MIN_VERTICES) {
    return false;
  }

  const crossings = Array.filter(Array.zip(vertices, Array.rotate(vertices, 1)), (edge) => {
    return crossesEdge(point, edge);
  });

  return crossings.length % 2 === 1;
};
