#pragma once

#include "Templates/SharedPointer.h"

namespace Perihelion
{
	struct FSoundClip;

	/**
	 * The sound of a track in the show that is played to it.
	 */
	struct FTrackSound
	{
		/**
		 * Its samples at the rate of the output; null where there are none to hear.
		 */
		TSharedPtr<const FSoundClip> Clip;

		/**
		 * When it starts, seconds from the show's first beat: 0 but for music that
		 * begins with an upbeat, whose first bar starts a little before the sound does.
		 */
		double StartsAt = 0.0;

		/**
		 * Whether two sound the same.
		 */
		bool operator==(const FTrackSound& Other) const = default;
	};

	/**
	 * The sound of the track that comes after the one that plays.
	 */
	struct FNextSound
	{
		/**
		 * The sound.
		 */
		FTrackSound Sound;

		/**
		 * How long it is silent between the two, seconds.
		 */
		double PauseSeconds = 0.0;

		/**
		 * Whether two come the same way.
		 */
		bool operator==(const FNextSound& Other) const = default;
	};
}
