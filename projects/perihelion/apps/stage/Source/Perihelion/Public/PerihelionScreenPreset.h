#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenLayer.h"

#include "PerihelionScreenPreset.generated.h"

/**
 * A stack of layers under a name, which every use that names it shows.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenPreset
{
	GENERATED_BODY()

	/**
	 * The name: a letter, then letters, digits, spaces, `-` and `_`, 32 characters at most. Two names that differ only
	 * in their capitals are one.
	 */
	UPROPERTY()
	FString Name;

	/**
	 * The layers, the lowest first: one to four.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenLayer> Layers;

	/**
	 * Whether two presets are the same, field for field.
	 */
	bool operator==(const FPerihelionScreenPreset& Other) const = default;

	/**
	 * Whether it goes by a name.
	 */
	bool operator==(const FStringView Other) const
	{
		return Other.Equals(Name, ESearchCase::IgnoreCase);
	}
};

/**
 * Has the engine compare two presets as C++ does, which takes far less time than field by field through reflection.
 */
template <> struct TStructOpsTypeTraits<FPerihelionScreenPreset> : TStructOpsTypeTraitsBase2<FPerihelionScreenPreset>
{
	/**
	 * The operations the struct has of its own.
	 */
	enum
	{
		/**
		 * Its `operator==`.
		 */
		WithIdenticalViaEquality = true,
	};
};
