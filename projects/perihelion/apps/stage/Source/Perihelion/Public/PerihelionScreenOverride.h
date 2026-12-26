#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenLayerParameters.h"

#include "PerihelionScreenOverride.generated.h"

/**
 * What a use changes in one layer of what it shows: the parameters given take the place of the layer's, and those left
 * out stay as the layer has them. It adds no layer: while there is none of its name it does nothing, and works again
 * once there is.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenOverride : public FPerihelionScreenLayerParameters
{
	GENERATED_BODY()

	/**
	 * The layer's name, which no other override of the use has.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * Whether two overrides are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenOverride& Other) const = default;
};
