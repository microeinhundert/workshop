#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	class FMeshAssembly;

	/** The original's truss lattice (`truss(y, z, width, x)`, lines 501–513). */
	namespace TrussLattice
	{
		/** The radius of a chord, metres. */
		inline constexpr double ChordRadius = 0.036;

		/**
		 * The segments around a chord and around a brace before the tessellation raises them: the original draws its members as screen-facing strips (`tubeBatch`), which have none, so the port
		 * picks counts that the default tessellation raises to the 16 and 12 sides of the port plan's decision 1.
		 */
		inline constexpr int32 ChordSegments = 4;
		inline constexpr int32 BraceSegments = 3;

		/**
		 * Adds a truss of a width along x, centred on the origin, as the original builds it on each side: two chords at y ±.26 per face (z ±.28), and per bay of `ceil(width)` bays a face
		 * diagonal, a top or bottom diagonal on even bays and a vertical on every third bay, with the original's radii and finishes.
		 */
		void Append(FMeshAssembly& Assembly, double Width);
	}
}
