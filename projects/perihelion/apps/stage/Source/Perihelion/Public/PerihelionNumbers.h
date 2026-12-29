#pragma once

#include "CoreMinimal.h"

#include "PerihelionNumberPhaser.h"

#include "PerihelionNumbers.generated.h"

/**
 * What a command sets a channel of numbers to: one value, several spread across the selection, or a phaser, and a swing
 * on top of any of them. Without a value and a phaser the channel keeps what it had. Remote Control refuses one that
 * gives both, and a number outside the channel's range.
 *
 * It is a struct and no optional of a union, since Remote Control reads neither a union nor a bare number for a struct,
 * and one value is a list of one, so there is one form to learn.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionNumbers
{
	GENERATED_BODY()

	/**
	 * The values, 32 at most: one for the whole selection, or several spread across it, the first at the first place
	 * and the last at the last.
	 */
	UPROPERTY()
	TArray<double> Values;

	/**
	 * Whether each place takes one of the values as it is, the places shared out among them in their order; otherwise
	 * the values blend into each other from the first place to the last.
	 */
	UPROPERTY()
	bool bIsStepped = false;

	/**
	 * The phaser, in place of the values.
	 */
	UPROPERTY()
	FPerihelionNumberPhaser Phaser;

	/**
	 * A phaser whose steps are added to what the channel shows without it, playback's value where nothing is
	 * programmed; the sum stays within the channel's range. It ends as a later command sets the channel without one.
	 */
	UPROPERTY()
	FPerihelionNumberPhaser Swing;

	/**
	 * One value for the whole selection.
	 */
	static FPerihelionNumbers Hard(const double Value)
	{
		FPerihelionNumbers Hard;
		Hard.Values.Add(Value);

		return Hard;
	}

	/**
	 * Whether two give the same, field for field.
	 */
	bool operator==(const FPerihelionNumbers& Other) const = default;
};
