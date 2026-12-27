#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#include "PerihelionStage.h"
#include "Stage/DrawingMessage.h"
#include "Stage/DrawingQueue.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/ScreenLimits.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How a client stores drawings over HTTP and over WebSocket, with no server between: each gets the same answer, once
 * the drawings are built.
 */
BEGIN_DEFINE_SPEC(FDrawingCallsSpec, "Perihelion.ScreenDrawingCalls", EAutomationTestFlags_ApplicationContextMask | EAutomationTestFlags::ProductFilter)

private:
/**
 * An answer: its status and its body.
 */
using FGiven = TPair<int32, FString>;

/**
 * The world of the stage.
 */
UWorld* World = nullptr;

/**
 * The stage, which has not begun to play.
 */
APerihelionStage* Stage = nullptr;

/**
 * The body of a call of a function of the stage, its parameters as JSON.
 */
FString CallOf(const TCHAR* const Function, const FString& Parameters) const
{
	return FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"%s\", \"parameters\": %s}"), *Stage->GetPathName(), Function, *Parameters);
}

/**
 * The parameters that store one drawing, its text written as JSON writes it.
 */
static FString Storing(const FString& Name, const FString& Svg)
{
	return FString::Printf(TEXT("{\"Command\": {\"Drawings\": [{\"Name\": \"%s\", \"Svg\": \"%s\"}]}}"), *Name, *Svg);
}

/**
 * An SVG of one line, as JSON writes it.
 */
static constexpr const TCHAR* Line = TEXT("<svg viewBox='0 0 8 8'><path id='mark' stroke='red' d='M1 1H7'/></svg>");

/**
 * Sends a body over HTTP and has the answer written into `Answers`; false where the engine would go on with it. A
 * wrapped one comes as a WebSocket `http` message hands it on.
 */
static bool SendHttp(const FString& Body, TArray<FGiven>& Answers, const bool bIsWrapped = false, const TCHAR* const Type = TEXT("application/json"))
{
	FHttpServerRequest Request;
	Request.RelativePath = FHttpPath(TEXT("/remote/object/call"));
	Request.Verb = EHttpServerRequestVerbs::VERB_PUT;
	Request.Headers.Add(TEXT("Content-Type"), {Type});

	if (bIsWrapped)
	{
		Request.Headers.Add(TEXT("UE-Wrapped-Request"), {});
		Request.Body.Append(reinterpret_cast<const uint8*>(*Body), Body.Len() * static_cast<int32>(sizeof(TCHAR)));
	}
	else
	{
		const FTCHARToUTF8 Text(*Body, Body.Len());
		Request.Body.Append(reinterpret_cast<const uint8*>(Text.Get()), Text.Length());
	}

	return Perihelion::RemoteControlGuard::Preprocess(Request, [&Answers](TUniquePtr<FHttpServerResponse>&& Response) {
		const FUTF8ToTCHAR Text(reinterpret_cast<const ANSICHAR*>(Response->Body.GetData()), Response->Body.Num());
		Answers.Emplace(static_cast<int32>(Response->Code), FString::ConstructFromPtrSize(Text.Get(), Text.Length()));
	});
}

/**
 * Sends a body as the stage's own message, numbered 7, and has the answers' texts written into `Answers`.
 */
static void SendMessage(const FString& Body, TArray<FString>& Answers, const TCHAR* const Verb = TEXT("PUT"))
{
	const FString Parameters = FString::Printf(TEXT("{\"RequestId\": 7, \"URL\": \"/remote/object/call\", \"Verb\": \"%s\", \"Body\": %s}"), Verb, *Body);
	Perihelion::FDrawingMessage::Receive(FGuid(1, 2, 3, 4), Parameters, [&Answers](const FGuid& Client, const TArray<uint8>& Answer) {
		const FUTF8ToTCHAR Text(reinterpret_cast<const ANSICHAR*>(Answer.GetData()), Answer.Num());
		Answers.Add((Client == FGuid(1, 2, 3, 4) ? FString() : FString(TEXT("another client: "))) + FString::ConstructFromPtrSize(Text.Get(), Text.Length()));
	});
}

