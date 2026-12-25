#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "RCAllowedRemoteFunctionCall.h"
#include "RCAllowedRemoteFunctionCallUtilities.h"
#include "RemoteControlSettings.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/UnrealType.h"

#include "PerihelionFixtureGroup.h"
#include "PerihelionStage.h"
#include "ShowFrame.h"
#include "Stage/ColorPresets.h"
#include "Stage/CommandRanges.h"
#include "Stage/RemoteControlGuard.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the guard lets a Remote Control client ask of the stage and what it refuses, with the answer a refusal gets. It
 * is asked directly, with no server between.
 */
BEGIN_DEFINE_SPEC(FRemoteControlGuardSpec, "Perihelion.RemoteControlGuard", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The colour presets the desk holds as the guard is asked.
 */
Perihelion::FColorPresets Presets;

/**
 * Stores a preset for the guard to find.
 */
void Store(const FString& Name)
{
	FPerihelionColorPreset Preset;
	Preset.Name = Name;
	Presets.Store(Preset);
}

/**
 * A JSON text as an object.
 */
TSharedPtr<FJsonObject> Parse(const FString& Json)
{
	TSharedPtr<FJsonObject> Object;
	FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Json), Object);
	TestNotNull(*FString::Printf(TEXT("%s parses"), *Json), Object.Get());

	return Object;
}

/**
 * Why the guard refuses parameters for a function of the stage, none where it takes them.
 */
TOptional<Perihelion::RemoteControlGuard::FRefusal> RefusalOf(const TCHAR* Function, const FString& Parameters)
{
	const TSharedPtr<FJsonObject> Object = Parse(Parameters);

	return Object ? Perihelion::RemoteControlGuard::RefusalOf(*APerihelionStage::StaticClass()->FindFunctionByName(Function), *Object, Presets) : Perihelion::RemoteControlGuard::FRefusal{TEXT("unparsed"), {}};
}

/**
 * A refusal's message, empty where there is none.
 */
static FString MessageOf(const TOptional<Perihelion::RemoteControlGuard::FRefusal>& Refusal)
{
	return Refusal ? Refusal->Message : FString();
}

/**
 * Tests that the guard takes a function's parameters.
 */
void TestTaken(const TCHAR* Function, const FString& Parameters)
{
	const TOptional<Perihelion::RemoteControlGuard::FRefusal> Refusal = RefusalOf(Function, Parameters);
	TestFalse(FString::Printf(TEXT("%s takes %s, refused: %s"), Function, *Parameters, *MessageOf(Refusal)), Refusal.IsSet());
}

/**
 * Tests that the guard refuses a function's parameters with an answer that holds a text, such as the path of the field,
 * and names the field it refuses, which the answer starts with.
 */
void TestRefused(const TCHAR* Function, const FString& Parameters, const FString& Naming)
{
	const TOptional<Perihelion::RemoteControlGuard::FRefusal> Refusal = RefusalOf(Function, Parameters);

	if (TestTrue(FString::Printf(TEXT("%s refuses %s"), Function, *Parameters), Refusal.IsSet()))
	{
		TestTrue(FString::Printf(TEXT("\"%s\" names %s"), *Refusal->Message, *Naming), Refusal->Message.Contains(Naming));

		if (TestTrue(FString::Printf(TEXT("\"%s\" names its field"), *Refusal->Message), Refusal->Field.IsSet()))
		{
			TestTrue(FString::Printf(TEXT("\"%s\" starts with its field %s"), *Refusal->Message, **Refusal->Field), Refusal->Message.StartsWith(*Refusal->Field, ESearchCase::CaseSensitive));
		}
	}
}

/**
 * Tests that the guard refuses a function's parameters naming exactly this field.
 */
void TestRefusedField(const TCHAR* Function, const FString& Parameters, const FString& Field)
{
	const TOptional<Perihelion::RemoteControlGuard::FRefusal> Refusal = RefusalOf(Function, Parameters);

	if (TestTrue(FString::Printf(TEXT("%s refuses %s"), Function, *Parameters), Refusal.IsSet()))
	{
		TestEqual(FString::Printf(TEXT("The field \"%s\" refuses"), *Refusal->Message), Refusal->Field.Get(TEXT("none")), Field);
	}
}

/**
 * Whether Remote Control's lists of callable functions let a function of an object be called, as every call's check
 * asks them.
 */
static bool IsCallable(const UObject& Object, const TCHAR* Function)
{
	const URemoteControlSettings* const Settings = GetDefault<URemoteControlSettings>();
	const UE::RemoteControl::FRCRemoteFunctionCallParams Call = UE::RemoteControl::MakeRemoteFunctionCallParams(&Object, Object.FindFunction(Function));

	for (const TArray<FRCAllowedRemoteFunctionCall>* const List : {&Settings->AllowedRemoteFunctionCalls, &Settings->CustomAllowedRemoteFunctionCalls})
	{
		for (const FRCAllowedRemoteFunctionCall& Allowed : *List)
		{
			if (UE::RemoteControl::IsRemoteFunctionCallAllowed(Call, Allowed))
			{
				return true;
			}
		}
	}

	return false;
}

/**
 * The patterns of every number and name a function's parameters hold, as `CommandRanges` names them, a colour's
 * channels among them (`…Color.R`).
 */
static void CollectBounded(const FProperty& Field, const FString& Pattern, TSet<FString>& Patterns)
{
	if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
	{
		CollectBounded(*Optional->GetValueProperty(), Pattern, Patterns);
	}
	else if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
	{
		CollectBounded(*Array->Inner, Pattern + TEXT("[]"), Patterns);
	}
	else if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
	{
		for (TFieldIterator<FProperty> Inner(Struct->Struct); Inner; ++Inner)
		{
			CollectBounded(**Inner, Pattern + TEXT(".") + Inner->GetName(), Patterns);
		}
	}
	else if (const FNumericProperty* const Numeric = CastField<FNumericProperty>(&Field); (Numeric && !Numeric->IsEnum()) || Field.IsA<FStrProperty>())
	{
		Patterns.Add(Pattern);
	}
}

