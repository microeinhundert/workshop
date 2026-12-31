#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How the score lights the performer from the front: two heads of the flown bank nearest the stage, one on either side,
 * stand on him through the whole show, a key and a weaker fill, cut to him by their blades. It is what a show does so
 * that its performer has a face before a bright wall, and what its cameras are shaded to. The light is set per act and
 * plays no part in the looks, the cues and the hits, and is out in the finale, which leaves him to his backlight.
 */
namespace Perihelion::Score
{
	/**
	 * Whether a head is one of the two that light the performer, which take no other part in the show.
	 */
	bool LightsThePerformer(const FRigFixture& Fixture);

	/**
	 * The channels of a head that lights the performer for a show state, from where it hangs
	 * now in the stage plan, metres, on a carrier tilted by so many degrees: it follows him
	 * with its zoom and its dimmer as its batten flies, so the light on him stays as it is.
	 */
	FFixtureState KeyLightAt(const FShowState& State, const FRigFixture& Fixture, const FVector& PlanPosition, double CarrierTilt);

	/**
	 * Its channels in a loaded Score, which has acts of its own and so none
	 * of the built-in score's light for them: the same through the whole show.
	 */
	FFixtureState SteadyKeyLightAt(const FRigFixture& Fixture, const FVector& PlanPosition, double CarrierTilt);
}
