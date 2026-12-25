#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorPhaser.h"

#include "PerihelionColors.generated.h"

/**
 * What a command sets a channel of colour to: one colour, several spread across the selection, or a phaser. Left empty,
 * the channel keeps what it had. Colours blend channel by channel. Remote Control refuses one that gives both.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColors
{
	GENERATED_BODY()

	/**
	 * The colours, 32 at most: one for the whole selection, or several spread across it, the first at the first place
	 * and the last at the last.
	 */
	UPROPERTY()
	TArray<FPerihelionColor> Values;

	/**
	 * Whether each place takes one of the values as it is, the places shared out among them in their order; otherwise
	 * the values blend into each other from the first place to the last.
	 */
	UPROPERTY()
	bool bIsStepped = false;

	/**
	 * The phaser, in place of the colours.
	 */
	UPROPERTY()
	FPerihelionColorPhaser Phaser;

	/**
	 * One colour for the whole selection.
	 */
	static FPerihelionColors Hard(const FPerihelionColor& Color)
	{
		FPerihelionColors Hard;
		Hard.Values.Add(Color);

		return Hard;
	}
};
