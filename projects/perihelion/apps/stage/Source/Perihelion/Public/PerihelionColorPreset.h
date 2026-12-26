#pragma once

#include "CoreMinimal.h"

#include "PerihelionColorValue.h"

#include "PerihelionColorPreset.generated.h"

/**
 * A colour under a name, which every colour that names it follows.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionColorPreset
{
	GENERATED_BODY()

	/**
	 * The name: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ only
	 * in their capitals are one.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * The colour.
	 */
	UPROPERTY()
	FPerihelionColorValue Color;

	/**
	 * Whether two presets are the same, field for field.
	 */
	bool operator==(const FPerihelionColorPreset& Other) const = default;

	/**
	 * Whether it goes by a name.
	 */
	bool operator==(const FStringView Other) const
	{
		return Other.Equals(Name, ESearchCase::IgnoreCase);
	}
};
