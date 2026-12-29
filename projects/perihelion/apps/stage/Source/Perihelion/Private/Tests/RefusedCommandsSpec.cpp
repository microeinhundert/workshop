#include "Misc/AutomationTest.h"

#include "Backends/JsonStructDeserializerBackend.h"
#include "Backends/JsonStructSerializerBackend.h"
#include "Dom/JsonObject.h"
#include "Engine/Engine.h"
#include "Engine/World.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/MemoryReader.h"
#include "Serialization/MemoryWriter.h"
#include "StructDeserializer.h"
#include "StructSerializer.h"
#include "UObject/StructOnScope.h"

#include "PerihelionStage.h"
#include "Stage/RemoteControlGuard.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A command that lists what may reach the stage and then what may not, sent as Remote Control takes a request: the
 * guard answers the whole of it, so the part the stage could take does not reach it either.
 */
BEGIN_DEFINE_SPEC(FRefusedCommandsSpec, "Perihelion.RefusedCommands", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * One function and what it is sent.
 */
struct FCase
{
	/**
	 * The function.
	 */
	const TCHAR* Function = TEXT("");

	/**
	 * Its command before the part the guard decides on, as JSON.
	 */
	const TCHAR* Start = TEXT("");

	/**
	 * What the stage may take, and shows in its state.
	 */
	const TCHAR* Sound = TEXT("");

	/**
	 * What it may not, after it.
	 */
	const TCHAR* Refused = TEXT("");

	/**
	 * The command's end.
	 */
	const TCHAR* End = TEXT("");
};

/**
 * The world the stage stands in.
 */
UWorld* World = nullptr;

/**
 * The stage.
 */
APerihelionStage* Stage = nullptr;

/**
 * The stage's state as Remote Control writes it.
 */
FString StateNow() const
{
	TArray<uint8> Bytes;
	FMemoryWriter Writer(Bytes);
	FJsonStructSerializerBackend Backend(Writer, EStructSerializerBackendFlags::Default);
	FStructSerializer::Serialize(Stage->GetState(), Backend);

	return FString::ConstructFromPtrSize(reinterpret_cast<const UCS2CHAR*>(Bytes.GetData()), Bytes.Num() / static_cast<int32>(sizeof(UCS2CHAR)));
}

/**
 * Calls a function of the stage with parameters as the engine does with a request the guard let through.
 */
void Call(const TCHAR* const Name, const FString& Parameters)
{
	UFunction* const Function = Stage->FindFunctionChecked(Name);
	FStructOnScope Given(Function);
	const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*Parameters), Parameters.Len() * static_cast<int32>(sizeof(TCHAR)));
	FMemoryReader Reader(Bytes);
	FJsonStructDeserializerBackend Backend(Reader);
	TestTrue(FString::Printf(TEXT("%s reads its command"), Name), FStructDeserializer::Deserialize(Given.GetStructMemory(), *Function, Backend));
	// An actor runs no function of its own before its world plays, which this one does not.
	Stage->UObject::ProcessEvent(Function, Given.GetStructMemory());
}

/**
 * Sends a command to the stage through the guard, and answers with the
 * guard's status, 200 where it let it through and the stage took it.
 */
int32 Send(const TCHAR* const Function, const FString& Command)
{
	const FString Parameters = FString::Printf(TEXT("{\"Command\": {%s}}"), *Command);
	const FString Json = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"%s\", \"parameters\": %s}"), *Stage->GetPathName(), Function, *Parameters);
	const FTCHARToUTF8 Body(*Json);
	FHttpServerRequest Request;
	Request.RelativePath = FHttpPath(TEXT("/remote/object/call"));
	Request.Verb = EHttpServerRequestVerbs::VERB_PUT;
	Request.Body.Append(reinterpret_cast<const uint8*>(Body.Get()), Body.Length());
	int32 Status = 200;
	const bool bIsAnswered = Perihelion::RemoteControlGuard::Preprocess(Request, [&Status](TUniquePtr<FHttpServerResponse>&& Response) {
		Status = static_cast<int32>(Response->Code);
	});

	if (!bIsAnswered)
	{
		Call(Function, Parameters);
	}

	return Status;
}

END_DEFINE_SPEC(FRefusedCommandsSpec)

