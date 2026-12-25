#pragma once

#include "CoreMinimal.h"

#include "PerihelionChannel.h"

#include "PerihelionRelease.generated.h"

/**
 * Which channels to release: the command of `APerihelionStage::Release`. Releasing a channel clears every value the
 * programmer holds on it, and playback takes the channel over again from the transport's moment. Values stay in the
 * programmer until they are released, however long the Director is silent.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionRelease
{
	GENERATED_BODY()

	/**
	 * The channels to release; empty releases every channel.
	 */
	UPROPERTY()
	TArray<EPerihelionChannel> Channels;
};
