#pragma once

#include <atomic>

#include "Stage/Playback.h"
#include "Stage/Programmer.h"

namespace Perihelion
{
	/**
	 * The light of the held pictures over the show's steps to come, as they run on if no command changes them, over
	 * the show's own pictures as they stand when it is made; the opening's hit and the Clips of a Score alone play
	 * on beneath them. It draws a step once, however many looks ahead ask for it, so a look that another overtakes
	 * leaves what it drew to that one. It has copies of all it reads, so any thread may ask, one at a time.
	 */
	class FPicturesAhead : public FNoncopyable
	{
	public:
		/**
		 * Takes the pictures a programmer holds over what plays, and the moment and the rate the show runs on from and
		 * at. Where the opening's hit rings on there, the show's own pictures stand as they are once it has rung out.
		 */
		FPicturesAhead(FProgrammer InProgrammer, FPlayback InPlayback, FShowMoment InFrom, double InRate);

		/**
		 * Whether it serves a look ahead from a step: one that lies no further on than one look reaches, since
		 * the show's own pictures move on, and one from the show's first steps only where the hit rings there
		 * for both or for neither. A show that loops comes back to these steps, and without the hit.
		 */
		bool Serves(int32 Step, bool bDoesHitRing) const;

		/**
		 * The light of the LED panels at a step, for a look that ends
		 * with another, or none once the look has been overtaken.
		 */
		TOptional<FPanelsLight> At(int32 Step, int32 Last, const std::atomic<bool>& bIsOvertaken);

	private:
		/**
		 * Draws the light of a step.
		 */
		FPanelsLight LightAt(int32 Step) const;

		/**
		 * The programmer that holds the pictures.
		 */
		const FProgrammer Programmer;

		/**
		 * What plays beneath them.
		 */
		const FPlayback Playback;

		/**
		 * The moment the show runs on from.
		 */
		const FShowMoment From;

		/**
		 * The step after which it begins.
		 */
		const int32 First;

		/**
		 * The rate the show runs at.
		 */
		const double Rate;

		/**
		 * The state whose own pictures the held ones lie over.
		 */
		const FShowState State;

		/**
		 * The light at a beat; made with the first step asked for, since that takes as long as drawing one.
		 */
		FProgrammer::FPictureAt PictureAt;

		/**
		 * The light drawn so far at each step after the first.
		 */
		TArray<TOptional<FPanelsLight>> Drawn;
	};
}