void FRefusedCommandsSpec::Define()
{
	BeforeEach([this]() {
		World = UWorld::CreateWorld(EWorldType::Game, false, TEXT("RefusedCommandsSpec"));
		GEngine->CreateNewWorldContext(EWorldType::Game).SetCurrentWorld(World);
		Stage = World->SpawnActor<APerihelionStage>();
	});

	AfterEach([this]() {
		GEngine->DestroyWorldContext(World);
		World->DestroyWorld(false);
		World = nullptr;
		Stage = nullptr;
	});

	It(TEXT("leave the stage's state as it was, whatever they list before what is refused, and change it without that"), [this]() {
		const FCase Cases[] = {
			{TEXT("SetTransport"), TEXT(""), TEXT("\"Seconds\": {\"Seconds\": 40}"), TEXT(", \"Rate\": {\"Rate\": 9}"), TEXT("")},
			{TEXT("StartShow"), TEXT(""), TEXT("\"Artist\": {\"Artist\": \"Ada Lovelace\"}"), TEXT(", \"Track\": \"/Users/ada/track.wav\""), TEXT("")},
			{TEXT("StartShow"), TEXT(""), TEXT("\"bHasOpening\": false"), TEXT(", \"Artist\": {\"Artist\": \"\"}"), TEXT("")},
			{TEXT("SetView"), TEXT(""), TEXT("\"View\": \"Crane\""), TEXT(", \"Zoom\": 8"), TEXT("")},
			{TEXT("SetFlashes"), TEXT(""), TEXT("\"bAreSoftened\": {\"bAreSoftened\": true}"), TEXT(", \"Softly\": true"), TEXT("")},
			{TEXT("SetShow"), TEXT(""), TEXT("\"Clock\": {\"Tempo\": {\"Tempo\": 140}}"), TEXT(", \"Screens\": {\"WallLevel\": {\"WallLevel\": 2}}"), TEXT("")},
			{TEXT("SetFixtures"), TEXT("\"Fixtures\": ["), TEXT("{\"Id\": {\"Id\": 3}, \"Parameters\": {\"Dimmer\": {\"Values\": [0.5]}}}"), TEXT(", {\"Id\": {\"Id\": 4}, \"Parameters\": {\"Dimmer\": {\"Values\": [2]}}}"), TEXT("]")},
			{TEXT("SetTrusses"), TEXT("\"Rails\": ["), TEXT("{\"Index\": 0, \"Parameters\": {\"Height\": {\"Height\": 12}}}"), TEXT(", {\"Index\": 7, \"Parameters\": {\"Height\": {\"Height\": 12}}}"), TEXT("]")},
			{TEXT("SetLasers"), TEXT("\"Lasers\": ["), TEXT("{\"Index\": 0, \"Parameters\": {\"Level\": {\"Values\": [0.5]}}}"), TEXT(", {\"Index\": 99, \"Parameters\": {\"Level\": {\"Values\": [0.5]}}}"), TEXT("]")},
			{TEXT("SetStrobes"), TEXT("\"Strobes\": ["), TEXT("{\"Index\": {\"Index\": 0}, \"Parameters\": {\"Intensity\": {\"Intensity\": 0.5}}}"), TEXT(", {\"Index\": {\"Index\": 1}, \"Row\": {\"Row\": 1}}"), TEXT("]")},
			{TEXT("SetPixelLines"), TEXT("\"Lines\": ["), TEXT("{\"Line\": {\"Line\": 0}, \"Parameters\": {\"Level\": {\"Level\": 0.5}}}"), TEXT(", {\"Line\": {\"Line\": 9}}"), TEXT("]")},
			{TEXT("SetColorPresets"), TEXT("\"Presets\": ["), TEXT("{\"Name\": \"House\", \"Color\": {\"R\": 1}}"), TEXT(", {\"Name\": \"Key\", \"Color\": {\"R\": 1}}"), TEXT("]")},
			{TEXT("SetScreenPresets"), TEXT("\"Presets\": ["), TEXT("{\"Name\": \"Tide\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\", \"Beats\": {\"Beats\": 0}}]}"), TEXT(", {\"Name\": \"Storm\", \"Layers\": []}"), TEXT("]")},
			{TEXT("SetScreens"), TEXT("\"Uses\": ["), TEXT("{\"Surfaces\": \"Wall\", \"Preset\": \"Tide\"}"), TEXT(", {\"Surfaces\": \"Rails\", \"Preset\": \"Storm\"}"), TEXT("]")},
			{TEXT("RemoveScreenPresets"), TEXT("\"Names\": ["), TEXT("\"Tide\""), TEXT(", \"Storm\""), TEXT("]")},
			{TEXT("RemoveColorPresets"), TEXT("\"Names\": ["), TEXT("\"House\""), TEXT(", \"Gate\""), TEXT("]")},
			{TEXT("Release"), TEXT("\"Channels\": ["), TEXT("\"Fixtures\""), TEXT(", \"Curtain\""), TEXT("]")},
		};
		AddExpectedMessagePlain(TEXT("Remote Control refused"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, UE_ARRAY_COUNT(Cases));

		for (const FCase& Case : Cases)
		{
			const FString Before = StateNow();

			TestEqual(FString::Printf(TEXT("%s with a refused part answers"), Case.Function), Send(Case.Function, FString(Case.Start) + Case.Sound + Case.Refused + Case.End), 403);
			TestEqual(FString::Printf(TEXT("The state after a refused %s"), Case.Function), StateNow(), Before);
			TestEqual(FString::Printf(TEXT("%s without it answers"), Case.Function), Send(Case.Function, FString(Case.Start) + Case.Sound + Case.End), 200);
			TestNotEqual(FString::Printf(TEXT("The state after a %s that is taken"), Case.Function), StateNow(), Before);
		}
	});
}

#endif
