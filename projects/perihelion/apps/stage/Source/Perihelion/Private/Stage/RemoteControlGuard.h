#pragma once

#include "Containers/ArrayView.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"
#include "HttpResultCallback.h"
#include "HttpServerRequest.h"
#include "Misc/Optional.h"
#include "Templates/UniquePtr.h"
#include "Templates/ValueOrError.h"

#include "PerihelionAnswer.h"
#include "PerihelionScreenDrawings.h"
#include "Stage/DrawingQueue.h"
#include "Stage/Refusal.h"
#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenLimits.h"
#include "Svg/SvgLimits.h"

class APerihelionStage;
class FJsonObject;
class UFunction;
struct FHttpServerResponse;

namespace Perihelion
{
	struct FStoredPresets;
}

/**
 * What Remote Control lets through to the stage, decided before the engine reads a request: a
 * request preprocessor on Remote Control's router, which every HTTP request, every request a
 * WebSocket `http` message wraps and every entry of a batch passes. It answers 403 with
 * `{"errorMessage": "<why>", "field": "<path>"}` (`field` only where one field is refused) to:
 *
 * - every route but `/remote/info`, `/remote/object/call` and `/remote/object/property`,
 *   and the CORS preflight of those (the engine's origin check answers that one);
 * - a property request that writes (sends `propertyValue`, asks for `WRITE_ACCESS` or `WRITE_TRANSACTION_ACCESS`, or
 *   resets to the default), and a read of anything but the stage actor's own state (a property it declares read-only:
 *   `Seconds`, `View`, `ControlSource`), named one at a time;
 * - a call of anything but one of the stage actor's own functions on the stage actor;
 * - a call whose parameters hold a field the function does not take, an optional field as a bare
 *   value, a value of the wrong kind, an enumerator the enum does not name, a fraction for an integer,
 *   a number that is not finite, or a number outside the range `CommandRanges` declares for its field,
 *   a preset the desk does not hold, a `SetFixtures` entry whose index lies past its group's last
 *   head, and a stack of the screens with no layer, too many, two of one name or more to draw than the
 *   stage has time for. The answer names the field by its path: `Command.Fixtures[3].Parameters.Pan`;
 * - a body of more than `MostCharacters` characters, before it is read.
 *
 * It keeps one call from the engine, `SetScreenDrawings`: it has the drawings built beside the game (`FDrawingQueue`)
 * and answers once they are stored or refused, 403 with the line and the element of the SVG. An answer to a WebSocket
 * `http` message cannot wait, so there the call is refused, and `stage.setScreenDrawings` takes it (`FDrawingMessage`).
 *
 * At its start it also empties the engine's own list of functions any client may call
 * (`URemoteControlSettings::AllowedRemoteFunctionCalls`, filled in its constructor with functions of `AActor` and
 * `USceneComponent` such as `K2_DestroyActor`), so the project's list (`Config/DefaultRemoteControl.ini`) is the only
 * one, and it unbinds the WebSocket messages that reach objects without the router (`object.call`,
 * `preset.property.modify`, the presets' and actors' subscriptions, the editor's transactions).
 */
namespace Perihelion::RemoteControlGuard
{
	using Perihelion::FRefusal;

	/**
	 * The most characters of a request's body that are read: what a command's drawings
	 * can have, and three times as much again for what JSON writes round them.
	 */
	inline constexpr int32 MostCharacters = 4 * ScreenLimits::MostDrawings * SvgLimits::Characters;

	/**
	 * A command that stores drawings, which the stage answers once they are built.
	 */
	struct FStoring
	{
		/**
		 * The stage it is for.
		 */
		APerihelionStage* Stage = nullptr;

		/**
		 * The command.
		 */
		FPerihelionScreenDrawings Command;
	};

	/**
	 * What becomes of a request: it is refused, it goes on to the engine, or it stores drawings.
	 */
	using FJudgement = TValueOrError<TOptional<FStoring>, FRefusal>;

	/**
	 * What becomes of a request to a route of Remote Control; the body
	 * is the request's JSON text, decoded as the engine decodes it.
	 */
	FJudgement JudgementOf(FStringView Route, EHttpServerRequestVerbs Verb, FStringView Body);

	/**
	 * What becomes of such a request whose body is read already; null where it is no JSON object.
	 */
	FJudgement JudgementOf(FStringView Route, EHttpServerRequestVerbs Verb, const TSharedPtr<FJsonObject>& Body);

	/**
	 * Why a body of so many characters is not read at all: it is longer than any command.
	 */
	TOptional<FRefusal> RefusalOfLength(int32 Characters);

	/**
	 * Has the stage build the drawings of a command and answer it later, or says why it does not.
	 */
	TOptional<FRefusal> Take(FStoring&& Storing, FDrawingQueue::FAnswer Answer);

	/**
	 * Why a request to a route of Remote Control may not go on, none where it
	 * may; the body is the request's JSON text, decoded as the engine decodes it.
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
	 * Why drawings that were built may not be stored, as the desk is now: it has no room for them, or a stored preset
	 * or a held use that shows one would draw more with it than the stage has time for.
	 */
	TOptional<FRefusal> RefusalOf(TConstArrayView<FScreenDrawings::FBuilt> Built, const FStoredPresets& Presets);

	/**
	 * The body of the 200 that answers a command that stored drawings: the function's answer alone. The engine's own
	 * answers repeat the `Command` too, which here would send every SVG back.
	 */
	FString BodyOf(const FPerihelionAnswer& Answer);

	/**
	 * The body of the 403 a refusal answers with: Remote Control's
	 * own `errorMessage`, and `field` where the refusal names one.
	 */
	FString BodyOf(const FRefusal& Refusal);

	/**
	 * The answer to a refused request: 403 with `BodyOf`'s body and, where the request's origin is one the engine's
	 * origin check lets through (none, or the allowed origin), the CORS headers the engine's own answers carry, so a
	 * page of the allowed origin reads why it was refused and a page of another origin reads nothing.
	 */
	TUniquePtr<FHttpServerResponse> AnswerOf(const FRefusal& Refusal, const FHttpServerRequest& Request);

	/**
	 * Answers a request the guard refuses and, once they are built, one that stores drawings,
	 * and lets every other one go on to the engine: whether it answers. Remote Control asks
	 * it before it reads a request, so nothing of a refused command reaches the stage.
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
