#pragma once

#include "Containers/Array.h"

#include "Clips/ClipTiming.h"

namespace Perihelion
{
	/**
	 * A Clip as it stands in its Lane.
	 */
	struct FStandingClip
	{
		/**
		 * When it plays by itself.
		 */
		FClipTiming Timing;

		/**
		 * The beat it ends on: that of the next one's start where the two are one (**one-beat**).
		 */
		double EndBeat = 0.0;

		/**
		 * Whether the Clip before it plays on past its end while this one fades in (**fade-from-clip-before**).
		 */
		bool bFadesFromBefore = false;

		/**
		 * Whether it fades in at a beat it plays at.
		 */
		bool IsFadingIn(double Beat) const;

		/**
		 * How far it has faded in at a beat that it does, 0 to 1.
		 */
		double FadedIn(double Beat) const;

		/**
		 * How much its fade out leaves of it at a beat it plays at, 0 to 1.
		 */
		double LeftByFadeOut(double Beat) const;
	};

	/**
	 * When the Clips of one Lane play, whatever it is they show. The words in bold
	 * name the rules of `projects/perihelion/packages/score/SPECIFICATION.md`.
	 */
	class FLaneTimes
	{
	public:
		/**
		 * The Lane of these Clips, in the order of time, none over another.
		 */
		explicit FLaneTimes(TConstArrayView<FClipTiming> Timings);

		/**
		 * How many Clips it has.
		 */
		int32 Num() const;

		/**
		 * A Clip, by its place in the Lane.
		 */
		const FStandingClip& operator[](int32 Clip) const;

		/**
		 * The Clip that plays at a beat, by its place; none where none does (**clip-span**).
		 */
		int32 PlayingAt(double Beat) const;

		/**
		 * The first beat after all that a Clip shows: that of its end, or of
		 * the end of the next one's fade in where it plays on through that.
		 */
		double ShownUntil(int32 Clip) const;

	private:
		/**
		 * The Clips.
		 */
		TArray<FStandingClip> Clips;
	};
}
