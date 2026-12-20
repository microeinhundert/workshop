#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * The built-in score: a 90 s show at 128 BPM in six acts of 32 beats, programmed on the show model. Each act has its look (focus, colour and level per group), each 16-beat phrase ends in an
 * answer cue, chases run over the rows, the rails and flown battens move, the lasers fan and the effects fire. A pure function of the show time: the same second always gives the same frame.
 */
namespace Perihelion::Score
{
	/** The tempo, beats per minute. */
	inline constexpr double Tempo = 128.0;

	/** The beats of a bar. */
	inline constexpr int32 BeatsPerBar = 4;

	/** The beats of a phrase: the act's look for 8, then the answer cue for 8. */
	inline constexpr int32 BeatsPerPhrase = 16;

	/** The beats of an act. */
	inline constexpr int32 BeatsPerAct = 32;

	/** The length of the score before it loops, seconds: 192 beats. */
	inline constexpr double LoopSeconds = 90.0;

	/** The twelve answer cues, one per phrase. */
	PERIHELION_API TConstArrayView<FAnswerCue> AnswerCues();

	/** The clock at a show time; any time is taken into the 90 s loop. */
	PERIHELION_API FShowClock ClockAt(double Seconds);

	/** The show's state at a time of the score; a solo show has the solo set's palette and no cue or effects. */
	PERIHELION_API FShowState StateAt(double Seconds, bool bIsSolo);

	/** The rig's frame for a show state, which may come from the score or from Remote Control: the looks, cues and chases of the score always apply to it. */
	PERIHELION_API FShowFrame FrameFrom(const FShowState& State);

	/** The whole frame at a time of the score: `FrameFrom(StateAt(Seconds, bIsSolo))`. */
	PERIHELION_API FShowFrame FrameAt(double Seconds, bool bIsSolo);

	/** A rail's height and tilt at a beat. */
	PERIHELION_API FTrussState RailAt(double Beat, const FRail& Rail);

	/** A flown batten's height, tilt and travel at a beat. */
	PERIHELION_API FTrussState FlownAt(double Beat, const FFlownBatten& Batten);

	/** A head's channels for a show state, on its carrier as it hangs now (nullptr for a fixed head). */
	PERIHELION_API FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* Carrier);

	/** A laser projector's look for a show state. */
	PERIHELION_API FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector);

	/** One beam of a projector's fan for its look, `Beam` from 0 to `Projector.Beams - 1`. */
	PERIHELION_API FLaserBeam LaserBeamAt(const FLaserState& Laser, const FLaserProjector& Projector, int32 Beam);
}
