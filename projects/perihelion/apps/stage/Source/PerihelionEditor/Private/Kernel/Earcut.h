#pragma once

#include "CoreMinimal.h"

/**
 * The polygon triangulation three.js r179 uses (earcut 3, `ShapeUtils.triangulateShape`), so an extruded shape gets the original's triangles in the original's order. Polygons without holes, as
 * `FShape2d` draws them.
 */
namespace Perihelion::Earcut
{
	/** The triangles of a simple polygon, as triples of indices into its points; the points may wind either way, and a repeated last point is dropped as three.js drops it. */
	TArray<int32> Triangulate(TConstArrayView<FVector2D> Polygon);
}
