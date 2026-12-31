#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * What the phasers of a head, a projector or a picture stand by at a moment.
	 */
	struct FPhaserClock
	{
		/**
		 * The beats since the first pass began: the show's, or those of the Clip the phasers are in.
		 */
		double Beat = 0.0;

		/**
		 * How many sounds of the music have stepped them on since then, where those do in place of
		 * the beats: every phaser then stands on one of its steps, whatever its beats and widths are.
		 */
		TOptional<int32> Steps;
	};
}
