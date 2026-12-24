#pragma once

#include "CoreMinimal.h"

#include "PerihelionStrobeParameters.h"

#include "PerihelionStrobe.generated.h"

/**
 * Which strobes to program and with what: one entry of `FPerihelionStrobes`. An index names one strobe; a row names the
 * seven across the hall in it, a column the eight along it, both the one where they cross, and none of the three the
 * whole field. Remote Control refuses an index beside a row or a column.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionStrobe
{
	GENERATED_BODY()

	/**
	 * The strobe's index, 0 to 55: row by row from the stage, each row from house left.
	 */
	UPROPERTY()
	TOptional<int32> Index;

	/**
	 * The row, 0 at the stage to 7 at the back of the hall.
	 */
	UPROPERTY()
	TOptional<int32> Row;

	/**
	 * The column, 0 at house left to 6 at house right.
	 */
	UPROPERTY()
	TOptional<int32> Column;

	/**
	 * What to program on the strobes named.
	 */
	UPROPERTY()
	FPerihelionStrobeParameters Parameters;
};
