#pragma once

#include "CoreMinimal.h"

#include "PerihelionApi.generated.h"

/**
 * What the stage's Remote Control API is: what `APerihelionStage::GetApi` returns. A client reads it before it sends
 * anything, and goes on only where `Version` is the one it was built for; the WebSocket messages are the stage's own,
 * which Remote Control's `/remote/info` does not list beside its HTTP routes.
 */
USTRUCT(BlueprintType)
struct PERIHELION_API FPerihelionApi
{
	GENERATED_BODY()

	/**
	 * The API's version, `APerihelionStage::ApiVersion`: raised by every change a client would see, to a function, a
	 * command's field, an enumerator, a range, a field of the state, a readable property, a WebSocket message or the
	 * push's form, whether it adds, removes or renames.
	 */
	UPROPERTY()
	int32 Version = 0;

	/**
	 * The stage's own WebSocket messages: `stage.subscribe` and `stage.unsubscribe`.
	 */
	UPROPERTY()
	TArray<FString> WebSocketMessages;
};
