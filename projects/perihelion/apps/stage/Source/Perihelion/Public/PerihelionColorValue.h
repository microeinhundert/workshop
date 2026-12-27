#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorValue.generated.h"

/**
 * A colour by its own channels, linear, each 0 to 1. A channel left out is 0.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorValue
{
	GENERATED_BODY()

	/**
	 * The red.
	 */
	UPROPERTY()
	double R = 0.0;

	/**
	 * The green.
	 */
	UPROPERTY()
	double G = 0.0;

	/**
	 * The blue.
	 */
	UPROPERTY()
	double B = 0.0;

	/**
	 * The colour as the show model holds one, opaque.
	 */
	FLinearColor Linear() const
	{
		return FLinearColor(static_cast<float>(R), static_cast<float>(G), static_cast<float>(B), 1.0f);
	}

	/**
	 * Takes the channels of a linear colour; its alpha means nothing on the stage.
	 */
	void Take(const FLinearColor& Color)
	{
		R = Color.R;
		G = Color.G;
		B = Color.B;
	}

	/**
	 * Whether two colours are the same, channel for channel.
	 */
	bool operator==(const FPerihelionColorValue& Other) const = default;
};