/**
 * The guard's answer to a request it refuses that comes from a page of `Origin`, or from a client that sends no origin
 * where it is null.
 */
static TUniquePtr<FHttpServerResponse> RefusalFrom(const TCHAR* const Origin)
{
	FHttpServerRequest Request;

	if (Origin)
	{
		Request.Headers.Add(TEXT("Origin"), {Origin});
	}

	return Perihelion::RemoteControlGuard::AnswerOf({TEXT("Command.Zoom is 0.5, outside 1 to 7."), FString(TEXT("Command.Zoom"))}, Request);
}

/**
 * An answer's values of one header, joined, or `none` where it has none.
 */
static FString HeaderOf(const FHttpServerResponse& Answer, const TCHAR* const Header)
{
	const TArray<FString>* const Values = Answer.Headers.Find(Header);

	return Values ? FString::Join(*Values, TEXT(", ")) : FString(TEXT("none"));
}

/**
 * Tests that the guard refuses a request from `Origin` (none where null) with 403 and, where `bReadable`, with the CORS
 * headers of the engine's own answers (`AddCORSHeaders` in `WebRemoteControlInternalUtils.cpp`), so the page can read
 * why; otherwise with none of them.
 */
void TestRefusalHeaders(const TCHAR* const Reader, const TCHAR* const Origin, const bool bReadable)
{
	const TPair<const TCHAR*, FString> EngineHeaders[] = {
		{TEXT("Access-Control-Allow-Origin"), GetDefault<URemoteControlSettings>()->AllowedOrigin},
		{TEXT("Access-Control-Allow-Methods"), TEXT("PUT, POST, GET, OPTIONS")},
		{TEXT("Access-Control-Allow-Headers"), TEXT("Origin, X-Requested-With, Content-Type, Accept")},
		{TEXT("Access-Control-Max-Age"), TEXT("600")},
	};
	const TUniquePtr<FHttpServerResponse> Answer = RefusalFrom(Origin);
	TestEqual(FString::Printf(TEXT("%s is refused with 403"), Reader), static_cast<int32>(Answer->Code), 403);

	for (const TPair<const TCHAR*, FString>& Header : EngineHeaders)
	{
		TestEqual(FString::Printf(TEXT("%s reads %s"), Reader, Header.Key), HeaderOf(*Answer, Header.Key), bReadable ? Header.Value : FString(TEXT("none")));
	}
}

END_DEFINE_SPEC(FRemoteControlGuardSpec)

