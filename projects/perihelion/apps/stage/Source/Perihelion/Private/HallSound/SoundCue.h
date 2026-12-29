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

	/**
	 * Cues whose clips all have one sample rate, as a timeline of that rate plays them. It is made once, where cues
	 * enter the sound, and never changes: the thread that renders the sound reads it while the game thread hands it
	 * on.
	 */
	class FSoundCueSheet
	{
	public:
		/**
		 * Brings cues to a sample rate: a clip of another rate is resampled, one that several cues share once.
		 */
		FSoundCueSheet(TConstArrayView<FSoundCue> Cues, int32 SampleRate);

		/**
		 * The cues, each with a clip of the sheet's rate.
		 */
		TConstArrayView<FSoundCue> Cues() const;

		/**
		 * How many frames a second of every clip holds.
		 */
		int32 SampleRate() const;

	private:
		/**
		 * The cues.
		 */
		TArray<FSoundCue> Laid;

		/**
		 * The rate of their clips.
		 */
		int32 Rate;
	};
}
