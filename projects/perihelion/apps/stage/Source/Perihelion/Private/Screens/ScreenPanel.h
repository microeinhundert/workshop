#pragma once

#include "PerihelionScreenSurfaces.h"

namespace Perihelion
{
	/**
	 * One LED panel, by its faces: a flown batten is one with two.
	 */
	struct FScreenPanel
	{
		/**
		 * The group it is one of; never all of them.
		 */
		EPerihelionScreenSurfaces Group = EPerihelionScreenSurfaces::Wall;

		/**
		 * Where it hangs across the stage at rest, metres from the centre line, to the audience's right.
		 */
		double Across = 0.0;

		/**
		 * The bank of a flown batten, from the stage out; 0 for every other panel.
		 */
		int32 Bank = 0;

		/**
		 * Its front, by its place in `ScreenAtlas::Faces()`.
		 */
		int32 Front = 0;

		/**
		 * Its back; none for a panel that has one face.
		 */
		TOptional<int32> Back;
	};
}
