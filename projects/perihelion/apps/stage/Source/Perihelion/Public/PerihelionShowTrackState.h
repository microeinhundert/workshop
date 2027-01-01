#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowTrackState.generated.h"

/**
 * What the stage says of one track of its show. A text is empty where there is nothing to say.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowTrackState
{
	GENERATED_BODY()

	/**
	 * The ID of the track.
	 */
	UPROPERTY()
	FString Track;

	/**
	 * The ID of its music.
	 */
	UPROPERTY()
	FString Music;

	/**
	 * The ID of the score that plays over it; empty where the built-in show does.
	 */
	UPROPERTY()
	FString Score;

	/**
	 * When it starts in the show, seconds.
	 */
	UPROPERTY()
	double StartSeconds = 0.0;

	/**
	 * How long it plays, seconds.
	 */
	UPROPERTY()
	double LengthSeconds = 0.0;

	/**
	 * How long the pause after it is, seconds; 0 where the next one starts as this one ends.
	 */
	UPROPERTY()
	double PauseSeconds = 0.0;

	/**
	 * Why it could not be made ready as its turn came near, in a sentence: the show leaves it out.
	 */
	UPROPERTY()
	FString Failure;

	/**
	 * Whether two states say the same, field for field.
	 */
	bool operator==(const FPerihelionShowTrackState& Other) const = default;
};
