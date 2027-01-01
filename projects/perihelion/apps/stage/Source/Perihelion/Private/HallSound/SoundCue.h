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

		/**
		 * Whether its last `FSoundTimeline::FadeSeconds` fade out, so that a clip that ends
		 * loud does not click. One that another is joined to without a gap plays to its last frame.
		 */
		bool bDoesFadeOut = false;
	};

	/**
	 * Cues whose clips all have one sample rate, as a timeline of that rate plays them. It is made once, where cues
	 * enter the sound, and never changes: the thread that renders the sound reads it while the game thread hands it on.
	 */
	class FSoundCueSheet
	{
	public:
		/**
		 * Brings cues to a sample rate: a clip of another rate is resampled, one that several cues share once.
		 */
		FSoundCueSheet(TConstArrayView<FSoundCue> Cues, int32 SampleRate);

		/**
		 * A sheet of these cues and more, laid over them: only the clips of what is added are brought to the rate, and
		 * what both sheets hold is the same in both, to the sample.
		 */
		TSharedRef<const FSoundCueSheet> With(TConstArrayView<FSoundCue> More) const;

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
		 * Adds cues, each clip brought to the rate once.
		 */
		void Add(TConstArrayView<FSoundCue> Cues);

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