void FRemoteControlGuardSpec::Define()
{
	using namespace Perihelion;

	Describe(TEXT("The functions a client may call"), [this]() {
		It(TEXT("are no longer the engine's own list, which the guard emptied at the engine's start"), [this]() {
			TestEqual(TEXT("The engine's list"), GetDefault<URemoteControlSettings>()->AllowedRemoteFunctionCalls.Num(), 0);
		});

		It(TEXT("are every function of the stage actor's own, and none of what it inherits"), [this]() {
			const APerihelionStage& Stage = *GetDefault<APerihelionStage>();
			int32 Own = 0;

			for (TFieldIterator<UFunction> Function(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Function; ++Function)
			{
				if (Function->HasAnyFunctionFlags(FUNC_BlueprintCallable))
				{
					++Own;
					TestTrue(FString::Printf(TEXT("%s is callable"), *Function->GetName()), IsCallable(Stage, *Function->GetName()));
				}
			}

			TestTrue(TEXT("The stage has functions of its own"), Own > 0);
			TestEqual(TEXT("The project's list holds them and nothing else"), GetDefault<URemoteControlSettings>()->CustomAllowedRemoteFunctionCalls.Num(), Own);

			for (const TCHAR* const Inherited : {TEXT("K2_DestroyActor"), TEXT("SetActorHiddenInGame"), TEXT("SetActorTickEnabled")})
			{
				TestFalse(FString::Printf(TEXT("%s is not callable on the stage"), Inherited), IsCallable(Stage, Inherited));
			}

			TestFalse(TEXT("K2_DestroyActor is not callable on another actor"), IsCallable(*GetDefault<AActor>(), TEXT("K2_DestroyActor")));
		});
	});

	Describe(TEXT("A channel's values and phasers"), [this]() {
		/**
		 * A command that sets the dimmer of the back row to a channel's fields.
		 */
		const auto Dimmer = [](const TCHAR* const Fields) {
			return FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Group\": {\"Group\": \"BackRow\"}, \"Parameters\": {\"Dimmer\": {%s}}}]}}"), Fields);
		};

		It(TEXT("are taken as a spread, a phaser, a swing and a swing on a spread"), [this, Dimmer]() {
			TestTaken(TEXT("SetFixtures"), Dimmer(TEXT("\"Values\": [0, 0.5, 1], \"bIsStepped\": true")));
			TestTaken(TEXT("SetFixtures"), Dimmer(TEXT("\"Phaser\": {\"Beats\": 2, \"Phases\": [0, 360], \"Steps\": [{\"Value\": 0}, {\"Value\": 1, \"Width\": 2, \"Transition\": 0}]}")));
			TestTaken(TEXT("SetFixtures"), Dimmer(TEXT("\"Values\": [0.5], \"Swing\": {\"Steps\": [{\"Value\": -0.25}, {\"Value\": 0.25}]}")));
		});

		It(TEXT("are refused where they give both, have too many or too few, or leave a range, each by its field"), [this, Dimmer]() {
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Values\": [1], \"Phaser\": {\"Steps\": [{}, {}]}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Phaser"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(*FString::Printf(TEXT("\"Values\": [%s1]"), *FString::ChrN(32, TEXT('0')).Replace(TEXT("0"), TEXT("0, ")))), TEXT("Command.Fixtures[0].Parameters.Dimmer.Values"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Values\": [0.5, 1.5]")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Values[1]"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Phaser\": {\"Steps\": [{\"Value\": 1}]}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Phaser.Steps"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Swing\": {}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Swing.Steps"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Swing\": {\"Phases\": [0, 1, 2], \"Steps\": [{}, {}]}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Swing.Phases"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Swing\": {\"Steps\": [{\"Value\": -1.5}, {}]}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Swing.Steps[0].Value"));
			TestRefusedField(TEXT("SetFixtures"), Dimmer(TEXT("\"Phaser\": {\"Beats\": 0, \"Steps\": [{}, {}]}")), TEXT("Command.Fixtures[0].Parameters.Dimmer.Phaser.Beats"));
		});

		It(TEXT("are refused where a colour of theirs names a preset the desk does not hold"), [this]() {
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Color\": {\"Phaser\": {\"Steps\": [{\"Value\": {\"Preset\": \"Key\"}}, {\"Value\": {\"Preset\": \"Aisle\"}}]}}}}]}}"),
				TEXT("Command.Fixtures[0].Parameters.Color.Phaser.Steps[1].Value.Preset"));
		});
	});

	Describe(TEXT("A selection"), [this]() {
		It(TEXT("is taken where it picks a head or a projector"), [this]() {
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Group\": {\"Group\": \"BackRow\"}, \"Selection\": {\"Every\": 2, \"Offset\": 28, \"Wings\": 2}}]}}"));
			TestTaken(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Bank\": {\"Bank\": \"Gaps\"}, \"Selection\": {\"Order\": \"Lines\", \"Offset\": 9}}]}}"));
		});

		It(TEXT("is refused where it picks none, by its offset"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Group\": {\"Group\": \"BackRow\"}, \"Selection\": {\"Offset\": 29}}]}}"), TEXT("Command.Fixtures[0].Selection.Offset is 29, and the entry names 29 heads, so it picks none."));
			TestRefused(
				TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {\"Group\": {\"Group\": \"Rails\"}, \"Selection\": {\"Order\": \"Lines\", \"Offset\": 7}}]}}"), TEXT("Command.Fixtures[1].Selection.Offset is 7, and the entry names 7 lines"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 3}, \"Selection\": {\"Offset\": 1}}]}}"), TEXT("Command.Fixtures[0].Selection.Offset"));
			TestRefusedField(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Bank\": {\"Bank\": \"Wing\"}, \"Selection\": {\"Offset\": 2}}]}}"), TEXT("Command.Lasers[0].Selection.Offset"));
		});

		It(TEXT("is refused where a rule of it counts none"), [this]() {
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Selection\": {\"Every\": 0}}]}}"), TEXT("Command.Fixtures[0].Selection.Every"));
		});
	});

	Describe(TEXT("The routes"), [this]() {
		It(TEXT("serve the routes' list, the stage's calls, reads of the stage's state and the preflight the engine's origin check answers"), [this]() {
			const FString Read = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"propertyName\": \"Seconds\", \"access\": \"READ_ACCESS\"}"), *GetDefault<APerihelionStage>()->GetPathName());

			TestFalse(TEXT("Info"), RemoteControlGuard::RefusalOf(TEXT("/remote/info"), EHttpServerRequestVerbs::VERB_GET, {}).IsSet());
			TestFalse(TEXT("Read"), RemoteControlGuard::RefusalOf(TEXT("/remote/object/property"), EHttpServerRequestVerbs::VERB_PUT, Read).IsSet());
			TestFalse(TEXT("Preflight"), RemoteControlGuard::RefusalOf(TEXT("/remote/object/call"), EHttpServerRequestVerbs::VERB_OPTIONS, {}).IsSet());
		});

		It(TEXT("read the stage actor's own state, one property at a time, and refuse a read of anything else"), [this]() {
			const FString StagePath = GetDefault<APerihelionStage>()->GetPathName();

			/**
			 * Why the guard refuses a read of an object's property, none where it takes it.
			 */
			const auto Read = [](const FString& ObjectPath, const TCHAR* const Property) {
				return RemoteControlGuard::RefusalOf(TEXT("/remote/object/property"), EHttpServerRequestVerbs::VERB_PUT, FString::Printf(TEXT("{\"objectPath\": \"%s\", \"propertyName\": \"%s\", \"access\": \"READ_ACCESS\"}"), *ObjectPath, Property));
			};

			for (const TCHAR* const State : {TEXT("Seconds"), TEXT("View"), TEXT("ControlSource"), TEXT("controlsource")})
			{
				const TOptional<RemoteControlGuard::FRefusal> Refusal = Read(StagePath, State);
				TestFalse(FString::Printf(TEXT("The stage's %s is read, refused: %s"), State, *MessageOf(Refusal)), Refusal.IsSet());
			}

			// What the stage inherits or keeps for itself, another actor's property, every property at once and an
			// object that is not there.
			const TPair<FString, const TCHAR*> Foreign[] = {
				{StagePath, TEXT("bHidden")},
				{StagePath, TEXT("Parts")},
				{StagePath, TEXT("Rails")},
				{StagePath, TEXT("")},
				{GetDefault<AActor>()->GetPathName(), TEXT("bHidden")},
				{TEXT("/Script/Engine.Default__KismetSystemLibrary"), TEXT("Seconds")},
				{TEXT("/Game/Maps/Nowhere.Nowhere:PersistentLevel.PerihelionStage"), TEXT("Seconds")},
			};

			for (const TPair<FString, const TCHAR*>& Request : Foreign)
			{
				const TOptional<RemoteControlGuard::FRefusal> Refusal = Read(Request.Key, Request.Value);

				if (TestTrue(FString::Printf(TEXT("A read of '%s' on %s refused"), Request.Value, *Request.Key), Refusal.IsSet()))
				{
					TestTrue(FString::Printf(TEXT("\"%s\" names what is read"), *Refusal->Message), Refusal->Message.Contains(TEXT("only the stage actor's Seconds, View and ControlSource are read")));
				}
			}
		});

		It(TEXT("refuse every other route, a property write and a call of anything but the stage's functions"), [this]() {
			const FString Write = TEXT("{\"objectPath\": \"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage\", \"propertyName\": \"bHidden\", \"propertyValue\": {\"bHidden\": true}}");
			const FString Reset = TEXT("{\"objectPath\": \"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage\", \"propertyName\": \"bHidden\", \"resetToDefault\": true}");
			const FString Access = TEXT("{\"objectPath\": \"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage\", \"propertyName\": \"bHidden\", \"access\": \"WRITE_ACCESS\"}");
			const FString Destroy = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"K2_DestroyActor\"}"), *GetDefault<AActor>()->GetPathName());
			const FString Stage = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"K2_DestroyActor\"}"), *GetDefault<APerihelionStage>()->GetPathName());

			for (const TCHAR* const Route : {TEXT("/remote/batch"), TEXT("/remote/preset/Stage/property/Seconds"), TEXT("/remote/object/describe"), TEXT("/remote/search/assets"), TEXT("/remote")})
			{
				TestTrue(FString::Printf(TEXT("%s refused"), Route), RemoteControlGuard::RefusalOf(Route, EHttpServerRequestVerbs::VERB_PUT, TEXT("{}")).IsSet());
			}

			for (const FString& Request : {Write, Reset, Access})
			{
				TestTrue(FString::Printf(TEXT("%s refused"), *Request), RemoteControlGuard::RefusalOf(TEXT("/remote/object/property"), EHttpServerRequestVerbs::VERB_PUT, Request).IsSet());
			}

			TestTrue(TEXT("K2_DestroyActor on an actor"), RemoteControlGuard::RefusalOf(TEXT("/remote/object/call"), EHttpServerRequestVerbs::VERB_PUT, Destroy).IsSet());
			TestTrue(TEXT("K2_DestroyActor on the stage"), RemoteControlGuard::RefusalOf(TEXT("/remote/object/call/"), EHttpServerRequestVerbs::VERB_PUT, Stage).IsSet());
			TestTrue(TEXT("A body that is not JSON"), RemoteControlGuard::RefusalOf(TEXT("/remote/object/call"), EHttpServerRequestVerbs::VERB_PUT, TEXT("{\"Seconds\": NaN}")).IsSet());
		});
	});

	Describe(TEXT("The parameters"), [this]() {
		It(TEXT("take a command whose every field is the function's, of its kind and in its range"), [this]() {
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 383}, \"Parameters\": {\"Pan\": {\"Values\": [-180]}, \"Dimmer\": {}, \"Color\": {\"Values\": [{\"R\": 1, \"G\": 0, \"B\": 0.5}]}}}, "
												"{\"Group\": {\"Group\": \"BackRow\"}, \"Index\": {\"Index\": 4}, \"Parameters\": {\"Zoom\": {\"Values\": [55]}}}]}}"));
			TestTaken(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Crane\", \"Yaw\": 4000, \"Pitch\": -75, \"Zoom\": 7}}"));
			TestTaken(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": -12.5, \"bIsPlaying\": false, \"Rate\": 0}}"));
			TestTaken(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 6, \"Parameters\": {\"Tilt\": {\"Tilt\": 45}}}], \"Flown\": [{\"Index\": 19, \"Parameters\": {\"Travel\": {\"Travel\": 1}}}]}}"));
			TestTaken(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Act\": 5}}, \"Screens\": {\"Look\": {\"Look\": \"Rings\"}}, \"Effects\": {\"JetMask\": {\"JetMask\": 63}}}}"));
			TestTaken(TEXT("Release"), TEXT("{\"Command\": {\"Channels\": [\"Fixtures\", \"Lasers\"]}}"));
			TestTaken(TEXT("GetState"), TEXT("{}"));
			TestTaken(TEXT("GetApi"), TEXT("{}"));
		});

		It(TEXT("refuse an optional field as a bare value, the form Remote Control would drop without a word"), [this]() {
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": 1}}]}}"), TEXT("Command.Strobes[0].Parameters.Intensity is optional"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Bar\": 4}}}}"), TEXT("Command.Clock.Act is optional"));
			TestRefusedField(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": 1}}]}}"), TEXT("Command.Strobes[0].Parameters.Intensity"));
		});

		It(TEXT("refuse a channel as a bare value or under its own name, which Remote Control would drop without a word"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Dimmer\": 1}}]}}"), TEXT("Command.Fixtures[0].Parameters.Dimmer is a number, not an object."));
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Dimmer\": {\"Dimmer\": 1}}}]}}"), TEXT("Command.Fixtures[0].Parameters.Dimmer.Dimmer is no field of PerihelionNumbers."));
		});

		It(TEXT("refuse an optional field holding its value under another name than its own, which Remote Control would read all the same"), [this]() {
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": {\"Value\": 1}}}]}}"), TEXT("Command.Strobes[0].Parameters.Intensity is optional, so it is {} or {\"Intensity\": <value>}, not {\"Value\": ...}."));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Bank\": {\"Gap\": \"Low\"}}]}}"), TEXT("Command.Lasers[0].Bank is optional"));
			TestTaken(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": {\"intensity\": 1}}}]}}"));
		});

		It(TEXT("refuse a laser entry that names no projector, and an index beside a bank or a gap, which would be passed over"), [this]() {
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Parameters\": {\"Level\": {\"Values\": [1]}}}]}}"), TEXT("Command.Lasers[0] names no projector"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 3}, {\"Bank\": {}, \"Gap\": {}}]}}"), TEXT("Command.Lasers[1] names no projector"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 3, \"Bank\": {\"Bank\": \"Wing\"}}]}}"), TEXT("Command.Lasers[0].Index is not read beside a Bank or a Gap"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Bank\": {\"Bank\": \"Gaps\"}}, {\"Index\": 0, \"Gap\": {\"Gap\": 2}}]}}"), TEXT("Command.Lasers[1].Index is not read beside a Bank or a Gap"));
			TestTaken(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 0}, {\"Index\": 1, \"Bank\": {}}, {\"Gap\": {\"Gap\": 2}}, {\"Bank\": {\"Bank\": \"Low\"}}]}}"));
		});

		It(TEXT("take strobes by index, row, column or the whole field, and refuse an index beside a row or a column"), [this]() {
			TestTaken(
				TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": {\"Intensity\": 1}, \"Mode\": {\"Mode\": \"Flash\"}, \"Rate\": {\"Rate\": 3}, \"FlashSeconds\": {\"FlashSeconds\": 0.007}}}, "
										 "{\"Row\": {\"Row\": 7}, \"Column\": {\"Column\": 6}}, {\"Index\": {\"Index\": 55}, \"Parameters\": {\"Segments\": {\"Segments\": 4095}, \"SpreadAlong\": {\"SpreadAlong\": -4}, \"Density\": {\"Density\": 0.05}}}]}}"));
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Index\": {\"Index\": 3}, \"Row\": {\"Row\": 1}}]}}"), TEXT("Command.Strobes[0].Index is not read beside a Row or a Column"));
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Row\": {\"Row\": 8}}]}}"), TEXT("Command.Strobes[0].Row is 8, outside 0 to 7."));
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Rate\": {\"Rate\": 16}}}]}}"), TEXT("Command.Strobes[0].Parameters.Rate is 16, outside 0 to 3."));
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"FlashSeconds\": {\"FlashSeconds\": 0}}}]}}"), TEXT("Command.Strobes[0].Parameters.FlashSeconds is 0, outside 0.007 to 0.65."));
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Color\": {\"Color\": {\"R\": 2, \"G\": 0, \"B\": 0}}}}]}}"), TEXT("Command.Strobes[0].Parameters.Color.R is 2"));
		});

		It(TEXT("take a stretch of a pixel line by its two ends, every line whole where an entry names none, and refuse one that holds the middle of no tube"), [this]() {
			TestTaken(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{\"Parameters\": {\"Level\": {\"Level\": 0.2}, \"Source\": {\"Source\": \"Runner\"}, \"Speed\": {\"Speed\": -60}, \"Spacing\": {\"Spacing\": 0}}}, "
												  "{\"Line\": {\"Line\": 6}, \"From\": {\"From\": 0}, \"To\": {\"To\": 0.5}}, {\"From\": {\"From\": 86.5}, \"Parameters\": {\"Source\": {\"Source\": \"Screens\"}}}]}}"));
			TestRefused(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{}, {\"From\": {\"From\": 10.6}, \"To\": {\"To\": 11.4}}]}}"), TEXT("Command.Lines[1].To ends the stretch at 11.4, and no tube has its middle between there and 10.6."));
			TestRefused(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{\"From\": {\"From\": 87}}]}}"), TEXT("Command.Lines[0].To ends the stretch at 87"));
			TestRefused(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{\"Line\": {\"Line\": 7}}]}}"), TEXT("Command.Lines[0].Line is 7, outside 0 to 6."));
			TestRefused(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{\"Parameters\": {\"Speed\": {\"Speed\": 61}}}]}}"), TEXT("Command.Lines[0].Parameters.Speed is 61, outside -60 to 60."));
			TestRefused(TEXT("SetPixelLines"), TEXT("{\"Command\": {\"Lines\": [{\"Parameters\": {\"SecondColor\": {\"SecondColor\": {\"R\": 0, \"G\": 2, \"B\": 0}}}}]}}"), TEXT("Command.Lines[0].Parameters.SecondColor.G is 2"));
		});

		It(TEXT("refuse a number outside its field's range, naming the field"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {}, {}, {\"Parameters\": {\"Pan\": {\"Values\": [400]}}}]}}"), TEXT("Command.Fixtures[3].Parameters.Pan.Values[0] is 400"));
			TestRefused(TEXT("SetFixtures"), FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": %d}}]}}"), FixtureCount), FString::Printf(TEXT("Command.Fixtures[0].Id is %d"), FixtureCount));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Gap\": {\"Gap\": 10}}]}}"), TEXT("Command.Lasers[0].Gap is 10"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 26}]}}"), TEXT("Command.Lasers[0].Index is 26"));
			TestTaken(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 25}, {\"Bank\": {\"Bank\": \"Gaps\"}, \"Gap\": {\"Gap\": 9}}, {\"Bank\": {\"Bank\": \"Wing\"}}]}}"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 0}, {\"Bank\": {\"Bank\": \"Upper\"}, \"Gap\": {\"Gap\": 3}}]}}"), TEXT("Command.Lasers[1].Gap names a gap column, whose projectors are in the bank Gaps, not Upper."));
			TestRefused(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 7}]}}"), TEXT("Command.Rails[0].Index is 7"));
			TestRefused(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Flown\": [{\"Index\": 19, \"Parameters\": {\"Height\": {\"Height\": -1}}}]}}"), TEXT("Command.Flown[0].Parameters.Height is -1"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"Zoom\": 0.5}}"), TEXT("Command.Zoom is 0.5"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Screens\": {\"WallLevel\": {\"WallLevel\": 1.2}}}}"), TEXT("Command.Screens.WallLevel is 1.2"));
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Rate\": -1}}"), TEXT("Command.Rate is -1"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"R\": 2, \"G\": 0, \"B\": 0}}}}}"), TEXT("Command.Palette.Primary.R is 2"));
		});

		It(TEXT("write a large number out, so one just past its bound does not read as the bound"), [this]() {
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Effects\": {\"ConfettiPieces\": {\"ConfettiPieces\": 1000001}}}}"), TEXT("Command.Effects.ConfettiPieces is 1000001, outside 0 to 1000000."));
		});

		It(TEXT("take every channel of a moving head within its reach, and refuse one past it by name"), [this]() {
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {\"Pan\": {\"Values\": [-270]}, \"Tilt\": {\"Values\": [180]}, \"MoveSpeed\": {\"Values\": [0]}, \"Shutter\": {\"Values\": [0.5]}, "
												"\"ShutterMode\": {\"ShutterMode\": \"RandomStrobe\"}, \"StrobeRate\": {\"Values\": [20]}, \"Cyan\": {\"Values\": [1]}, \"Magenta\": {\"Values\": [0]}, \"Yellow\": {\"Values\": [0.5]}, "
												"\"Cto\": {\"Values\": [1]}, \"ColorWheel\": {\"Values\": [5]}, \"Zoom\": {\"Values\": [5]}, \"FocusDistance\": {\"Values\": [100]}, \"Iris\": {\"Values\": [0]}, \"LightFrost\": {\"Values\": [1]}, "
												"\"HeavyFrost\": {\"Values\": [0]}, \"RotatingGobo\": {\"Values\": [6]}, \"RotatingGoboAngle\": {\"Values\": [900]}, \"RotatingGoboSpeed\": {\"Values\": [-600]}, "
												"\"StaticGobo\": {\"Values\": [6]}, \"StaticGoboSpeed\": {\"Values\": [10]}, \"AnimationWheel\": {\"Values\": [1]}, \"AnimationWheelSpeed\": {\"Values\": [-360]}, "
												"\"Prism\": {\"Prism\": \"Circular\"}, \"PrismAngle\": {\"Values\": [-45]}, \"PrismSpeed\": {\"Values\": [600]}, \"Framing\": [{\"Insertion\": {\"Values\": [1]}, \"Angle\": {}}, {}, {}, "
												"{\"Angle\": {\"Values\": [-30]}}], \"FramingRotation\": {\"Values\": [60]}}}]}}"));

			/**
			 * The parameters that set one channel of head 1, its value as JSON.
			 */
			const auto Channel = [](const TCHAR* const Field, const TCHAR* const Value) {
				return FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {\"%s\": {\"Values\": [%s]}}}]}}"), Field, Value);
			};

			TestRefused(TEXT("SetFixtures"), Channel(TEXT("Pan"), TEXT("271")), TEXT("Command.Fixtures[0].Parameters.Pan.Values[0] is 271, outside -270 to 270."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("Zoom"), TEXT("4")), TEXT("Command.Fixtures[0].Parameters.Zoom.Values[0] is 4, outside 5 to 55."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("StrobeRate"), TEXT("21")), TEXT("Command.Fixtures[0].Parameters.StrobeRate.Values[0] is 21, outside 0 to 20."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("ColorWheel"), TEXT("5.5")), TEXT("Command.Fixtures[0].Parameters.ColorWheel.Values[0] is 5.5, outside 0 to 5."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("FocusDistance"), TEXT("1")), TEXT("Command.Fixtures[0].Parameters.FocusDistance.Values[0] is 1, outside 2 to 100."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("RotatingGobo"), TEXT("7")), TEXT("Command.Fixtures[0].Parameters.RotatingGobo.Values[0] is 7, outside 0 to 6."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("PrismSpeed"), TEXT("-601")), TEXT("Command.Fixtures[0].Parameters.PrismSpeed.Values[0] is -601, outside -600 to 600."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("MoveSpeed"), TEXT("1.5")), TEXT("Command.Fixtures[0].Parameters.MoveSpeed.Values[0] is 1.5, outside 0 to 1."));
			TestRefused(TEXT("SetFixtures"), Channel(TEXT("FramingRotation"), TEXT("61")), TEXT("Command.Fixtures[0].Parameters.FramingRotation.Values[0] is 61, outside -60 to 60."));
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {\"ShutterMode\": {\"ShutterMode\": \"Blink\"}}}]}}"), TEXT("Command.Fixtures[0].Parameters.ShutterMode"));
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {\"Framing\": [{}, {\"Angle\": {\"Values\": [31]}}]}}]}}"),
				TEXT("Command.Fixtures[0].Parameters.Framing[1].Angle.Values[0] is 31, outside -30 to 30."));
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {\"Framing\": [{}, {}, {}, {}, {}]}}]}}"), TEXT("Command.Fixtures[0].Parameters.Framing lists 5 blades; a head has 4."));
		});

		It(TEXT("take a group's last head by its index and refuse the index past it, naming the group and its size"), [this]() {
			const UEnum* const Groups = StaticEnum<EPerihelionFixtureGroup>();

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				const FString Name = Groups->GetNameStringByValue(Group);
				const int32 Size = FixtureGroupSizes[Group];

				/**
				 * The parameters that dim the group's head at an index, behind an entry that names no head.
				 */
				const auto Entry = [&Name](const int32 Index) {
					return FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {}}, {\"Group\": {\"Group\": \"%s\"}, \"Index\": {\"Index\": %d}, \"Parameters\": {\"Dimmer\": {\"Values\": [1]}}}]}}"), *Name, Index);
				};

				TestTaken(TEXT("SetFixtures"), Entry(0));
				TestTaken(TEXT("SetFixtures"), Entry(Size - 1));
				TestRefused(TEXT("SetFixtures"), Entry(Size), FString::Printf(TEXT("Command.Fixtures[1].Index is %d, past the last head of %s, whose %d heads are 0 to %d."), Size, *Name, Size, Size - 1));
				TestRefused(TEXT("SetFixtures"), Entry(1000), FString::Printf(TEXT("Command.Fixtures[1].Index is 1000, past the last head of %s, whose %d heads are 0 to %d."), *Name, Size, Size - 1));
				TestRefused(TEXT("SetFixtures"), Entry(-1), FString::Printf(TEXT("Command.Fixtures[1].Index is -1, before the first head of %s, whose %d heads are 0 to %d."), *Name, Size, Size - 1));
			}
		});

		It(TEXT("refuse an index without the group it counts the heads of, unless an id names the head"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {\"Index\": {\"Index\": 3}, \"Parameters\": {\"Dimmer\": {\"Values\": [1]}}}]}}"), TEXT("Command.Fixtures[1].Index counts the heads of a group, so it comes with Group."));
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 7}, \"Index\": {\"Index\": 3}, \"Parameters\": {\"Dimmer\": {\"Values\": [1]}}}]}}"));
		});

		It(TEXT("refuse a rail's travel, which only a flown batten has"), [this]() {
			TestRefused(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 2, \"Parameters\": {\"Travel\": {\"Travel\": 0.5}}}]}}"), TEXT("Command.Rails[0].Parameters.Travel is a flown batten's: a rail stands on the deck and travels nowhere."));
			TestTaken(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 2, \"Parameters\": {\"Travel\": {}}}], \"Flown\": [{\"Index\": 0, \"Parameters\": {\"Travel\": {\"Travel\": 0.5}}}]}}"));
		});

		It(TEXT("refuse a number that is not finite, a fraction for a whole number and the wrong kind of value"), [this]() {
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": 1e999}}"), TEXT("Command.Seconds is not a finite number"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 1.5}]}}"), TEXT("Command.Lasers[0].Index is 1.5"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"Pitch\": \"up\"}}"), TEXT("Command.Pitch is a string"));
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"bIsPlaying\": 1}}"), TEXT("Command.bIsPlaying is a number"));
		});

		It(TEXT("take a colour by its channels or by a preset the desk holds, and refuse both at once and a name it does not hold"), [this]() {
			Presets = {};
			Store(TEXT("House"));

			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Color\": {\"Values\": [{\"R\": 1, \"B\": 0.5}]}}}]}}"));
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Color\": {\"Values\": [{\"Preset\": \"house\"}]}}}]}}"));
			TestTaken(TEXT("SetShow"), TEXT("{\"Command\": {\"Screens\": {\"Primary\": {\"Primary\": {\"Preset\": \"Accent\"}}}}}"));
			TestRefusedField(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 0, \"Parameters\": {\"Color\": {\"Values\": [{\"Preset\": \"Aisle\"}]}}}]}}"), TEXT("Command.Lasers[0].Parameters.Color.Values[0].Preset"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"Preset\": \"Aisle\"}}}}}"), TEXT("Command.Palette.Primary.Preset is Aisle, and the desk holds no preset of that name."));
			TestRefusedField(TEXT("SetShow"), TEXT("{\"Command\": {\"Cue\": {\"Cue\": {\"Gel\": {\"Gel\": {\"preset\": \"House\", \"R\": 1}}}}}}"), TEXT("Command.Cue.Cue.Gel.Preset"));
			TestRefusedField(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"A\": 1}}}}}"), TEXT("Command.Palette.Primary.A"));
			Presets = {};
		});

		It(TEXT("store a preset under a well-formed name but the palette's own, up to as many as the desk holds, and remove those stored alone"), [this]() {
			/**
			 * The parameters that store a colour under a name.
			 */
			const auto Named = [](const FString& Name) {
				return FString::Printf(TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"%s\", \"Color\": {\"R\": 1}}]}}"), *Name);
			};

			Presets = {};
			TestTaken(TEXT("SetColorPresets"), Named(TEXT("House warm-2_b")));
			TestTaken(TEXT("SetColorPresets"), Named(FString::ChrN(FColorPresets::LongestName, TEXT('a'))));

			for (const FString& Name : {FString(), FString(TEXT("2nd")), FString(TEXT("Rosé")), FString(TEXT("a.b")), FString::ChrN(FColorPresets::LongestName + 1, TEXT('a')), FString(TEXT("Key")), FString(TEXT("accent"))})
			{
				TestRefusedField(TEXT("SetColorPresets"), Named(Name), TEXT("Command.Presets[0].Name"));
			}

			TestRefusedField(TEXT("SetColorPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"House\"}]}}"), TEXT("Command.Presets[0]"));
			TestRefusedField(TEXT("SetColorPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Color\": {\"R\": 1}}]}}"), TEXT("Command.Presets[0]"));
			TestRefusedField(TEXT("SetColorPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"House\", \"Color\": {\"G\": 2}}]}}"), TEXT("Command.Presets[0].Color.G"));

			for (int32 Preset = 0; Preset < FColorPresets::MostStored; ++Preset)
			{
				Store(FString::Printf(TEXT("P%d"), Preset));
			}

			TestTaken(TEXT("SetColorPresets"), Named(TEXT("p0")));
			TestRefusedField(TEXT("SetColorPresets"), Named(TEXT("House")), TEXT("Command.Presets[0]"));
			TestTaken(TEXT("RemoveColorPresets"), TEXT("{\"Command\": {\"Names\": [\"P0\", \"p1\"]}}"));
			TestRefusedField(TEXT("RemoveColorPresets"), TEXT("{\"Command\": {\"Names\": [\"P0\", \"House\"]}}"), TEXT("Command.Names[1]"));
			TestRefusedField(TEXT("RemoveColorPresets"), TEXT("{\"Command\": {\"Names\": [\"Key\"]}}"), TEXT("Command.Names[0]"));
			Presets = {};
		});

		It(TEXT("refuse a field the command does not have, a parameter the function does not take and an enumerator its enum does not name"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Spin\": {\"Spin\": 1}}}]}}"), TEXT("Command.Fixtures[0].Parameters.Spin is no field"));
			TestRefused(TEXT("GetState"), TEXT("{\"Command\": {}}"), TEXT("Command is no parameter of GetState."));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Drone\"}}"), TEXT("Command.View is no enumerator"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"EPerihelionView_MAX\"}}"), TEXT("Command.View is no enumerator"));
		});
	});

	Describe(TEXT("The answer"), [this]() {
		It(TEXT("names the refused field by its path, the whole entry where an entry names nothing, as the request wrote it where no field matches"), [this]() {
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {}, {}, {\"Parameters\": {\"Pan\": {\"Values\": [400]}}}]}}"), TEXT("Command.Fixtures[3].Parameters.Pan.Values[0]"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"spin\": {\"spin\": 1}}}]}}"), TEXT("Command.Fixtures[0].Parameters.spin"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"command\": {\"fixtures\": [{\"parameters\": {\"pan\": {\"Values\": [400]}}}]}}"), TEXT("Command.Fixtures[0].Parameters.Pan.Values[0]"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Framing\": [{}, {}, {}, {}, {}]}}]}}"), TEXT("Command.Fixtures[0].Parameters.Framing"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {\"Group\": {\"Group\": \"BackRow\"}, \"Index\": {\"Index\": 1000}}]}}"), TEXT("Command.Fixtures[1].Index"));
			TestRefusedField(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Index\": {\"Index\": 3}}]}}"), TEXT("Command.Fixtures[0].Index"));
			TestRefusedField(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 0}, {\"Parameters\": {}}]}}"), TEXT("Command.Lasers[1]"));
			TestRefusedField(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 3, \"Bank\": {\"Bank\": \"Wing\"}}]}}"), TEXT("Command.Lasers[0].Index"));
			TestRefusedField(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Bank\": {\"Bank\": \"Upper\"}, \"Gap\": {\"Gap\": 3}}]}}"), TEXT("Command.Lasers[0].Gap"));
			TestRefusedField(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"r\": 2}}}}}"), TEXT("Command.Palette.Primary.R"));
			TestRefusedField(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"Q\": 0}}}}}"), TEXT("Command.Palette.Primary.Q"));
			TestRefusedField(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 2, \"Parameters\": {\"Travel\": {\"Travel\": 0.5}}}]}}"), TEXT("Command.Rails[0].Parameters.Travel"));
			TestRefusedField(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Drone\"}}"), TEXT("Command.View"));
			TestRefusedField(TEXT("GetState"), TEXT("{\"Command\": {}}"), TEXT("Command"));
		});

		It(TEXT("names no field where it refuses a route, a property, a function or a body that is not an object"), [this]() {
			const FString Destroy = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"K2_DestroyActor\"}"), *GetDefault<APerihelionStage>()->GetPathName());
			const FString Write = TEXT("{\"objectPath\": \"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage\", \"propertyName\": \"bHidden\", \"propertyValue\": {\"bHidden\": true}}");
			const FString Read = TEXT("{\"objectPath\": \"/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage\", \"propertyName\": \"bHidden\", \"access\": \"READ_ACCESS\"}");
			const FString Parameters = FString::Printf(TEXT("{\"objectPath\": \"%s\", \"functionName\": \"GetState\", \"parameters\": 4}"), *GetDefault<APerihelionStage>()->GetPathName());
			const TPair<const TCHAR*, FString> Requests[] = {
				{TEXT("/remote/batch"), TEXT("{}")},
				{TEXT("/remote/object/call"), Destroy},
				{TEXT("/remote/object/property"), Write},
				{TEXT("/remote/object/property"), Read},
				{TEXT("/remote/object/call"), TEXT("[1]")},
				{TEXT("/remote/object/call"), Parameters},
			};

			for (const TPair<const TCHAR*, FString>& Request : Requests)
			{
				const TOptional<RemoteControlGuard::FRefusal> Refusal = RemoteControlGuard::RefusalOf(Request.Key, EHttpServerRequestVerbs::VERB_PUT, Request.Value);

				if (TestTrue(FString::Printf(TEXT("%s %s refused"), Request.Key, *Request.Value), Refusal.IsSet()))
				{
					TestFalse(FString::Printf(TEXT("\"%s\" names no field"), *Refusal->Message), Refusal->Field.IsSet());
				}
			}
		});

		It(TEXT("is Remote Control's error body, with the field beside the message where one is refused"), [this]() {
			TestEqual(TEXT("A field's"), RemoteControlGuard::BodyOf({TEXT("Command.Fixtures[3].Parameters.Pan is 400, outside -270 to 270."), FString(TEXT("Command.Fixtures[3].Parameters.Pan"))}),
				FString(TEXT("{\"errorMessage\":\"Command.Fixtures[3].Parameters.Pan is 400, outside -270 to 270.\",\"field\":\"Command.Fixtures[3].Parameters.Pan\"}")));
			TestEqual(TEXT("A route's"), RemoteControlGuard::BodyOf({TEXT("The body is not a JSON object."), {}}), FString(TEXT("{\"errorMessage\":\"The body is not a JSON object.\"}")));
		});

		It(TEXT("carries the CORS headers of the engine's own answers to a page of the allowed origin and to a client that sends no origin, and none to a page of another origin"), [this]() {
			const URemoteControlSettings& Settings = *GetDefault<URemoteControlSettings>();
			TestTrue(TEXT("The engine checks a request's origin"), Settings.bRestrictServerAccess);

			TestRefusalHeaders(TEXT("A page of the allowed origin"), *Settings.AllowedOrigin, true);
			TestRefusalHeaders(TEXT("A client that sends no origin"), nullptr, true);
			TestRefusalHeaders(TEXT("A page of another origin"), TEXT("https://example.com"), false);
		});
	});

	Describe(TEXT("The ranges"), [this]() {
		It(TEXT("declare every number and name the stage's functions take, and nothing else"), [this]() {
			TSet<FString> Bounded;

			for (TFieldIterator<UFunction> Function(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Function; ++Function)
			{
				for (TFieldIterator<FProperty> Parameter(*Function); Parameter && Parameter->HasAnyPropertyFlags(CPF_Parm) && !Parameter->HasAnyPropertyFlags(CPF_ReturnParm); ++Parameter)
				{
					CollectBounded(**Parameter, Function->GetName() + TEXT(".") + Parameter->GetName(), Bounded);
				}
			}

			TSet<FString> Declared;

			for (const CommandRanges::FDeclared& Declaration : CommandRanges::All())
			{
				Declared.Add(Declaration.Pattern);
				TestTrue(FString::Printf(TEXT("%s is a number or a name of a command"), *Declaration.Pattern), Bounded.Contains(Declaration.Pattern));
			}

			for (const FString& Field : Bounded)
			{
				TestTrue(FString::Printf(TEXT("%s has a declared bound"), *Field), Declared.Contains(Field));
			}
		});
	});
}

#endif
