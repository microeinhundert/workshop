#pragma once

#include "CoreMinimal.h"

#include "ShowFrame.h"

/**
 * What a capture or a measurement puts over the heads the show programs: one optical function in every head
 * (`Perihelion.RigLights.Optics`) and which rows of them shine (`Perihelion.RigLights.Groups`).
 */
namespace Perihelion::HeadShowcase
{
	/**
	 * What the console asks for.
	 */
	struct FChoice
	{
		/**
		 * The optical function, 0 for none.
		 */
		int32 Function = 0;

		/**
		 * The groups that shine, a bit each; all of them for -1.
		 */
		int32 Groups = -1;

		/**
		 * Whether two ask for the same.
		 */
		bool operator==(const FChoice& Other) const = default;
	};

	/**
	 * What the console asks for now; the show as programmed by default.
	 */
	FChoice Asked();

	/**
	 * What a head shows in a frame: what the show programs, with an optical function
	 * put over it and dark where its group's bit is not among the groups shown.
	 */
	FFixtureState StateOf(const FShowFrame& Frame, int32 Head, const FChoice& Choice);
}
