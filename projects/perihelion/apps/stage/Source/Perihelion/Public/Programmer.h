#pragma once

#include "Containers/StaticArray.h"
#include "CoreMinimal.h"

#include "PerihelionFixtures.h"
#include "PerihelionLasers.h"
#include "PerihelionShowParameters.h"

namespace Perihelion
{
	/**
	 * The values the Director programmed, as a lighting desk's programmer holds them, each already clamped into its range. The show model plays the score beneath them: a held value overrides
	 * playback's, parameter by parameter, and every parameter not held is playback's.
	 */
	struct FProgrammer
	{
		/** The show's global parameters held. */
		FPerihelionShowParameters Show;

		/** Each fixture's parameters held, by id; a target held leaves pan and tilt unset, and the other way round. */
		TStaticArray<FPerihelionFixtureParameters, FixtureGroups::FixtureCount> Fixtures;

		/** Each laser bank's parameters held, by bank. */
		TStaticArray<FPerihelionLaserParameters, LaserBanks::BankCount> Lasers;
	};
}
