#pragma once

#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * A palette and the beat it applies from.
	 */
	struct FPaletteChange
	{
		/**
		 * The beat.
		 */
		double Beat = 0.0;

		/**
		 * The palette.
		 */
		FShowPalette Palette;
	};
}
