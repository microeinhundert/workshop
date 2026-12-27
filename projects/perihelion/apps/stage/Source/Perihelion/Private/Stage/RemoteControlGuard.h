#pragma once

#include "Containers/ArrayView.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"
#include "HttpResultCallback.h"
#include "HttpServerRequest.h"
#include "Misc/Optional.h"
#include "Templates/UniquePtr.h"

class FJsonObject;
class UFunction;
struct FHttpServerResponse;

namespace Perihelion
{
	struct FStoredPresets;
}

/**
 * What Remote Control lets through to the stage, decided before the engine reads a request: a request preprocessor on
 * Remote Control's router, which every HTTP request, every request a WebSocket `http` message wraps and every entry of
 * a batch passes. It answers 403 with `{"errorMessage": "<why>", "field": "<path>"}` (`field` only where one field is
 * refused) to:
 *
 * - every route but `/remote/info`, `/remote/object/call` and `/remote/object/property`, and the CORS preflight of
 *   those (the engine's origin check answers that one);
 * - a property request that writes (sends `propertyValue`, asks for `WRITE_ACCESS` or `WRITE_TRANSACTION_ACCESS`, or
 *   resets to the default), and a read of anything but the stage actor's own state (a property it declares read-only:
 *   `Seconds`, `View`, `ControlSource`), named one at a time;
 * - a call of anything but one of the stage actor's own functions on the stage actor;
 * - a call whose parameters hold a field the function does not take, an optional field as a bare value, a value of the
 *   wrong kind, an enumerator the enum does not name, a fraction for an integer, a number that is not finite, or a
 *   number outside the range `CommandRanges` declares for its field, a preset the desk does not hold, a `SetFixtures`
 *   entry whose index lies past its group's last head, and a stack of the screens with no layer, too many, two of one
 *   name or more to draw than the stage has time for. The answer names the field by its path:
 *   `Command.Fixtures[3].Parameters.Pan`.
 *
 * At its start it also empties the engine's own list of functions any client may call
 * (`URemoteControlSettings::AllowedRemoteFunctionCalls`, filled in its constructor with functions of `AActor` and
 * `USceneComponent` such as `K2_DestroyActor`), so the project's list (`Config/DefaultRemoteControl.ini`) is the only
 * one, and it unbinds the WebSocket messages that reach objects without the router (`object.call`,
 * `preset.property.modify`, the presets' and actors' subscriptions, the editor's transactions).
 */
namespace Perihelion::RemoteControlGuard
{
	/**
	 * Why a request may not go on.
	 */
	struct FRefusal
	{
		/**
		 * The reason as the answer gives it; it starts with the path of the field where one is refused.
		 */
		FString Message;

		/**
		 * The path of the field refused (`Command.Fixtures[3].Parameters.Pan`); none where the request is refused as a
		 * whole.
		 */
		TOptional<FString> Field;
	};

	/**
	 * Why a request to a route of Remote Control may not go on, none where it may; the body is the request's JSON text,
	 * decoded as the engine decodes it.
	 */
	TOptional<FRefusal> RefusalOf(FStringView Route, EHttpServerRequestVerbs Verb, FStringView Body);

	/**
	 * Why the parameters of a call of a function of the stage actor may not reach it, naming the field; none where they
	 * may. A colour and a use of the screens may name the presets the desk holds. In a command of the screens an empty
	 * list, an empty name and a number or a truth value a field starts with count as left out, so what the stage
	 * reports of the screens, which writes every field, is taken as it is.
	 */
	TOptional<FRefusal> RefusalOf(const UFunction& Function, const FJsonObject& Given, const FStoredPresets& Presets);

	/**
	 * The body of the 403 a refusal answers with: Remote Control's own `errorMessage`, and `field` where the refusal
	 * names one.
	 */
	FString BodyOf(const FRefusal& Refusal);

	/**
	 * The answer to a refused request: 403 with `BodyOf`'s body and, where the request's origin is one the engine's
	 * origin check lets through (none, or the allowed origin), the CORS headers the engine's own answers carry, so a
	 * page of the allowed origin reads why it was refused and a page of another origin reads nothing.
	 */
	TUniquePtr<FHttpServerResponse> AnswerOf(const FRefusal& Refusal, const FHttpServerRequest& Request);

	/**
	 * Answers a request the guard refuses, and lets every other one go on to the engine: whether it answered. Remote
	 * Control asks it before it reads a request, so nothing of a refused command reaches the stage.
	 */
	bool Preprocess(const FHttpServerRequest& Request, const FHttpResultCallback& OnComplete);

	/**
	 * Starts guarding Remote Control, where its web module serves.
	 */
	void Start();

	/**
	 * Stops guarding Remote Control.
	 */
	void Stop();
}
