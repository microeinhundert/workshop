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
	 * times its echoes, times three where a split, a glitch or both part its colours. An effect counts whatever its
	 * `Size` and `Amount` and at a `Wet` of 0 too, since a channel can bring it in at any moment. A `Count` that a
	 * phaser moves counts by its highest step.
	 */
	int32 PicturesOf(TConstArrayView<FPerihelionScreenLayer> Stack, TConstArrayView<FPerihelionScreenOverride> Overrides);
}
