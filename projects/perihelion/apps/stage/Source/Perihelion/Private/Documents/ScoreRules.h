#pragma once

#include "Containers/Set.h"
#include "Dom/JsonObject.h"
#include "Misc/Optional.h"

#include "ShowFrame.h"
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
	 * What a Lane plays, in a text: its kind and the group, the panels or the projectors it names. The rules
	 * for a Clip by itself ask no more of its Lane, so they find the same in two Lanes with one text.
	 */
	FString PlayedBy(const FJsonObject& Lane);

	/**
	 * The effect a Lane fires, by its kind; none where it plays another part of the rig.
	 */
	TOptional<EEffect> EffectOf(const FJsonObject& Lane);

	/**
	 * Why the parts of a Score of the right shape do not fit together. Of the Clips that
	 * are known to be right by themselves, only how they lie among the others is asked.
	 */
	TOptional<FRefusal> RefusalOf(const FJsonObject& Score, const TSet<const FJsonObject*>& KnownRight = {});
}
