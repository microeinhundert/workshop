#pragma once

#include "CoreMinimal.h"

#include "PerihelionPhaser.generated.h"

/**
 * How a phaser runs: a channel's walk through its steps, over and over, in time with the show's clock. A jump of the
 * transport, a pause and the rate move it with the show.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionPhaser
{
	GENERATED_BODY()

	/**
	 * How long one pass through the steps takes, beats, 0.0625 to 512.
	 */
	UPROPERTY()
	double Beats = 4.0;

	/**
	 * How far each place of the selection runs behind the clock, degrees, a pass being 360: one number for them all, or
	 * two for the first place and the last, the others spread between them. Where the two lie whole passes apart, the
	 * last place would run with the first, so the spread ends one place before it. Left out, all run together.
	 */
	UPROPERTY()
	TArray<double> Phases;

	/**
	 * Whether two run the same, field for field.
	 */
	bool operator==(const FPerihelionPhaser& Other) const = default;
};
