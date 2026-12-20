#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "JsonObjectConverter.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

#include "Stage/StateSubscriptions.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FStateSubscriptionsSpec, "Perihelion.StateSubscriptions", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)
END_DEFINE_SPEC(FStateSubscriptionsSpec)

void FStateSubscriptionsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("pushes the state with the fields GetState answers with, which read back into the same state"), [this]() {
		FPerihelionStageState State;
		State.Seconds = 45.46;
		State.bIsPlaying = false;
		State.Beat = 96.98;
		State.Act = 3;
		State.View = EPerihelionView::FrontRow;
		State.Zoom = 2.5;
		State.FixturesSource = EPerihelionControlSource::Programmer;

		const TArray<uint8> Push = FStateSubscriptions::PushOf(State);
		const FUTF8ToTCHAR Json(reinterpret_cast<const UTF8CHAR*>(Push.GetData()), Push.Num());
		TSharedPtr<FJsonObject> Message;

		if (!TestTrue(TEXT("Parses"), FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(Json.Length(), Json.Get())), Message) && Message.IsValid()))
		{
			return;
		}

		TestEqual(TEXT("Type"), Message->GetStringField(TEXT("Type")), FString(TEXT("StageStateChanged")));

		// The JSON object's field lookup ignores case, so the names are checked in the text itself.
		const FString Text(Json.Length(), Json.Get());
		TestTrue(TEXT("Field names as in C++"), Text.Contains(TEXT("\"Seconds\":"), ESearchCase::CaseSensitive) && Text.Contains(TEXT("\"bIsPlaying\":"), ESearchCase::CaseSensitive));

		const TSharedPtr<FJsonObject> Fields = Message->GetObjectField(TEXT("State"));
		TestEqual(TEXT("Enumerator by name"), Fields->GetStringField(TEXT("View")), FString(TEXT("FrontRow")));

		FPerihelionStageState ReadBack;
		TestTrue(TEXT("Reads back"), FJsonObjectConverter::JsonObjectToUStruct(Fields.ToSharedRef(), &ReadBack));
		TestEqual(TEXT("Seconds"), ReadBack.Seconds, 45.46);
		TestFalse(TEXT("Playing"), ReadBack.bIsPlaying);
		TestEqual(TEXT("Act"), ReadBack.Act, 3);
		TestTrue(TEXT("View"), ReadBack.View == EPerihelionView::FrontRow);
		TestEqual(TEXT("Zoom"), ReadBack.Zoom, 2.5);
		TestTrue(TEXT("Fixtures source"), ReadBack.FixturesSource == EPerihelionControlSource::Programmer);
	});
}

#endif
