#pragma once

#include "CoreMinimal.h"

/**
 * The mist in the hall's air as one block of folded fog that repeats through the hall (`StageHaze::AirTexture`), which
 * every light that crosses the air reads (`Shaders/StageHaze.ush`): clouds carried along swirls of falling size, as
 * moving air folds fog into sheets, threads and hollows.
 */
namespace Perihelion::AirVolume
{
	/**
	 * One voxel of the block.
	 */
	struct FAir
	{
		/**
		 * How dense the fog is there over the mean of the block.
		 */
		float Density = 1.0f;

		/**
		 * Which way a swirl of the air would carry what floats there, each axis from -1 to 1: the finer fog is pushed
		 * along it, so it folds anew as the two drift past each other.
		 */
		FVector3f Swirl = FVector3f::ZeroVector;
	};

	/**
	 * The block, `Size` voxels along each side, by x, then y, then z. It has no seam where it repeats, and a mean
	 * density of 1.
	 */
	TArray<FAir> Build(int32 Size);

	/**
	 * The deviation of the block's density from its mean, over that mean: how strongly the mist stands out.
	 */
	double Contrast(TConstArrayView<FAir> Air);

	/**
	 * How alike the densities of two points of the block are that lie some voxels apart, along x: 1 for the same, 0
	 * where one says nothing of the other.
	 */
	double Likeness(TConstArrayView<FAir> Air, int32 Size, int32 Apart);
}
