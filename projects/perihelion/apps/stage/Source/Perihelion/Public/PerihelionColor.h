#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorValue.h"

#include "PerihelionColor.generated.h"

/**
 * A colour as a command gives one: by its own channels, or by the name of a colour preset the desk holds, which it then
 * follows. Remote Control refuses a colour that gives both.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColor : public FPerihelionColorValue
{
	GENERATED_BODY()

	/**
	 * The preset the colour follows: one that `SetColorPresets` stored, or playback's `Key` or `Accent`. Empty where
	 * the channels give the colour.
	 */
	UPROPERTY()
	FString Preset;

	/**
	 * A colour by its own channels.
	 */
	static FPerihelionColor Hard(const FLinearColor& Color)
	{
		FPerihelionColor Hard;
		Hard.Take(Color);

		return Hard;
	}

	/**
	 * A colour that follows a preset.
	 */
	static FPerihelionColor Following(const FString& Preset)
	{
		FPerihelionColor Following;
		Following.Preset = Preset;

		return Following;
	}

	/**
	 * Whether two colours are given the same, field for field.
	 */
	bool operator==(const FPerihelionColor& Other) const = default;
};
