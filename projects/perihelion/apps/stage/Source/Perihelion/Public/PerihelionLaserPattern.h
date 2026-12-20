#pragma once

#include "CoreMinimal.h"

#include "PerihelionLaserPattern.generated.h"

/** The fan a laser projector draws, each bank of projectors in its own shape: `ELaserPattern` (`ShowFrame.h`). */
UENUM(BlueprintType)
enum class EPerihelionLaserPattern : uint8
{
	/** The low pair sways a fan of every third beam; the wing pair fans every second beam; the upper pair is dark; the gap columns' lower projectors sway a flat sheet. */
	Sway UMETA(DisplayName = "Sway"),

	/** The low pair fans its beams in pairs, alternately high and low; the upper pair fans every second beam; the wing pair is dark; the gap columns' two projectors cross their fans. */
	Comb UMETA(DisplayName = "Comb"),

	/** The low pair turns every beam round a cone; the wing pair fans two beams in three; the upper pair is dark; the gap columns' upper projectors aim in toward the centre line. */
	Tunnel UMETA(DisplayName = "Tunnel"),

	/** The low pair lays a shallow fan of two beams in six; the upper pair fans every second beam; the wing pair is dark; the gap columns stand their fans upright, one gap out from the centre at a time. */
	Ladder UMETA(DisplayName = "Ladder"),
};
