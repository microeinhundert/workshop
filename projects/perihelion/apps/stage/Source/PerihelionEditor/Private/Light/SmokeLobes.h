#pragma once

#include "CoreMinimal.h"

/**
 * The lobes of a cloud of smoke as one block that repeats (`StageSmoke::LobesTexture`): round domes that meet in sharp
 * creases, with smaller domes on them and smaller ones on those, as the eddies roll a jet's edge up into a cauliflower.
 */
namespace Perihelion::SmokeLobes
{
	/**
	 * How many of the largest domes lie along the block.
	 */
	inline constexpr int32 Domes = 5;

	/**
	 * The block's heights, from 0 in the deepest crease to 1 on the highest dome, `Size` voxels along each side, by x,
	 * then y, then z. It has no seam where it repeats.
	 */
	TArray<float> Build(int32 Size);
}