/**
 * Waits for the drawings that are being built and lets a frame pass.
 */
void Finish() const
{
	Stage->DrawingQueue()->Wait();
	Stage->Tick(0.0f);
}

/**
 * The names of the drawings the stage says it holds.
 */
FString Stored() const
{
	TArray<FString> Names;

	for (const FPerihelionScreenDrawingState& Drawing : Stage->GetState().ScreenDrawings)
	{
		Names.Add(Drawing.Name);
	}

	return FString::Join(Names, TEXT(", "));
}

END_DEFINE_SPEC(FDrawingCallsSpec)

void FDrawingCallsSpec::Define()
{
	using namespace Perihelion;

	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("DrawingCallsSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("are answered once the drawing is stored, with the forecast and without the command"), [this]() {
		TArray<FGiven> Http;
		TArray<FString> Messages;
		TestTrue(TEXT("The engine does not go on with the request"), SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Http));
		SendMessage(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Wave"), Line)), Messages);
		TestEqual(TEXT("Nothing is answered yet over HTTP"), Http.Num(), 0);
		TestEqual(TEXT("Nor over WebSocket"), Messages.Num(), 0);
		TestEqual(TEXT("Nothing is stored yet"), Stored(), FString());
		Finish();

		if (TestEqual(TEXT("Answers over HTTP"), Http.Num(), 1) && TestEqual(TEXT("Answers over WebSocket"), Messages.Num(), 1))
		{
			TestEqual(TEXT("The status"), Http[0].Key, 200);
			TestEqual(TEXT("The body"), Http[0].Value, FString(TEXT("{\"ReturnValue\":{\"FlashForecast\":\"NoneHeldBack\"}}")));
			TestEqual(TEXT("The message's answer"), Messages[0], FString(TEXT("{\"RequestId\":7,\"ResponseCode\":200,\"ResponseBody\":{\"ReturnValue\":{\"FlashForecast\":\"NoneHeldBack\"}}}")));
		}

		TestEqual(TEXT("Both are stored"), Stored(), FString(TEXT("Logo, Wave")));
	});

	It(TEXT("are refused alike over HTTP and over WebSocket"), [this]() {
		const FString Many = FString::Printf(TEXT("{\"Command\": {\"Drawings\": [%s]}}"), *FString::JoinBy(TArray<int32>{0, 1, 2, 3, 4}, TEXT(", "), [](const int32 Entry) {
			return FString::Printf(TEXT("{\"Name\": \"A%d\", \"Svg\": \"<svg/>\"}"), Entry);
		}));
		const FString Bodies[] = {
			TEXT("[1]"),
			TEXT("{\"objectPath\": \"/Game/Other.Other\", \"functionName\": \"SetScreenDrawings\"}"),
			CallOf(TEXT("K2_DestroyActor"), TEXT("{}")),
			CallOf(TEXT("SetScreenDrawings"), TEXT("4")),
			CallOf(TEXT("SetScreenDrawings"), TEXT("{}")),
			CallOf(TEXT("SetScreenDrawings"), TEXT("{\"Command\": {\"Drawing\": []}}")),
			CallOf(TEXT("SetScreenDrawings"), Many),
			CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("1"), Line)),
			CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), FString::ChrN(SvgLimits::Characters + 1, TEXT(' ')))),
			CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), TEXT("<svg viewBox='0 0 8 8'>\\n<path stroke='red' d='M1 1Q'/></svg>"))),
		};

		for (const FString& Body : Bodies)
		{
			TArray<FGiven> Http;
			TArray<FString> Messages;
			const FString What = Body.Left(160);
			TestTrue(FString::Printf(TEXT("%s stays from the engine"), *What), SendHttp(Body, Http));
			SendMessage(Body, Messages);
			Finish();

			if (TestEqual(FString::Printf(TEXT("%s: answers over HTTP"), *What), Http.Num(), 1) && TestEqual(FString::Printf(TEXT("%s: answers over WebSocket"), *What), Messages.Num(), 1))
			{
				TestEqual(FString::Printf(TEXT("%s: the status"), *What), Http[0].Key, 403);
				TestEqual(FString::Printf(TEXT("%s: the message's answer"), *What), Messages[0], FString::Printf(TEXT("{\"RequestId\":7,\"ResponseCode\":403,\"ResponseBody\":%s}"), *Http[0].Value));
			}
		}

		TestEqual(TEXT("Nothing is stored"), Stored(), FString());
	});

	It(TEXT("are refused before they are read where the body is longer than any command"), [this]() {
		TArray<FGiven> Http;
		TArray<FString> Messages;
		const FString Body = FString::ChrN(RemoteControlGuard::MostCharacters + 1, TEXT(' '));
		SendHttp(Body, Http);
		SendMessage(Body, Messages);

		if (TestEqual(TEXT("Answers over HTTP"), Http.Num(), 1) && TestEqual(TEXT("Answers over WebSocket"), Messages.Num(), 1))
		{
			TestEqual(TEXT("The status"), Http[0].Key, 403);
			TestTrue(TEXT("The body"), Http[0].Value.Contains(TEXT("the stage takes 4194304 at most")));
			TestTrue(TEXT("The message's answer, with its number"), Messages[0].StartsWith(TEXT("{\"RequestId\":7,\"ResponseCode\":403,")) && Messages[0].Contains(TEXT("the stage takes 4194304 at most")));
		}
	});

	It(TEXT("are refused in an http message, which names the stage's own, and that one refuses every other call"), [this]() {
		TArray<FGiven> Wrapped;
		SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Wrapped, true);

		if (TestEqual(TEXT("It is answered at once"), Wrapped.Num(), 1))
		{
			TestEqual(TEXT("The status"), Wrapped[0].Key, 403);
			TestTrue(FString::Printf(TEXT("%s names the message"), *Wrapped[0].Value), Wrapped[0].Value.Contains(FDrawingMessage::Name));
		}

		TArray<FString> Messages;
		SendMessage(CallOf(TEXT("GetState"), TEXT("{}")), Messages);
		SendMessage(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Messages, TEXT("GET"));

		if (TestEqual(TEXT("Both are answered at once"), Messages.Num(), 2))
		{
			TestTrue(FString::Printf(TEXT("%s refuses another call"), *Messages[0]), Messages[0].Contains(TEXT("\"ResponseCode\":403")) && Messages[0].Contains(TEXT("http message")));
			TestTrue(FString::Printf(TEXT("%s refuses another verb"), *Messages[1]), Messages[1].Contains(TEXT("is called with PUT")));
		}

		TArray<FGiven> Plain;
		TestFalse(TEXT("The engine goes on with another call"), SendHttp(CallOf(TEXT("GetState"), TEXT("{}")), Plain));
		SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Plain, false, TEXT("text/plain"));
		TestTrue(TEXT("A body of another type is refused"), Plain.Num() == 1 && Plain[0].Key == 403);
		Finish();
		TestEqual(TEXT("Nothing is stored"), Stored(), FString());
	});

	It(TEXT("and removals work in the order they arrive"), [this]() {
		TArray<FGiven> Http;
		FPerihelionScreenDrawingRemoval Removal;
		Removal.Names = {TEXT("logo")};
		SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Http);
		Stage->RemoveScreenDrawings(Removal);
		Finish();
		TestTrue(TEXT("The store is answered as it would have been"), Http.Num() == 1 && Http[0].Key == 200);
		TestEqual(TEXT("The name is gone"), Stored(), FString());

		SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Http);
		Finish();
		Stage->RemoveScreenDrawings(Removal);
		SendHttp(CallOf(TEXT("SetScreenDrawings"), Storing(TEXT("Logo"), Line)), Http);
		Finish();
		TestEqual(TEXT("One stored after the removal stays"), Stored(), FString(TEXT("Logo")));
	});

	It(TEXT("store at once where the stage's function is called itself"), [this]() {
		FPerihelionScreenDrawings Command;
		Command.Drawings = {{TEXT("Logo"), Line}};
		Stage->SetScreenDrawings(Command);
		TestEqual(TEXT("It is stored"), Stored(), FString(TEXT("Logo")));
	});
}

#endif
