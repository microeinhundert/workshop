#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How the score programs one head before its channels are set: a focus direction, an intensity, a colour and a beam that covers a spot of a given radius at a given throw. The looks of the acts,
 * the answer cues and the chases each shape it in turn.
 */
namespace Perihelion::Score
{
	/** One head's programmed beam. */
	struct FBeamLook
	{
		/** Where the beam points, a unit direction of the stage plan. */
		FVector Focus = FVector::UpVector;

		/** The intensity, in the score's units: `FullIntensity` is a dimmer at full. */
		double Intensity = 0.0;

		/** The colour, linear. */
		FLinearColor Color = FLinearColor::Black;

		/** The radius of the spot the beam covers at its throw, metres. */
		double Spread = 1.0;

		/** The distance the spot is measured at, metres. */
		double Throw = 40.0;

		/** The pan the head's aim is taken nearest to, degrees, -90 to 90 (`FixtureAim::PanTiltFor`): a cue whose aims cross behind the heads names the side they cross on, so none turns round. */
		double PanHome = 0.0;
	};

	/** The intensity of a dimmer at full: the brightest moment of the score (an apron head at the crest of the Open cue's wave) sits just under it. */
	inline constexpr double FullIntensity = 3.2;

	/** The radius of a head's front lens, metres: the beam starts this wide. */
	inline constexpr double LensRadius = 0.133;

	/** Where a head hangs now, in the stage plan, metres: its carrier's height and tilt applied to its mounting position. */
	FVector PlanPositionOf(const FRigFixture& Fixture, const FTrussState* Carrier);

	/** The act's look for one head: its focus, intensity, colour and beam as the act programs its group, with the flown banks fanning out as they travel down. */
	FBeamLook ActLook(const FShowState& State, const FRigFixture& Fixture, double CarrierTravel);

	/** The phrase's answer cue over a head's look, as far as the cue has taken over. */
	FBeamLook WithAnswerCue(const FBeamLook& Look, const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition);

	/** The accents that hand the light along the rows and between the rows, which also dim the heads while the flames burn. */
	double HandOff(const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition);

	/** The circuit chase: four interleaved circuits per row, of which one or two are open and only neighbours crossfade. The shutter's opening, 0 to 1. */
	double CircuitChase(double Beat, const FRigFixture& Fixture);
}
