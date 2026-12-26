#include "Misc/AutomationTest.h"

#include "Backends/JsonStructDeserializerBackend.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/MemoryReader.h"
#include "StructDeserializer.h"

#include "Stage/StateSubscriptions.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the stage pushes to the WebSocket clients that subscribe to its state, and when each is pushed.
 */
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
		FPerihelionScreenLayer& Layer = State.ScreenPresets.AddDefaulted_GetRef().Layers.AddDefaulted_GetRef();
		Layer.Beats = 16.0;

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
		TestTrue(TEXT("An optional value in an object, as commands take it"), Text.Contains(TEXT("\"Beats\":{\"Beats\":16}"), ESearchCase::CaseSensitive));
		TestTrue(TEXT("One left out as an empty object"), Text.Contains(TEXT("\"Seed\":{}"), ESearchCase::CaseSensitive));

		const TSharedPtr<FJsonObject> Fields = Message->GetObjectField(TEXT("State"));
		TestEqual(TEXT("Enumerator by name"), Fields->GetStringField(TEXT("View")), FString(TEXT("FrontRow")));

		// Read as Remote Control reads a command.
		FString StateText;
		FJsonSerializer::Serialize(Fields.ToSharedRef(), TJsonWriterFactory<>::Create(&StateText));
		const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*StateText), StateText.Len() * sizeof(TCHAR));
		FMemoryReader Reader(Bytes);
		FJsonStructDeserializerBackend Backend(Reader);
		FPerihelionStageState ReadBack;
		TestTrue(TEXT("Reads back"), FStructDeserializer::Deserialize(ReadBack, Backend));
		TestTrue(TEXT("The same state"), ReadBack == State);
	});

	It(TEXT("pushes a client that subscribes the state once, and again only when the state changed from what that client was pushed last"), [this]() {
		FPerihelionStageState Current;
		Current.Seconds = 3.0;
		TMap<FGuid, int32> Pushes;
		const TSharedRef<FStateSubscriptions> Subscriptions = MakeShared<FStateSubscriptions>();
		Subscriptions->Serve([&Current]() {
			return Current;
		}, [&Pushes](const FGuid& Client, const TArray<uint8>&) {
			++Pushes.FindOrAdd(Client);
		});

		const FGuid First = FGuid::NewGuid();
		const FGuid Second = FGuid::NewGuid();
		const FGuid Third = FGuid::NewGuid();

		/**
		 * Tests how many pushes a client has had by a moment, both named as a failure says them.
		 */
		const auto TestPushes = [this, &Pushes](const TCHAR* const When, const FGuid& Client, const TCHAR* const Name, const int32 Expected) {
			TestEqual(FString::Printf(TEXT("%s, the %s client's pushes"), When, Name), Pushes.FindRef(Client), Expected);
		};

		Subscriptions->Subscribe(First);
		TestPushes(TEXT("Once it subscribed"), First, TEXT("first"), 1);

		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("While the state stands"), First, TEXT("first"), 1);

		Current.Seconds = 4.0;
		Subscriptions->Publish(Current, 1.0);
		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("Once the state changed"), First, TEXT("first"), 2);

		Subscriptions->Subscribe(Second);
		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("Once a second client subscribed to the same state"), First, TEXT("first"), 2);
		TestPushes(TEXT("Once a second client subscribed to the same state"), Second, TEXT("second"), 1);

		Current.Seconds = 5.0;
		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("Once the state changed again"), First, TEXT("first"), 3);
		TestPushes(TEXT("Once the state changed again"), Second, TEXT("second"), 2);

		Current.Seconds = 5.5;
		Subscriptions->Publish(Current, 0.05);
		TestPushes(TEXT("Within a tenth of a second of the last push"), First, TEXT("first"), 3);
		Subscriptions->Publish(Current, 0.06);
		TestPushes(TEXT("A tenth of a second after the last push"), First, TEXT("first"), 4);
		TestPushes(TEXT("A tenth of a second after the last push"), Second, TEXT("second"), 3);

		Current.Seconds = 6.0;
		Subscriptions->Subscribe(Third);
		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), First, TEXT("first"), 5);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), Second, TEXT("second"), 4);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), Third, TEXT("third"), 1);

		Subscriptions->Unsubscribe(First);
		Current.Seconds = 7.0;
		Subscriptions->Publish(Current, 1.0);
		TestPushes(TEXT("Once the first client unsubscribed"), First, TEXT("first"), 5);
		TestPushes(TEXT("Once the first client unsubscribed"), Third, TEXT("third"), 2);
	});
}

#endif
