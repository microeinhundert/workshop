#pragma once

#include "Screens/ScreenPanels.h"

/**
 * How much the screens' content takes: the entries of its lists, and what a stack draws.
 */
namespace Perihelion::ScreenLimits
{
	/**
	 * The most layers of a stack.
	 */
	inline constexpr int32 MostLayers = 4;

	/**
	 * The most colours of a layer's palette.
	 */
	inline constexpr int32 MostStops = 5;

	/**
	 * The most effects of a layer.
	 */
	inline constexpr int32 MostEffects = 4;

	/**
	 * The most elements of its drawing a layer changes.
	 */
	inline constexpr int32 MostElements = 32;

	/**
	 * The longest `id` by which a layer names an element, characters. One that is longer cannot be named.
	 */
	inline constexpr int32 LongestElementId = 128;

	/**
	 * The most overrides of a use: some may wait for a layer that is not there.
	 */
	inline constexpr int32 MostOverrides = 16;

	/**
	 * The most pictures a texel of a stack draws (`ScreenStackCost::PicturesOf`): one layer with the most echoes
	 * and its colours parted, or four that share as many. A drawing counts for as many as it takes to draw.
	 */
	inline constexpr int32 MostPictures = 24;

	/**
	 * The most uses of a command: one for each panel.
	 */
	inline constexpr int32 MostUses = ScreenPanels::Count;

	/**
	 * The most drawings of a command.
	 */
	inline constexpr int32 MostDrawings = 4;
}
