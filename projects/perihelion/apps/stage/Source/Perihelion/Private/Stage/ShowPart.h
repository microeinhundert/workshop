#pragma once

#include "CoreMinimal.h"

#include "Score/ScoreSource.h"

namespace Perihelion
{
	/**
	 * A part of the show as the desk plays it: a score for as long as a track lasts, or over and over without one. A
	 * show to several tracks has a part for each, and the moments of each are counted from its own score's first beat.
	 */
	struct FShowPart
	{
		/**
		 * The score.
		 */
		TSharedRef<const IScoreSource> Score;

		/**
		 * How long it plays, seconds; none where it begins again at its score's end.
		 */
		TOptional<double> ForSeconds;

		/**
		 * The moment its track's sound ends, seconds, to the frame of the sound: where another part
		 * follows, that one begins here. None where it ends when it has played for `ForSeconds`.
		 */
		TOptional<double> SoundEndsAt;

		/**
		 * The moment it begins at where it follows another, seconds: its sound's first, so what its
		 * score has before that is not played. None for the first part, which begins with its score.
		 */
		TOptional<double> EntersAt;

		/**
		 * The second of the whole show its own moment 0 falls on, which is never
		 * played where it is entered later. 0 for the first part.
		 */
		double StartsAt = 0.0;
	};

	/**
	 * What comes after the part that plays.
	 */
	struct FFollowing
	{
		/**
		 * How long the stage is dark between the two, seconds.
		 */
		double PauseSeconds = 0.0;

		/**
		 * The part; none as long as it is not ready, and the stage stays dark until it is.
		 */
		TOptional<FShowPart> Part;
	};
}
