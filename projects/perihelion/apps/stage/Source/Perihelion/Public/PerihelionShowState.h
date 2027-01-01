#pragma once

#include "CoreMinimal.h"

#include "PerihelionShowTrackState.h"

#include "PerihelionShowState.generated.h"

/**
 * What the stage says of the tracks its show is played to (`APerihelionStage::LoadShow`,
 * `APerihelionStage::LoadTrack`). It changes with the list and from track to track, and not from moment to moment.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionShowState
{
	GENERATED_BODY()

	/**
	 * The tracks in the order they are played; empty while the built-in show plays without one.
	 */
	UPROPERTY()
	TArray<FPerihelionShowTrackState> Tracks;

	/**
	 * The track that plays, or that the pause comes after, counted from 0; none where the built-in show plays.
	 */
	UPROPERTY()
	TOptional<int32> TrackIndex;

	/**
	 * The track that comes after it, those left out that failed; none where the show ends with it.
	 */
	UPROPERTY()
	TOptional<int32> NextIndex;

	/**
	 * Whether that one is ready to be played.
	 */
	UPROPERTY()
	bool bIsNextReady = false;

	/**
	 * The track that was jumped to and is being made ready, while what plays goes on; none where none was.
	 */
	UPROPERTY()
	TOptional<int32> JumpingToIndex;

	/**
	 * Whether the lengths of a list that was asked for are being read, or its first track is being made ready.
	 */
	UPROPERTY()
	bool bIsLoading = false;

	/**
	 * Why the list that was asked for last was not taken, in a sentence; empty where it was.
	 */
	UPROPERTY()
	FString Failure;

	/**
	 * Whether two states say the same, field for field.
	 */
	bool operator==(const FPerihelionShowState& Other) const = default;
};
