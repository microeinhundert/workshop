#pragma once

#include "Clips/EffectClip.h"
#include "Score/Music.h"
#include "ShowFrame.h"

namespace Perihelion
{
	/**
	 * What the Clips of a Score fire, at the tempos of its music. The words in bold
	 * name the rules of `projects/perihelion/packages/score/SPECIFICATION.md`.
	 */
	class FEffectLanes
	{
	public:
		/**
		 * The Clips over their music.
		 */
		FEffectLanes(const FEffectClips& Clips, const FMusic& Music);

		/**
		 * The effects at a second of the show, which a beat of its music falls on: each as the last Clip fired it that
		 * has started (**effect-span**), and as `EffectCues::Unfired` has it before the first.
		 */
		FEffectsState At(double Seconds) const;

		/**
		 * The Clip whose flames burn or burnt last at a moment; none before the first.
		 */
		TOptional<FClipPlace> FlamesOf(double Seconds) const;

	private:
		/**
		 * A firing in seconds.
		 */
		struct FShot
		{
			/**
			 * The Clip.
			 */
			FEffectClip Clip;

			/**
			 * When it fires, seconds of the show.
			 */
			double StartSeconds = 0.0;

			/**
			 * How long it lasts, seconds.
			 */
			double LengthSeconds = 0.0;
		};

		/**
		 * The last of some firings that has begun at a second; null before the first.
		 */
		static const FShot* LastOf(const TArray<FShot>& Fired, double Seconds);

		/**
		 * The firings, by `EEffect`, each in the order of time.
		 */
		TStaticArray<TArray<FShot>, static_cast<int32>(EEffect::Count)> Shots;

		/**
		 * Those of the jets that each jet is in (**jets-apart**).
		 */
		TStaticArray<TArray<FShot>, JetCount> Blasts;
	};
}
