#pragma once

#include "CoreMinimal.h"
#include "MeshDescription.h"

#include "Finish.h"
#include "Kernel/OriginalGeometry.h"
#include "Kernel/Tessellation.h"

namespace Perihelion
{
	/**
	 * The original's `assembly()` (line 248): merges many pieces, each with its finish, into one mesh. `Add` turns a piece about x, then y, then z and moves it, as three.js's
	 * `rotateX().rotateY().rotateZ().translate()` does; `Pad`, `Drum` and `Rod` are the original's shorthands. `Done` makes one polygon group per finish, named by `FinishName` so each maps to its
	 * material instance, and writes each vertex's finish id into the second texture coordinate's x, as the original's `finishId` attribute. The tessellation raises the segments of `Pad`, `Drum`
	 * and `Rod`; a piece given to `Add` keeps the segments it was built with.
	 */
	class FMeshAssembly
	{
	public:
		/** An empty assembly that builds its shorthands at a tessellation. */
		explicit FMeshAssembly(const FTessellation& Tessellation);

		/** Adds a piece with a finish, turned by the rotation's x, y and z angles in that order (radians) and moved to a position (metres): `add(g, k, x, y, z, rx, ry, rz)`. */
		void Add(FOriginalGeometry Piece, EFinish Finish, const FVector& Position = FVector::ZeroVector, const FVector& Rotation = FVector::ZeroVector);

		/** Adds a box of a size centred on a position, its edges rounded with a radius in the given bevel steps, or a sharp box where the radius is 0: `pad(x, y, z, a, b, c, r, k, steps)`. */
		void Pad(const FVector& Position, const FVector& Size, double Radius, EFinish Finish, int32 Steps = 2);

		/** Adds a closed cylinder along y of a radius and a height, turned about x, centred on a position: `drum(x, y, z, r, h, k, rot, seg)`. */
		void Drum(const FVector& Position, double Radius, double Height, EFinish Finish, double RotationX = 0.0, int32 Segments = 24);

		/** Adds an open cylinder of a radius from one point to another: `rod(from, to, r, k, seg)`. */
		void Rod(const FVector& From, const FVector& To, double Radius, EFinish Finish, int32 Segments = 8);

		/** Adds every piece of another assembly, turned and moved as `Add` turns and moves a piece. */
		void Append(const FMeshAssembly& Other, const FVector& Position = FVector::ZeroVector, const FVector& Rotation = FVector::ZeroVector);

		/** The merged pieces in the original's space, one group per piece with the finish's id as its material index, as the original's `done()` holds them. */
		const FOriginalGeometry& Geometry() const;

		/** The tessellation the shorthands build at. */
		const FTessellation& GetTessellation() const;

		/** The mesh description of the merged pieces in Unreal's space, one polygon group per finish used. */
		FMeshDescription Done() const;

	private:
		FTessellation Tessellation;

		FOriginalGeometry Merged;

		/** Each merged vertex's finish id, the original's `finishId` attribute. */
		TArray<uint8> FinishIds;
	};
}
