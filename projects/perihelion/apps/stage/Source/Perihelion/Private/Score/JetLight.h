#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How the score lights the CO2 jets. Snow throws light forward, so a plume shows by a beam from upstage: two heads of
 * the rear truss, 13 m above and behind it, shoot through each one toward the audience while it blasts. They find their
 * marks in the dark under the drop's last cue and stand on them through the finale, out of its looks and cues.
 */
namespace Perihelion::Score
{
	/**
	 * What a head does for the jet it lights.
	 */
	struct FJetLight
	{
		/**
		 * How far the head is given to its jet, 0 (it plays its look and its cues) to 1: its position and its light go
		 * over together.
		 */
		double Share = 0.0;

		/**
		 * The level it lights the plume at now, 0 to 1 of its full output.
		 */
		double Level = 0.0;

		/**
		 * The middle of the plume, metres in the stage plan.
		 */
		FVector Middle = FVector::ZeroVector;
	};

	/**
	 * Whether a head is one of those that light the jets.
	 */
	bool LightsAJet(const FRigFixture& Fixture);

	/**
	 * What a head does for its jet at a moment of the show; nothing for a head that lights none.
	 */
	FJetLight JetLightAt(const FShowState& State, const FRigFixture& Fixture);
}
