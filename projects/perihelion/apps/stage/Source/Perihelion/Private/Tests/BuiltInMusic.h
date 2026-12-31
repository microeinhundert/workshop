#pragma once

#include "CoreMinimal.h"

#include "Score/Music.h"
#include "Score/ScoreSource.h"

#if WITH_DEV_AUTOMATION_TESTS

namespace Perihelion
{
	/**
	 * The built-in score's music, for the Specs of what moves to it.
	 */
	inline const FMusic& BuiltInMusic()
	{
		return Score::BuiltIn()->Music();
	}
}

#endif
