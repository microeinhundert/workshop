#pragma once

#include "CoreMinimal.h"

#include "Crowd/CrowdLayout.h"

class UPerihelionCrowd;

namespace Perihelion
{
	/**
	 * The crowd as it stands on the floor through the show: who its people are, where each stands and which track moves
	 * them, one answer for the part that draws them and for what asks after them.
	 */
	struct FStandingCrowd
	{
		/**
		 * The people, the audience first and the crew of the front-of-house position after them.
		 */
		TArray<CrowdLayout::FPerson> People;

		/**
		 * The track each plays on (`CrowdMotion::Character`).
		 */
		TArray<int32> Tracks;

		/**
		 * The crowd of a cast as the layout lays it, before anybody is settled (`CrowdSettlement`).
		 */
		static FStandingCrowd Laid(const UPerihelionCrowd& Crowd);

		/**
		 * The crowd of a cast the Generator has written, everyone in the place it settled them in.
		 */
		static FStandingCrowd Of(const UPerihelionCrowd& Crowd);

		/**
		 * Where a person stands in Unreal's world, from the space of their body's mesh: turned the way they face, as
		 * tall as they are, and as broad.
		 */
		static FTransform Placement(const CrowdLayout::FPerson& Person, const UPerihelionCrowd& Crowd);
	};
}
