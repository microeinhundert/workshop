#pragma once

#include "CoreMinimal.h"

#include "PerihelionCounts.h"
#include "PerihelionNumbers.h"
#include "PerihelionScreenEffectKind.h"

#include "PerihelionScreenEffect.generated.h"

/**
 * One effect of a layer of the screens' content. A field left out takes its kind's
 * own default (`FScreenEffectKind::Plain`). Remote Control refuses a field the
 * kind does not read. The numbers give one value or one phase, as a layer's do.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenEffect
{
	GENERATED_BODY()

	/**
	 * Which effect, which every command gives.
	 */
	UPROPERTY()
	EPerihelionScreenEffectKind Kind = EPerihelionScreenEffectKind::Pixelate;

	/**
	 * How much of it shows, 0 to 1.
	 */
	UPROPERTY()
	FPerihelionNumbers Wet;

	/**
	 * How strong it is, as its kind has it.
	 */
	UPROPERTY()
	FPerihelionNumbers Amount;

	/**
	 * In which direction it works, degrees, for a kind that has one: 0 is across, 90 is up.
	 */
	UPROPERTY()
	FPerihelionNumbers Angle;

	/**
	 * How large its forms are, as its kind has it.
	 */
	UPROPERTY()
	FPerihelionNumbers Size;

	/**
	 * How many times or in how many steps, for a kind that counts.
	 */
	UPROPERTY()
	FPerihelionCounts Count;

	/**
	 * Which of its variations, 0 to 65535, for a kind that has some.
	 */
	UPROPERTY()
	TOptional<int32> Seed;

	/**
	 * How many beats its own cycle takes, 0.25 to 4500, or 0 for one that stands still, for a kind that has one.
	 */
	UPROPERTY()
	TOptional<double> Beats;

	/**
	 * Whether two effects are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenEffect& Other) const = default;
};
