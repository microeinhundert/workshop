#pragma once

#include "PerihelionScreenLayer.h"
#include "PerihelionScreenOverride.h"

/**
 * What a stack of the screens costs to draw.
 */
namespace Perihelion::ScreenStackCost
{
	/**
	 * How many pictures a texel of the stack draws at most, with a use's overrides laid over it: one for each layer,
	 * times its echoes, times three where it is split. A split counts three whatever its `Size` and an echo its
	 * `Count`, each at a `Wet` of 0 too, since the shader draws them all the same. A `Count` that a phaser moves
	 * counts by its highest step.
	 */
	int32 PicturesOf(TConstArrayView<FPerihelionScreenLayer> Stack, TConstArrayView<FPerihelionScreenOverride> Overrides);
}
