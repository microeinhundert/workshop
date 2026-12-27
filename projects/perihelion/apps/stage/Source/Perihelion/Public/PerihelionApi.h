#pragma once

#include "CoreMinimal.h"

#include "PerihelionApi.generated.h"

/**
 * What the stage's Remote Control API is: what `APerihelionStage::GetApi` returns. A client reads it before it sends
 * anything else.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionApi
{
	GENERATED_BODY()

	/**
	 * The API's version, `APerihelionStage::ApiVersion`: raised by every change a client would see, to a function, a
	 * command's field, an enumerator, a range, a field of the state, a readable property, a WebSocket message or the
	 * push's form, whether it adds, removes or renames. A client goes on only where it is the one the client was built
	 * for.
	 */
	UPROPERTY()
	int32 Version = 0;

	/**
	 * The stage's own WebSocket messages, `stage.subscribe`, `stage.unsubscribe` and `stage.setScreenDrawings`, which
	 * Remote Control's `/remote/info` does not list beside its HTTP routes.
	 */
	UPROPERTY()
	TArray<FString> WebSocketMessages;
};
