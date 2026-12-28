#pragma once

#include "CoreMinimal.h"

#include "HallSound/SoundClip.h"

namespace Perihelion
{
	/**
	 * When a clip is heard, on the clock of the opening.
	 */
	struct FSoundCue
	{
		/**
		 * What is heard.
		 */
		TSharedRef<const FSoundClip> Clip;

		/**
		 * The moment it starts at, seconds since the opening began.
		 */
		double Seconds = 0.0;

		/**
		 * How loud it is, a multiple of the clip's own level.
		 */
		float Gain = 1.0f;
	};
}
