#include "Misc/AutomationTest.h"

#include "Backends/JsonStructDeserializerBackend.h"
#include "Dom/JsonObject.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/MemoryReader.h"
#include "StructDeserializer.h"

#include "Stage/Desk.h"
#include "Stage/StatePush.h"
#include "Stage/StateSubscriptions.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the stage pushes to the WebSocket clients that subscribe to its state, and when each is pushed.
 */
BEGIN_DEFINE_SPEC(FStateSubscriptionsSpec, "Perihelion.StateSubscriptions", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A client that lays every push over the state it has, as a push's extent says.
 */
struct FClient
{
	/**
	 * The fields of the state it has; none before its first push.
	 */
	TSharedPtr<FJsonObject> Fields;

	/**
	 * The pushes it took, as text.
	 */
	TArray<FString> Pushes;

	/**
	 * Takes a push, and answers whether it could: one that is no JSON,
	 * has another extent or changes nothing it has cannot be taken.
	 */
	bool Take(const TArray<uint8>& Push)
	{
		const FUTF8ToTCHAR Json(reinterpret_cast<const UTF8CHAR*>(Push.GetData()), Push.Num());
		const FString& Text = Pushes.Emplace_GetRef(Json.Length(), Json.Get());
		TSharedPtr<FJsonObject> Message;

		if (!FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(Text), Message) || !Message)
		{
			return false;
		}

		const FString Extent = Message->GetStringField(TEXT("Extent"));
		const TSharedPtr<FJsonObject> State = Message->GetObjectField(TEXT("State"));

		if (Extent == TEXT("Whole"))
		{
			Fields = State;
		}
		else if (Extent == TEXT("Changes") && Fields)
		{
			for (const auto& Field : State->Values)
			{
				Fields->Values.Add(Field.Key, Field.Value);
			}
		}
		else
		{
			return false;
		}

		return Message->GetStringField(TEXT("Type")) == TEXT("StageStateChanged");
	}

	/**
	 * The state it has, read as Remote Control reads a command; none where it cannot be read.
	 */
	TOptional<FPerihelionStageState> State() const
	{
		if (!Fields)
		{
			return {};
		}

		FString Text;
		FJsonSerializer::Serialize(Fields.ToSharedRef(), TJsonWriterFactory<>::Create(&Text));
		const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*Text), Text.Len() * static_cast<int32>(sizeof(TCHAR)));
		FMemoryReader Reader(Bytes);
		FJsonStructDeserializerBackend Backend(Reader);
		FPerihelionStageState Read;

		return FStructDeserializer::Deserialize(Read, Backend) ? Read : TOptional<FPerihelionStageState>();
	}
};

/**
 * The command that stores a look of one layer under a name, at a level.
 */
static FPerihelionScreenPresets Stored(const FString& Name, const double Level)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	FPerihelionScreenLayer& Layer = Preset.Layers.AddDefaulted_GetRef();
	Layer.Name = TEXT("Base");
	Layer.Beats = 16.0;
	Layer.Level = FPerihelionNumbers::Hard(Level);

	return {{Preset}};
}

/**
 * The command that shows a preset on some panels, crossing to it over so many beats.
 */
static FPerihelionScreens Showing(const FString& Preset, const EPerihelionScreenSurfaces Surfaces, const double Beats)
{
	FPerihelionScreenUse Use;
	Use.Preset = Preset;
	Use.Surfaces = Surfaces;
	Use.Crossing.Kind = EPerihelionScreenCrossingKind::Cross;
	Use.Crossing.Beats = Beats;

	return {{Use}};
}

END_DEFINE_SPEC(FStateSubscriptionsSpec)

void FStateSubscriptionsSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("pushes the whole state with the fields GetState answers with, which read back into the same state"), [this]() {
		FPerihelionStageState State;
		State.Seconds = 45.46;
		State.bIsPlaying = false;
		State.Beat = 96.98;
		State.Act = 3;
		State.View = EPerihelionView::FrontRow;
		State.Zoom = 2.5;
		State.FixturesSource = EPerihelionControlSource::Programmer;
		State.ScreenPresets = Stored(TEXT("Tide"), 0.5).Presets;

		FClient Client;
		TestTrue(TEXT("Taken"), Client.Take(StatePush::WholeOf(State)));

		/**
		 * Tests that the push's text holds a part: a lookup in a JSON object would ignore the case of the names.
		 */
		const auto TestHolds = [this, &Text = Client.Pushes[0]](const TCHAR* const Part) {
			TestTrue(Part, Text.Contains(Part, ESearchCase::CaseSensitive));
		};
		TestHolds(TEXT("\"Seconds\":45.46"));
		TestHolds(TEXT("\"bIsPlaying\":false"));
		TestHolds(TEXT("\"View\":\"FrontRow\""));
		TestHolds(TEXT("\"Beats\":{\"Beats\":16}"));
		TestHolds(TEXT("\"Screens\":[]"));
		TestHolds(TEXT("\"Track\":{}"));
		const FString Below = Client.Pushes[0].Replace(TEXT("\"Track\":{}"), TEXT(""), ESearchCase::CaseSensitive);
		TestFalse(TEXT("What is unset or empty below the state's own fields"), Below.Contains(TEXT("\"Seed\"")) || Below.Contains(TEXT("\"Palette\"")) || Below.Contains(TEXT("{}")));
		const TOptional<FPerihelionStageState> ReadBack = Client.State();
		TestTrue(TEXT("The same state"), ReadBack && *ReadBack == State);
	});

	It(TEXT("pushes every field a command requires, whatever it holds"), [this]() {
		FPerihelionStageState State;
		State.ColorPresets.AddDefaulted_GetRef().Name = TEXT("Blackout");
		FPerihelionScreenPreset& Preset = State.ScreenPresets.AddDefaulted_GetRef();
		Preset.Name = TEXT("Tide");
		FPerihelionScreenLayer& Layer = Preset.Layers.AddDefaulted_GetRef();
		Layer.Name = TEXT("Base");
		Layer.Effects.AddDefaulted();
		Layer.Palette.AddDefaulted();
		State.Screens.AddDefaulted_GetRef().Use.Preset = TEXT("Tide");
		FClient Client;
		Client.Take(StatePush::WholeOf(State));

		/**
		 * Tests that the push holds a part, named as a failure says it.
		 */
		const auto TestHolds = [this, &Text = Client.Pushes[0]](const TCHAR* const Name, const TCHAR* const Part) {
			TestTrue(Name, Text.Contains(Part, ESearchCase::CaseSensitive));
		};
		TestHolds(TEXT("A black colour preset"), TEXT("\"ColorPresets\":[{\"Name\":\"Blackout\",\"Color\":{\"R\":0,\"G\":0,\"B\":0}}]"));
		TestHolds(
			TEXT("A screen preset, a layer, a black stop and an effect"), TEXT("\"ScreenPresets\":[{\"Name\":\"Tide\",\"Layers\":[{\"Name\":\"Base\",\"Generator\":\"Lines\",\"Palette\":[{\"R\":0,\"G\":0,\"B\":0}],\"Effects\":[{\"Kind\":\"Pixelate\"}]}]}]"));
		TestHolds(TEXT("A use"), TEXT("\"Surfaces\":\"All\",\"Selection\":{\"Order\":"));
		TestHolds(TEXT("Its preset"), TEXT("\"Preset\":\"Tide\""));
		TestHolds(TEXT("Its crossing"), TEXT("\"Crossing\":{\"Kind\":\"Cut\",\"Beats\":4,\"Start\":\"Now\"}"));
	});

	It(TEXT("leaves out the mask of a layer and of an override that have none, and pushes one with what it gives"), [this]() {
		FPerihelionStageState State;
		FPerihelionScreenUse& Use = State.Screens.AddDefaulted_GetRef().Use;
		Use.Layers.AddDefaulted_GetRef().Name = TEXT("Base");
		Use.Overrides.AddDefaulted_GetRef().Name = TEXT("Base");
		FClient Client;
		Client.Take(StatePush::WholeOf(State));
		TestFalse(TEXT("No mask"), Client.Pushes[0].Contains(TEXT("\"Mask\"")));

		Use.Layers[0].Mask.Drawing = TEXT("Lamp");
		Use.Overrides[0].Mask.bIsInverted = true;
		Client.Take(StatePush::WholeOf(State));
		TestTrue(TEXT("The layer's"), Client.Pushes[1].Contains(TEXT("\"Mask\":{\"Drawing\":\"Lamp\"}"), ESearchCase::CaseSensitive));
		TestTrue(TEXT("The override's"), Client.Pushes[1].Contains(TEXT("\"Mask\":{\"bIsInverted\":{\"bIsInverted\":true}}"), ESearchCase::CaseSensitive));
		const TOptional<FPerihelionStageState> ReadBack = Client.State();
		TestTrue(TEXT("The same state"), ReadBack && *ReadBack == State);
	});

	It(TEXT("pushes a client nothing but the fields that changed, one that became empty as such"), [this]() {
		FPerihelionStageState State;
		State.ScreenPresets = Stored(TEXT("Tide"), 0.5).Presets;
		FPerihelionStageState Later = State;
		Later.Seconds = 1.5;
		Later.ScreenPresets.Empty();

		FClient Client;
		Client.Take(StatePush::WholeOf(State));
		Client.Take(StatePush::ChangesOf(Later, StatePush::ChangedBetween(State, Later)));

		TestEqual(TEXT("The push"), Client.Pushes[1], FString(TEXT("{\"Type\":\"StageStateChanged\",\"Extent\":\"Changes\",\"State\":{\"Seconds\":1.5,\"ScreenPresets\":[]}}")));
		const TOptional<FPerihelionStageState> Held = Client.State();
		TestTrue(TEXT("The later state"), Held && *Held == Later);
		TestTrue(TEXT("Nothing changed in the same state"), StatePush::ChangedBetween(Later, Later).IsEmpty());
	});

	It(TEXT("gives a client that lays the changes over its first push the state a new client gets, whenever each came"), [this]() {
		FDesk Desk;
		TMap<FGuid, FClient> Clients;
		bool bIsEachTaken = true;
		const TSharedRef<FStateSubscriptions> Subscriptions = MakeShared<FStateSubscriptions>();
		Subscriptions->Serve([&Desk]() {
			return Desk.State();
		}, [&Clients, &bIsEachTaken](const FGuid& Client, const TArray<uint8>& Push) {
			bIsEachTaken &= Clients.FindOrAdd(Client).Take(Push);
		});
		const FGuid First = FGuid::NewGuid();
		const FGuid Second = FGuid::NewGuid();
		Subscriptions->Subscribe(First);

		/**
		 * Tests what every client has over the pushes that follow a command.
		 */
		const auto TestAfter = [this, &Desk, &Clients, &Subscriptions, &First](const TCHAR* const What) {
			Desk.AwaitForecast();

			for (int32 Push = 0; Push < 4; ++Push)
			{
				Desk.Advance(0.1);
				Subscriptions->Publish([&Desk]() {
					return Desk.State();
				}, 0.1);
				FClient New;
				New.Take(StatePush::WholeOf(Desk.State()));
				const TOptional<FPerihelionStageState> Expected = New.State();

				for (const TPair<FGuid, FClient>& Client : Clients)
				{
					const TOptional<FPerihelionStageState> Held = Client.Value.State();
					TestTrue(FString::Printf(TEXT("After %s, push %d, the %s client's"), What, Push, Client.Key == First ? TEXT("first") : TEXT("second")), Held && Expected && *Held == *Expected);
				}
			}
		};

		Desk.SetScreenPresets(Stored(TEXT("Tide"), 0.5));
		TestAfter(TEXT("a preset stored"));
		Desk.SetScreenPresets(Stored(TEXT("Ember"), 1.0));
		TestAfter(TEXT("another stored"));
		Desk.SetScreens(Showing(TEXT("Tide"), EPerihelionScreenSurfaces::All, 0.0));
		TestAfter(TEXT("a use held"));
		Desk.SetScreens(Showing(TEXT("Ember"), EPerihelionScreenSurfaces::Rails, 2.0));
		Subscriptions->Subscribe(Second);
		TestAfter(TEXT("a use crossing over it"));
		Desk.SetScreenPresets(Stored(TEXT("Tide"), 0.25));
		TestAfter(TEXT("a preset changed"));
		Desk.RemoveScreenPresets({{TEXT("Tide")}});
		TestAfter(TEXT("a preset removed"));
		Desk.RemoveScreenPresets({{TEXT("Ember")}});
		TestAfter(TEXT("the last removed"));
		Desk.Release({{EPerihelionChannel::Screens}});
		TestAfter(TEXT("the screens released"));
		FPerihelionTransport Held;
		Held.Seconds = 30.0;
		Held.bIsPlaying = false;
		Desk.SetTransport(Held);
		TestAfter(TEXT("a jump to a moment that is held"));

		TestTrue(TEXT("Every push could be taken"), bIsEachTaken);
		TestTrue(TEXT("The second came later"), Clients[Second].Pushes.Num() < Clients[First].Pushes.Num());
	});

	It(TEXT("gives a client that subscribes again the whole state again, and counts its next changes from that one"), [this]() {
		FPerihelionStageState Current;
		FClient Client;
		const TSharedRef<FStateSubscriptions> Subscriptions = MakeShared<FStateSubscriptions>();
		/**
		 * The stage's state now.
		 */
		const auto StateNow = [&Current]() {
			return Current;
		};
		Subscriptions->Serve(StateNow, [&Client](const FGuid&, const TArray<uint8>& Push) {
			Client.Take(Push);
		});
		const FGuid Id = FGuid::NewGuid();
		Subscriptions->Subscribe(Id);
		Current.Seconds = 1.5;
		Subscriptions->Subscribe(Id);
		Subscriptions->Publish(StateNow, 1.0);
		Current.Zoom = 2.5;
		Subscriptions->Publish(StateNow, 1.0);

		if (TestEqual(TEXT("Two whole states and one change"), Client.Pushes.Num(), 3))
		{
			TestTrue(TEXT("The second is whole"), Client.Pushes[1].Contains(TEXT("\"Extent\":\"Whole\"")) && Client.Pushes[1].Contains(TEXT("\"Seconds\":1.5")));
			TestEqual(TEXT("The change"), Client.Pushes[2], FString(TEXT("{\"Type\":\"StageStateChanged\",\"Extent\":\"Changes\",\"State\":{\"Zoom\":2.5}}")));
		}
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
		 * Publishes the current state after a span of real time, seconds.
		 */
		const auto Publish = [&Subscriptions, &Current](const double RealSeconds) {
			Subscriptions->Publish([&Current]() {
				return Current;
			}, RealSeconds);
		};

		/**
		 * Tests how many pushes a client has had by a moment, both named as a failure says them.
		 */
		const auto TestPushes = [this, &Pushes](const TCHAR* const When, const FGuid& Client, const TCHAR* const Name, const int32 Expected) {
			TestEqual(FString::Printf(TEXT("%s, the %s client's pushes"), When, Name), Pushes.FindRef(Client), Expected);
		};

		Subscriptions->Subscribe(First);
		TestPushes(TEXT("Once it subscribed"), First, TEXT("first"), 1);

		Publish(1.0);
		TestPushes(TEXT("While the state stands"), First, TEXT("first"), 1);

		Current.Seconds = 4.0;
		Publish(1.0);
		Publish(1.0);
		TestPushes(TEXT("Once the state changed"), First, TEXT("first"), 2);

		Subscriptions->Subscribe(Second);
		Publish(1.0);
		TestPushes(TEXT("Once a second client subscribed to the same state"), First, TEXT("first"), 2);
		TestPushes(TEXT("Once a second client subscribed to the same state"), Second, TEXT("second"), 1);

		Current.Seconds = 5.0;
		Publish(1.0);
		TestPushes(TEXT("Once the state changed again"), First, TEXT("first"), 3);
		TestPushes(TEXT("Once the state changed again"), Second, TEXT("second"), 2);

		Current.Seconds = 5.5;
		Publish(0.05);
		TestPushes(TEXT("Within a tenth of a second of the last push"), First, TEXT("first"), 3);
		Publish(0.06);
		TestPushes(TEXT("A tenth of a second after the last push"), First, TEXT("first"), 4);
		TestPushes(TEXT("A tenth of a second after the last push"), Second, TEXT("second"), 3);

		Current.Seconds = 6.0;
		Subscriptions->Subscribe(Third);
		Publish(1.0);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), First, TEXT("first"), 5);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), Second, TEXT("second"), 4);
		TestPushes(TEXT("Once a third client subscribed to a changed state"), Third, TEXT("third"), 1);

		Subscriptions->Unsubscribe(First);
		Current.Seconds = 7.0;
		Publish(1.0);
		TestPushes(TEXT("Once the first client unsubscribed"), First, TEXT("first"), 5);
		TestPushes(TEXT("Once the first client unsubscribed"), Third, TEXT("third"), 2);
	});
}

#endif
