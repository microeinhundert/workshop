#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenDrawing.h"

#include "PerihelionScreenDrawings.generated.h"

/**
 * Which drawings to store: the command of `APerihelionStage::SetScreenDrawings`. All of them are stored, or none where
 * one is refused. A name the desk holds already takes the new drawing, and every layer that names it shows that from
 * the next frame on. Drawings belong to no channel: they stay until they are removed. Remote Control refuses more than
 * the desk holds, 32, and a drawing with which a stack that shows it would draw more pictures a texel than one may
 * (`FPerihelionScreens`).
 *
 * The answer comes once they are built and stored, up to seconds later, and only from then on may a layer name a new
 * one. It is the function's `ReturnValue` alone, without the `Command` that the answers to other calls repeat. Over
 * WebSocket the call is sent as `stage.setScreenDrawings` in place of `http`, with the same `Parameters`. Six drawings
 * in four commands wait at most, and Remote Control refuses more until one is answered. A removal that arrives after
 * the command removes what that is still to store.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionScreenDrawings
{
	GENERATED_BODY()

	/**
	 * The drawings, one to four, each under a name of its own.
	 */
	UPROPERTY()
	TArray<FPerihelionScreenDrawing> Drawings;
};
