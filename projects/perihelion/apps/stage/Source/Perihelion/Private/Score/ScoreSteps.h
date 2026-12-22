#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "Score.h"
#include "ShowFrame.h"

/** The steps `FrameFrom` builds a frame with, one part of the rig each: the module's own, for the programmer, which re-derives what a held truss carries, and for the specs. */
namespace Perihelion::Score
{
	/** The twelve answer cues, one per phrase. */
	TConstArrayView<FAnswerCue> AnswerCues();

	/** The clock at a show time; any time is taken into the 90 s loop. */
	FShowClock ClockAt(double Seconds);

	/** A rail's height and tilt at a beat. */
	FTrussState RailAt(double Beat, const FRail& Rail);

	/** A flown batten's height, tilt and travel at a beat. */
	FTrussState FlownAt(double Beat, const FFlownBatten& Batten);

	/**
	 * How far down the wing baffles hang at a beat, 0 (rolled up) to 1.
	 */
	double BafflesDownAt(double Beat);

	/** A head's channels for a show state, on its carrier as it hangs now (nullptr for a fixed head). */
	FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* Carrier);

	/**
	 * A laser projector's look for a show state: the act's, or the answer cue's once the cue has taken over, each faded through dark so no
	 * figure is seen to turn into another.
	 */
	FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector);
}
