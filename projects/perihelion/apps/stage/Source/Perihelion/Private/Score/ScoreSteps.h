#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "Score.h"
#include "ShowFrame.h"

/**
 * The steps `FrameFrom` builds a frame with, one part of the rig each: the module's own, for the programmer, which
 * re-derives what a held truss carries, and for the specs.
 */
namespace Perihelion::Score
{
	/**
	 * The twelve answer cues, one per phrase.
	 */
	TConstArrayView<FAnswerCue> AnswerCues();

	/**
	 * The clock at a show time; any time is taken into the 90 s loop.
	 */
	FShowClock ClockAt(double Seconds);

	/**
	 * A rail's height and tilt at a beat.
	 */
	FTrussState RailAt(double Beat, const FRail& Rail);

	/**
	 * A flown batten's height, tilt and travel at a beat.
	 */
	FTrussState FlownAt(double Beat, const FFlownBatten& Batten);

	/**
	 * How far down the wing baffles hang at a beat, 0 (rolled up) to 1.
	 */
	double BafflesDownAt(double Beat);

	/**
	 * The dimmer, 0 to 1, for a level of a head's full light in a colour: the flags make the colour's hue and the
	 * dimmer its brightness. A level the head cannot give in that colour asks for all it has. The looks, the cues
	 * and the accents all say how much light they want, and this is the one place that turns it into a dimmer, by the
	 * curve the heads dim by (`RigLights::DimmerFor`).
	 */
	double DimmerFor(double Level, const FLinearColor& Color);

	/**
	 * A head's channels for a show state, on its carrier as it hangs now (nullptr for a fixed head), with the slot its
	 * gobo wheel waits at in place of the score's, if any (`WheelsAt`).
	 */
	FFixtureState FixtureAt(const FShowState& State, const FRigFixture& Fixture, const FTrussState* Carrier, TOptional<int32> WaitingGobo = {});

	/**
	 * A laser projector's look for a show state: the act's, or the answer cue's once the cue has taken over, each faded
	 * through dark so no figure is seen to turn into another.
	 */
	FLaserState LaserAt(const FShowState& State, const FLaserProjector& Projector);

	/**
	 * What a tube of a pixel line under the roof shows in a show state (`FShowState::RoofBeat`), by its line and its
	 * place along it.
	 */
	FPixelTubeState PixelTubeAt(const FShowState& State, int32 Line, int32 Tube);

	/**
	 * What a strobe of the field under the roof plays in a show state (`FShowState::RoofBeat`).
	 */
	FStrobeState StrobeAt(const FShowState& State, int32 Strobe);

	/**
	 * `FrameFrom`'s frame but for the light of the screens (`FShowFrame::Picture`), which is black: it takes as long to
	 * measure as the rest of the frame, and pictures laid over the show's give another.
	 */
	FShowFrame RigFrom(const FShowState& State);
}
