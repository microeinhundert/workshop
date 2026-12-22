#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * How finely a model follows its shapes: what a camera can resolve of it, and how much ray tracing may bound in one
	 * triangle.
	 */
	struct FPlanModelDetail
	{
		/**
		 * The farthest a modelled surface lies from the shape it stands for, metres: a round piece gets the sides, a
		 * curve the samples and a rounded edge the faces that keep within it. It is the size of a pixel where the
		 * closest View frames the model at its full zoom, so no camera tells the facets from the curve.
		 */
		double Tolerance = 0.0;

		/**
		 * The radius every edge of a block is rounded to at least, metres: no real edge is a razor, and a rounded one
		 * catches a highlight.
		 */
		double LeastEdgeRadius = 0.0;

		/**
		 * The longest facet along a rod, metres. Ray tracing bounds each triangle in a box along the mesh's axes, and a
		 * facet running the whole length of a diagonal rod has a box as large as the rod's own, which every ray
		 * crossing it must test: a roof brace's uncut diagonals cost Lumen 6 ms a frame on the M2 Max.
		 */
		double SegmentLength = 0.0;
	};
}
