#pragma once

#include "CoreMinimal.h"

#include "PerihelionCountPhaser.h"

#include "PerihelionCounts.generated.h"

/**
 * What a command sets a channel of whole numbers to: one value, several shared out across the selection, or a phaser.
 * Left empty, the channel keeps what it had. Remote Control refuses one that gives both, and a number outside the
 * channel's range.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionCounts
{
	GENERATED_BODY()

	/**
	 * The values, 32 at most: one for the whole selection, or several, the places shared out among them in their order.
	 */
	UPROPERTY()
	TArray<int32> Values;

	/**
	 * The phaser, in place of the values.
	 */
	UPROPERTY()
	FPerihelionCountPhaser Phaser;

	/**
	 * One value for the whole selection.
	 */
	static FPerihelionCounts Hard(const int32 Value)
	{
		FPerihelionCounts Hard;
		Hard.Values.Add(Value);

		return Hard;
	}

	/**
	 * Whether two give the same, field for field.
	 */
	bool operator==(const FPerihelionCounts& Other) const = default;
};
