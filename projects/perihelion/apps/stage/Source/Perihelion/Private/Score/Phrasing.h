#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * When the score moves and fades: how the heads a cue takes find their marks and leave them again, how one act crosses
 * into the next, and the few accents placed on the music. Each a pure function of where the show stands, so a clock the
 * programmer holds moves them as the score's own does.
 */
namespace Perihelion::Score
{
	/**
	 * Where the heads stand between their look and an answer cue.
	 */
	struct FCueTiming
	{
		/**
		 * How dark the heads the cue takes stand to find their marks, 0 to 1: all through the look before it, until the
		 * cue's own light hides that they are back on their look's level.
		 */
		double Standby = 0.0;

		/**
		 * The cue of the phrase after.
		 */
		ECueFocus Next = ECueFocus::Open;

		/**
		 * How dark that cue's heads have gone for it, 0 to 1: they go out with this cue, so no head comes back for the
		 * few beats between two cues.
		 */
		double NextStandby = 0.0;

		/**
		 * How far the rows the cue does not take have left the stage to it, 0 to 1: from two and a half beats before
		 * it, so it opens on black.
		 */
		double Clear = 0.0;

		/**
		 * How far they have moved onto the cue's position, 0 to 1: all the way, in the dark, by its first beat.
		 */
		double Aim = 0.0;

		/**
		 * The cue of the phrase before.
		 */
		ECueFocus Last = ECueFocus::Open;

		/**
		 * How far that cue's heads still stand in its position, 1 at the start of the phrase to 0 two bars in: they
		 * ease back into the look in the light.
		 */
		double LastAim = 0.0;
	};

	/**
	 * Where the score stands between two acts: the light, the colours and the pictures cross over the last bar of an
	 * act and land on the next one's first beat, and the heads that stay lit ease onto their new positions over its
	 * first two bars.
	 */
	struct FActChange
	{
		/**
		 * The act the show leaves; the one it stands in, where it crosses into none.
		 */
		int32 Leaving = 0;

		/**
		 * The act the show enters; the same one where it crosses into none.
		 */
		int32 Entering = 0;

		/**
		 * How far the light has crossed over, 0 to 1.
		 */
		double Light = 1.0;

		/**
		 * How far the positions have, 0 to 1.
		 */
		double Aim = 1.0;
	};

	/**
	 * How far a phrase's answer cue has taken over, 0 to 1, at a beat of the cue: up over its first 1.35 beats, out
	 * over its last 1.15.
	 */
	double CueLevelAt(double CueBeat);

	/**
	 * Where the heads stand between their look and the state's cue. A cue the programmer levels by hand has no beat to
	 * be marked for: its heads move with its level.
	 */
	FCueTiming CueTimingOf(const FShowState& State);

	/**
	 * Where a clock stands between two acts.
	 */
	FActChange ActChangeAt(const FShowClock& Clock);

	/**
	 * Where a show stands between two acts: an act the programmer holds plays on and crosses into none.
	 */
	FActChange ActChangeOf(const FShowState& State);

	/**
	 * How far the gap columns stand at their hit, 0 to 1: struck on the first beat of each phrase of act 3 and of its
	 * answer, held for a third of a beat and rung out over a beat and a quarter.
	 */
	double HitAt(double Beat);

	/**
	 * How much of its light the rig keeps, 0 to 1: all of it, but for the breath before the drop, where it sinks over
	 * the last bar of act 2 and comes back on the first beat of act 3.
	 */
	double BreathBeforeDrop(double Beat);
}
