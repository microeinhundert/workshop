#pragma once

#include "CoreMinimal.h"

#include "RigLayout.h"
#include "ShowFrame.h"

/**
 * How the score lights the audience: twice in a show, under the first cue of the opening and of the build, every second
 * head of the two flown banks nearest the stage turns on the crowd before it and washes it in its bank's colour under
 * the cue's gel for five beats. It is what a show does so that its audience sees itself, and what a broadcast's shots
 * of the crowd are lit by. The two cues take neither bank, so the heads move onto the audience in black.
 */
namespace Perihelion::Score
{
	/**
	 * What a head does for the audience.
	 */
	struct FAudienceLight
	{
		/**
		 * How far the head has left its look, 0 to 1: its light first, before it moves.
		 */
		double Away = 0.0;

		/**
		 * How far it has turned on the audience, 0 to 1.
		 */
		double Aim = 0.0;

		/**
		 * The level it lights the audience at now, 0 to 1 of its full output.
		 */
		double Level = 0.0;
	};

	/**
	 * Where a head that lights the audience points: out and down over the crowd between its batten and the next, onto
	 * the faces turned to the stage.
	 */
	FVector AudienceFocus(const FRigFixture& Fixture);

	/**
	 * What a head does for the audience at a moment of the show; nothing for a head that never lights it.
	 */
	FAudienceLight AudienceLightAt(const FShowState& State, const FRigFixture& Fixture);
}
