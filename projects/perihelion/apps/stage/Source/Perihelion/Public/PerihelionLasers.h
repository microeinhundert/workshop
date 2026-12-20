#pragma once

#include "CoreMinimal.h"

#include "PerihelionLasers.generated.h"

/** What a laser bank draws in the air. */
UENUM(BlueprintType)
enum class EPerihelionLaserPattern : uint8
{
	/** The bank's own fans of beams, sweeping with the beat: what playback draws outside a cue. */
	Sweep UMETA(DisplayName = "Sweep"),

	/** A flat sheet of light over the audience. */
	Sheet UMETA(DisplayName = "Sheet"),

	/** The fan split in two, its halves crossing. */
	Split UMETA(DisplayName = "Split"),

	/** The beams orbiting their projectors. */
	Orbit UMETA(DisplayName = "Orbit"),
};

namespace Perihelion::LaserBanks
{
	/** The laser banks, each a mirrored pair of projectors. */
	inline constexpr int32 BankCount = 3;
}

/**
 * The parameters the programmer holds on a laser bank, both its projectors alike. Every field is optional: a field left out keeps what the programmer held before, and a parameter the programmer never held follows
 * playback until it does. A value outside its range is clamped into it.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaserParameters
{
	GENERATED_BODY()

	/** The output, 0 (dark) to 1 (full). */
	UPROPERTY()
	TOptional<double> Dimmer;

	/** The colour, linear RGB, each channel 0 to 1; alpha is ignored. */
	UPROPERTY()
	TOptional<FLinearColor> Color;

	/** What the bank draws. */
	UPROPERTY()
	TOptional<EPerihelionLaserPattern> Pattern;
};

/** Which laser bank to program and with what: one entry of `FPerihelionLasers`. */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLaser
{
	GENERATED_BODY()

	/** The bank, 0 to 2; outside that range the entry is skipped. */
	UPROPERTY()
	int32 Bank = 0;

	/** What to program on it. */
	UPROPERTY()
	FPerihelionLaserParameters Parameters;
};

/** What to program on some or all laser banks: the command of `APerihelionStage::SetLasers`. Entries apply in order, so a later entry wins where two name the same bank. */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionLasers
{
	GENERATED_BODY()

	/** The entries. */
	UPROPERTY()
	TArray<FPerihelionLaser> Lasers;
};
