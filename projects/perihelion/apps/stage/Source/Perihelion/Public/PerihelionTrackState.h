#pragma once

#include "CoreMinimal.h"

#include "PerihelionTrackState.generated.h"

/**
 * What the stage says of the track the show is played to (`APerihelionStage::LoadTrack`). A text is empty
 * where there is nothing to say, as each is on a stage that was never asked for a track.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionTrackState
{
	GENERATED_BODY()

	/**
	 * The ID of the track the show is played to.
	 */
	UPROPERTY()
	FString Loaded;

	/**
	 * The ID of the music that was named with it.
	 */
	UPROPERTY()
	FString Music;

	/**
	 * The ID of the score that plays over it; empty while the built-in show does.
	 */
	UPROPERTY()
	FString Score;

	/**
	 * The ID of the track that is being fetched and made ready, or whose score is.
	 */
	UPROPERTY()
	FString Fetching;

	/**
	 * The ID of the score that is being fetched and made ready with it.
	 */
	UPROPERTY()
	FString FetchingScore;

	/**
	 * The ID of the track that was asked for last and could not be loaded, or whose score could not.
	 */
	UPROPERTY()
	FString Failed;

	/**
	 * The ID of the score that was asked for with it.
	 */
	UPROPERTY()
	FString FailedScore;

	/**
	 * Why it could not, in a sentence.
	 */
	UPROPERTY()
	FString Failure;

	/**
	 * Whether two states say the same, field for field.
	 */
	bool operator==(const FPerihelionTrackState& Other) const = default;
};
