#pragma once

#include "Clips/Reaction.h"

namespace Perihelion
{
	/**
	 * When a Clip plays, and how it answers the music while it does.
	 */
	struct FClipTiming
	{
		/**
		 * The beat it starts on.
		 */
		double StartBeat = 0.0;

		/**
		 * How long it is, beats.
		 */
		double LengthBeats = 0.0;

		/**
		 * How long it fades in, beats.
		 */
		double FadeInBeats = 0.0;

		/**
		 * How long it fades out, beats.
		 */
		double FadeOutBeats = 0.0;

		/**
		 * How long each fade takes to reach its pace and to come to rest again, beats (**fade-ramp**).
		 */
		double FadeRampBeats = 0.0;

		/**
		 * How far its clock has run as it starts, beats.
		 */
		double OffsetBeats = 0.0;

		/**
		 * How it answers the music.
		 */
		FReaction Reaction;
	};
}
