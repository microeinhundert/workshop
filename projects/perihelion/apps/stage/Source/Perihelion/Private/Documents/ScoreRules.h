#pragma once

#include "Dom/JsonObject.h"
#include "Misc/Optional.h"

#include "Stage/Refusal.h"

/**
 * How the parts of a Score fit together, by the rules of `projects/perihelion/packages/score/SPECIFICATION.md`: the
 * order of its Clips and their fades, the groups of its Lanes, and the names. What a value may be by itself is
 * `DocumentShapes`' to say, and what only the rig of the stage can tell is `ScoreReader`'s.
 */
namespace Perihelion::ScoreRules
{
	/**
	 * How far apart two beats of a Lane are that are not one, at least (**one-beat**).
	 */
	inline constexpr double BeatTolerance = 0.002;

	/**
	 * Why something of a list that a Score brings may not be there by its name: one before it has the same, capitals
	 * aside, or it says something in vain. The presets are asked for before anything else can look them up.
	 */
	TOptional<FRefusal> RefusalOfNames(const FJsonObject& Score, const TCHAR* List);

	/**
	 * Why the parts of a Score of the right shape do not fit together.
	 */
	TOptional<FRefusal> RefusalOf(const FJsonObject& Score);
}
