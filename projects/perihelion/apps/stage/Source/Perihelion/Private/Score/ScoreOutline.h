#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"

#include "Clips/ClipPlace.h"

namespace Perihelion
{
	/**
	 * A stretch of beats.
	 */
	struct FBeatSpan
	{
		/**
		 * The first beat of it.
		 */
		double Start = 0.0;

		/**
		 * The first beat after it.
		 */
		double End = 0.0;
	};

	/**
	 * A Clip as its document has it, whatever it plays.
	 */
	struct FScoreClip
	{
		/**
		 * Its ID.
		 */
		FString Id;

		/**
		 * From its start to its end.
		 */
		FBeatSpan Span;

		/**
		 * What the document says of it. One that is written as in the Score before is the same object (`FKnownClips`).
		 */
		TSharedPtr<const FJsonObject> Written;
	};

	/**
	 * A Lane as its document has it.
	 */
	struct FScoreLane
	{
		/**
		 * What it plays (`ScoreRules::PlayedBy`).
		 */
		FString Plays;

		/**
		 * Its Clips, in the order of time.
		 */
		TArray<FScoreClip> Clips;
	};

	/**
	 * Which Clips a Score has and when, and what it takes to see where another version of it differs.
	 */
	struct FScoreOutline
	{
		/**
		 * The Lanes.
		 */
		TArray<FScoreLane> Lanes;

		/**
		 * A number for the text of all that its Clips play by: the Acts and what it brings under names.
		 */
		uint64 Around = 0;

		/**
		 * The Clip at a place.
		 */
		const FScoreClip& operator[](const FClipPlace& Place) const;

		/**
		 * The beats at which another version over the same music may show something else. A Clip that changed reaches
		 * as far as it and its neighbours do, since these go over into each other, and as every Clip it plays beside,
		 * whose fades go by what is below. None where nothing differs, and every beat where more than Clips do.
		 */
		TOptional<FBeatSpan> ChangesTo(const FScoreOutline& Next) const;
	};
}
