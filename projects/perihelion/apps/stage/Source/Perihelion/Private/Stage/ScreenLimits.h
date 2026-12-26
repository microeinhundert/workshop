#pragma once

#include "Screens/ScreenPanels.h"

/**
 * How many entries the lists of the screens' content take.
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
	 * The most overrides of a use: some may wait for a layer that is not there.
	 */
	inline constexpr int32 MostOverrides = 16;

	/**
	 * The most uses of a command: one for each panel.
	 */
	inline constexpr int32 MostUses = ScreenPanels::Count;
}
