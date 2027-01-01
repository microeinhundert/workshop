#include "Misc/AutomationTest.h"

#include "Backends/JsonStructSerializerBackend.h"
#include "Dom/JsonObject.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "RCAllowedRemoteFunctionCall.h"
#include "RCAllowedRemoteFunctionCallUtilities.h"
#include "RemoteControlSettings.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/MemoryWriter.h"
#include "StructSerializer.h"
#include "UObject/UnrealType.h"

#include "PerihelionFixtureGroup.h"
#include "PerihelionFlashForecast.h"
#include "PerihelionStage.h"
#include "Screens/WallNames.h"
#include "ShowFrame.h"
#include "Stage/CommandRanges.h"
#include "Stage/Desk.h"
#include "Stage/Names.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/ScreenLimits.h"
#include "Stage/StatePush.h"
#include "Stage/StoredPresets.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgLimits.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the guard lets a Remote Control client ask of the stage and what it refuses,
 * with the answer a refusal gets. It is asked directly, with no server between.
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
 * The screen presets it holds.
 */
Perihelion::FScreenPresets ScreenPresets;

/**
 * The uses of the screens it holds.
 */
TArray<FPerihelionScreenUse> ScreenUses;

/**
 * The drawings it holds.
 */
Perihelion::FScreenDrawings Drawings;

/**
 * The names of the drawings that are being built.
 */
TArray<FString> DrawingsToCome;

/**
 * What the guard knows of the desk.
 */
Perihelion::FStoredPresets Held() const
{
	return {.Colors = Presets, .Screens = ScreenPresets, .ScreenUses = ScreenUses, .Drawings = Drawings, .DrawingsToCome = DrawingsToCome};
}

/**
 * A drawing of so many lines close to one another: one line draws two pictures a texel, twelve draw seven.
 */
static Perihelion::FScreenDrawings::FShared Lines(const int32 Count)
{
	FString Elements;

	for (int32 Line = 0; Line < Count; ++Line)
	{
		Elements += FString::Printf(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\".2\" d=\"M4 %.2fH60\"/>"), 31.0 + 0.1 * Line);
	}

	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	return MakeShared<const Perihelion::FSvgDrawing>(Perihelion::SvgBuild::DrawingOf(Picture.GetValue()).StealValue());
}

/**
 * The parameters that have the screens show one layer of the generator `Drawing`, its fields beside its name as JSON.
 */
static FString Marking(const FString& Fields)
{
	return Showing(FString::Printf(TEXT("\"Layers\": [{\"Name\": \"Mark\", \"Generator\": \"Drawing\", %s}]"), *Fields));
}

/**
 * The parameters that store drawings, the entries as JSON.
 */
static FString StoringDrawings(const FString& Entries)
{
	return FString::Printf(TEXT("{\"Command\": {\"Drawings\": [%s]}}"), *Entries);
}

/**
 * Stores a screen preset for the guard to find.
 */
void StoreScreen(const FString& Name)
{
	FPerihelionScreenPreset Preset;
	Preset.Name = Name;
	ScreenPresets.Store(Preset);
}

/**
 * The parameters that have the screens show a use, its fields as JSON.
 */
static FString Showing(const FString& Fields)
{
	return FString::Printf(TEXT("{\"Command\": {\"Uses\": [{%s}]}}"), *Fields);
}

/**
 * The parameters that have the screens show one layer, its fields beside its name and generator as JSON.
 */
static FString Drawing(const FString& Fields)
{
	return Showing(FString::Printf(TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\", %s}]"), *Fields));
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

	return Object ? Perihelion::RemoteControlGuard::RefusalOf(*APerihelionStage::StaticClass()->FindFunctionByName(Function), *Object, Held()) : Perihelion::RemoteControlGuard::FRefusal{TEXT("unparsed"), {}};
}

/**
 * A struct as Remote Control writes it into an answer, as JSON.
 */
template <typename StructType> static FString Written(const StructType& Struct)
{
	TArray<uint8> Bytes;
	FMemoryWriter Writer(Bytes);
	FJsonStructSerializerBackend Backend(Writer, EStructSerializerBackendFlags::Default);
	FStructSerializer::Serialize(Struct, Backend);

	return FString::ConstructFromPtrSize(reinterpret_cast<const UCS2CHAR*>(Bytes.GetData()), Bytes.Num() / static_cast<int32>(sizeof(UCS2CHAR)));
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
 * Whether Remote Control's lists of callable functions let a
 * function of an object be called, as every call's check asks them.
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
 * The patterns of every number and name a function's parameters hold, as
 * `CommandRanges` names them, a colour's channels among them (`…Color.R`).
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
 * The enums whose words a function's parameters and its answer hold.
 */
static void CollectEnums(const FProperty& Field, TSet<const UEnum*>& Enums)
{
	if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
	{
		CollectEnums(*Optional->GetValueProperty(), Enums);
	}
	else if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
	{
		CollectEnums(*Array->Inner, Enums);
	}
	else if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
	{
		for (TFieldIterator<FProperty> Inner(Struct->Struct); Inner; ++Inner)
		{
			CollectEnums(**Inner, Enums);
		}
	}
	else if (const FEnumProperty* const Enum = CastField<FEnumProperty>(&Field))
	{
		Enums.Add(Enum->GetEnum());
	}
}

/**
 * The guard's answer to a request it refuses that comes from a page of
 * `Origin`, or from a client that sends no origin where it is null.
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
 * Tests that the guard refuses a request from `Origin` (none where null) with 403 and, where
 * `bReadable`, with the CORS headers of the engine's own answers (`AddCORSHeaders` in
 * `WebRemoteControlInternalUtils.cpp`), so the page can read why; otherwise with none of them.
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

			// What the stage inherits or keeps for itself, another actor's
			// property, every property at once and an object that is not there.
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
			TestTaken(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": {\"Seconds\": -12.5}, \"bIsPlaying\": false, \"Rate\": {\"Rate\": 0}}}"));
			TestTaken(TEXT("SetTransport"), TEXT("{\"Command\": {\"bIsPlaying\": false}}"));
			TestTaken(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 6, \"Parameters\": {\"Tilt\": {\"Tilt\": 45}}}], \"Flown\": [{\"Index\": 19, \"Parameters\": {\"Travel\": {\"Travel\": 1}}}]}}"));
			TestTaken(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Act\": 5}}, \"Screens\": {\"Look\": {\"Look\": \"Rings\"}}, \"Effects\": {\"JetMask\": {\"JetMask\": 63}}}}"));
			TestTaken(TEXT("Release"), TEXT("{\"Command\": {\"Channels\": [\"Fixtures\", \"Lasers\"]}}"));
			TestTaken(TEXT("GetState"), TEXT("{}"));
			TestTaken(TEXT("GetApi"), TEXT("{}"));
		});

		It(TEXT("refuse an optional field as a bare value, the form Remote Control would drop without a word"), [this]() {
			TestRefused(TEXT("SetStrobes"), TEXT("{\"Command\": {\"Strobes\": [{\"Parameters\": {\"Intensity\": 1}}]}}"), TEXT("Command.Strobes[0].Parameters.Intensity is optional"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Bar\": 4}}}}"), TEXT("Command.Clock.Act is optional"));
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": 40}}"), TEXT("Command.Seconds is optional"));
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
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Rate\": {\"Rate\": -1}}}"), TEXT("Command.Rate is -1"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"R\": 2, \"G\": 0, \"B\": 0}}}}}"), TEXT("Command.Palette.Primary.R is 2"));
		});

		It(TEXT("start the show with any artist's name of a length the wall takes, counted in whole letters, and refuse one that is empty, longer or shows nothing"), [this]() {
			/**
			 * A start of the show with an artist.
			 */
			const auto By = [](const FString& Artist) {
				return FString::Printf(TEXT("{\"Command\": {\"Artist\": {\"Artist\": \"%s\"}}}"), *Artist);
			};

			TestTaken(TEXT("StartShow"), TEXT("{\"Command\": {}}"));
			TestTaken(TEXT("StartShow"), TEXT("{\"Command\": {\"bHasOpening\": false, \"Artist\": {}}}"));
			TestTaken(TEXT("StartShow"), By(TEXT("初音ミク & Björk, \u0641\u064a\u0631\u0648\u0632")));
			TestTaken(TEXT("StartShow"), By(FString::ChrN(WallNames::Longest, TEXT('a'))));
			TestTaken(TEXT("SkipOpening"), TEXT("{\"Command\": {}}"));
			TestTaken(TEXT("StartShow"), By(FString::ChrN(WallNames::Longest - 1, TEXT('a')) + TEXT("e\u0301")));
			TestRefusedField(TEXT("StartShow"), By(FString()), TEXT("Command.Artist"));

			// The same names, taken and refused, as the client's own test of it has.
			for (const int32 Letters : {61, WallNames::Longest})
			{
				FString InPieces;

				for (int32 Letter = 0; Letter < Letters; ++Letter)
				{
					InPieces += TEXT("e\u0301");
				}

				TestTaken(TEXT("StartShow"), By(InPieces));
			}

			TestTaken(TEXT("StartShow"), By(TEXT(" \u200dK\u3164 ")));
			TestRefused(TEXT("StartShow"), By(FString::ChrN(WallNames::Longest + 1, TEXT('a'))), TEXT("Command.Artist holds 121 characters; it takes 1 to 120."));
			TestRefused(TEXT("StartShow"), By(FString::ChrN(WallNames::Longest, TEXT('a')) + TEXT("e\u0301")), TEXT("Command.Artist holds 121 characters; it takes 1 to 120."));

			for (const TCHAR* const Nothing : {TEXT(" "), TEXT("\u00a0\u3000"), TEXT("\\t\\n"), TEXT("\u200d\u3164"), TEXT(" \ufeff\U000e0041")})
			{
				TestRefused(TEXT("StartShow"), By(Nothing), TEXT("Command.Artist holds nothing to see"));
			}

			TestRefused(TEXT("StartShow"), TEXT("{\"Command\": {\"Artist\": \"Ada\"}}"), TEXT("Command.Artist is optional"));
			TestRefused(TEXT("StartShow"), TEXT("{\"Command\": {\"Seconds\": 4}}"), TEXT("Command.Seconds is no field of PerihelionShowStart"));
		});

		It(TEXT("start the show with an announcement by its ID alone, 64 small hexadecimal digits, and by nothing else that could name one"), [this]() {
			/**
			 * A start of the show with an announcement.
			 */
			const auto With = [](const FString& Announcement) {
				return FString::Printf(TEXT("{\"Command\": {\"Announcement\": {\"Announcement\": \"%s\"}}}"), *Announcement);
			};

			const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

			TestTaken(TEXT("StartShow"), With(Id));
			TestTaken(TEXT("StartShow"), TEXT("{\"Command\": {\"Announcement\": {}}}"));
			TestTaken(TEXT("StartShow"), FString::Printf(TEXT("{\"Command\": {\"Artist\": {\"Artist\": \"Ada\"}, \"Announcement\": {\"Announcement\": \"%s\"}}}"), *Id));

			for (const FString& Other :
				{FString(), Id.LeftChop(1), Id + TEXT("0"), Id.ToUpper(), Id.LeftChop(1) + TEXT("g"), Id.LeftChop(1) + TEXT("\u0660"), FString(TEXT("../../../../Users/ada/voice.wav")), FString(TEXT("http://127.0.0.1:4000/greeting.wav"))})
			{
				TestRefusedField(TEXT("StartShow"), With(Other), TEXT("Command.Announcement"));
			}

			TestRefused(TEXT("StartShow"), TEXT("{\"Command\": {\"Announcement\": {\"Announcement\": 7}}}"), TEXT("Command.Announcement is a number, not a string."));
			TestRefused(TEXT("StartShow"), With(TEXT("7")), TEXT("Command.Announcement is no ID: 64 digits, 0 to 9 and a to f."));
		});

		It(TEXT("load a track by its ID and its music's alone, never without one or by a path, and unload it"), [this]() {
			const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");

			/**
			 * A load of a track with a music.
			 */
			const auto With = [](const FString& Track, const FString& Music) {
				return FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\", \"Music\": {\"Music\": \"%s\"}}}"), *Track, *Music);
			};

			TestTaken(TEXT("LoadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\"}}"), *Id));
			TestTaken(TEXT("LoadTrack"), With(Id, Id));
			TestTaken(TEXT("UnloadTrack"), TEXT("{\"Command\": {}}"));

			for (const FString& Other : {FString(), Id.LeftChop(1), Id + TEXT("0"), Id.ToUpper(), Id.LeftChop(1) + TEXT("g"), FString(TEXT("../../../../Users/ada/song.wav")), FString(TEXT("http://127.0.0.1:4000/sound.wav"))})
			{
				TestRefusedField(TEXT("LoadTrack"), With(Other, Id), TEXT("Command.Track"));
				TestRefusedField(TEXT("LoadTrack"), With(Id, Other), TEXT("Command.Music"));
				TestRefusedField(TEXT("LoadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\", \"Music\": {\"Music\": \"%s\"}, \"Score\": {\"Score\": \"%s\"}}}"), *Id, *Id, *Other), TEXT("Command.Score"));
			}

			TestTaken(TEXT("LoadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\", \"Music\": {\"Music\": \"%s\"}, \"Score\": {\"Score\": \"%s\"}}}"), *Id, *Id, *Id));
			TestRefused(TEXT("LoadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\", \"Score\": {\"Score\": \"%s\"}}}"), *Id, *Id), TEXT("Command.Music is missing: a Score lies over the music of its Track"));

			for (const TCHAR* const Nothing : {TEXT("{}"), TEXT("{\"Command\": {}}"), TEXT("{\"Command\": {\"Music\": {}}}")})
			{
				TestRefused(TEXT("LoadTrack"), Nothing, TEXT("Command.Track is no ID: 64 digits, 0 to 9 and a to f."));
			}

			TestRefused(TEXT("LoadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\", \"Address\": \"http://127.0.0.1\"}}"), *Id), TEXT("Command.Address is no field of PerihelionTrackLoad"));
			TestRefused(TEXT("UnloadTrack"), FString::Printf(TEXT("{\"Command\": {\"Track\": \"%s\"}}"), *Id), TEXT("Command.Track is no field of PerihelionTrackUnload"));
		});

		It(TEXT("load a show of one to a hundred tracks with their pauses, each held to what one alone is, and jump to none it has not"), [this]() {
			const FString Id = TEXT("0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef");
			const FString Plain = FString::Printf(TEXT("{\"Track\": \"%s\"}"), *Id);

			/**
			 * A load of some entries.
			 */
			const auto Of = [](const TArray<FString>& Entries) {
				return FString::Printf(TEXT("{\"Command\": {\"Tracks\": [%s]}}"), *FString::Join(Entries, TEXT(", ")));
			};

			/**
			 * An entry with a pause after it, seconds.
			 */
			const auto Paused = [&Id](const TCHAR* const Seconds) {
				return FString::Printf(TEXT("{\"Track\": \"%s\", \"PauseSeconds\": {\"PauseSeconds\": %s}}"), *Id, Seconds);
			};

			TArray<FString> Most;
			Most.Init(Plain, 100);
			TestTaken(TEXT("LoadShow"), Of({Plain}));
			TestTaken(TEXT("LoadShow"), Of(Most));
			TestTaken(TEXT("LoadShow"), Of({Paused(TEXT("0")), Paused(TEXT("5400")), FString::Printf(TEXT("{\"Track\": \"%s\", \"Music\": {\"Music\": \"%s\"}, \"Score\": {\"Score\": \"%s\"}}"), *Id, *Id, *Id)}));

			for (const FString& Nothing : {FString(TEXT("{}")), FString(TEXT("{\"Command\": {}}")), Of({})})
			{
				TestRefused(TEXT("LoadShow"), Nothing, TEXT("Command.Tracks lists 0 Tracks; a Show is played to 1 to 100."));
			}

			Most.Add(Plain);
			TestRefused(TEXT("LoadShow"), Of(Most), TEXT("Command.Tracks lists 101 Tracks; a Show is played to 1 to 100."));
			TestRefusedField(TEXT("LoadShow"), Of({Plain, TEXT("{\"Track\": \"../song.wav\"}")}), TEXT("Command.Tracks[1].Track"));
			TestRefusedField(TEXT("LoadShow"), Of({Plain, TEXT("{}")}), TEXT("Command.Tracks[1].Track"));
			TestRefusedField(TEXT("LoadShow"), Of({Plain, FString::Printf(TEXT("{\"Track\": \"%s\", \"Score\": {\"Score\": \"%s\"}}"), *Id, *Id)}), TEXT("Command.Tracks[1].Music"));
			TestRefusedField(TEXT("LoadShow"), Of({Paused(TEXT("-1"))}), TEXT("Command.Tracks[0].PauseSeconds"));
			TestRefusedField(TEXT("LoadShow"), Of({Paused(TEXT("5401"))}), TEXT("Command.Tracks[0].PauseSeconds"));

			for (const TCHAR* const Outside : {TEXT("-1"), TEXT("100")})
			{
				TestRefusedField(TEXT("SetTransport"), FString::Printf(TEXT("{\"Command\": {\"TrackIndex\": {\"TrackIndex\": %s}}}"), Outside), TEXT("Command.TrackIndex"));
			}
		});

		It(TEXT("take a clock and an effect at any moment of the longest score, and refuse one past it"), [this]() {
			TestTaken(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Seconds\": {\"Seconds\": 600}, \"Beat\": {\"Beat\": 4500}, \"Bar\": {\"Bar\": 1124}, \"Phrase\": {\"Phrase\": 4499}, \"PhraseBeat\": {\"PhraseBeat\": 4500}, \"Act\": {\"Act\": 63}}, "
											"\"Effects\": {\"Flames\": {\"StartSeconds\": {\"StartSeconds\": 700}, \"DurationSeconds\": {\"DurationSeconds\": 900}, \"Elapsed\": {\"Elapsed\": 900}}}}}"));

			for (const TPair<const TCHAR*, const TCHAR*>& Past : {TPair<const TCHAR*, const TCHAR*>(TEXT("Seconds"), TEXT("901")), TPair<const TCHAR*, const TCHAR*>(TEXT("Beat"), TEXT("4501")), TPair<const TCHAR*, const TCHAR*>(TEXT("Bar"), TEXT("1125")),
					 TPair<const TCHAR*, const TCHAR*>(TEXT("Phrase"), TEXT("4500")), TPair<const TCHAR*, const TCHAR*>(TEXT("PhraseBeat"), TEXT("4501")), TPair<const TCHAR*, const TCHAR*>(TEXT("Act"), TEXT("64"))})
			{
				TestRefusedField(TEXT("SetShow"), FString::Printf(TEXT("{\"Command\": {\"Clock\": {\"%s\": {\"%s\": %s}}}}"), Past.Key, Past.Key, Past.Value), FString::Printf(TEXT("Command.Clock.%s"), Past.Key));
			}

			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Effects\": {\"Flames\": {\"StartSeconds\": {\"StartSeconds\": 901}}}}}"), TEXT("Command.Effects.Flames.StartSeconds is 901, outside 0 to 900."));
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

		It(TEXT("hold a phaser's step to its channel's range where it gives 0 or no value, which is the same"), [this]() {
			/**
			 * A channel that runs a phaser or a swing through two
			 * steps, the first as given and the second at its value.
			 */
			const auto Moved = [](const TCHAR* const Channel, const TCHAR* const Phaser, const TCHAR* const First, const double Second) {
				return FString::Printf(TEXT("\"%s\": {\"%s\": {\"Beats\": 4, \"Steps\": [%s, {\"Value\": %g}]}}"), Channel, Phaser, First, Second);
			};

			/**
			 * The parameters that move a channel of head 1, the channel as JSON.
			 */
			const auto Head = [](const FString& Channel) {
				return FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 1}, \"Parameters\": {%s}}]}}"), *Channel);
			};

			const TPair<const TCHAR*, double> OfLayer[] = {{TEXT("Contrast"), 1.0}, {TEXT("Count"), 2.0}, {TEXT("Detail"), 2.0}, {TEXT("RepeatAcross"), 2.0}, {TEXT("RepeatUp"), 2.0}, {TEXT("Scale"), 1.0}, {TEXT("Stretch"), 1.0}};
			const FString Step = TEXT(".Phaser.Steps[0].Value");

			for (const TCHAR* const First : {TEXT("{}"), TEXT("{\"Value\": 0}"), TEXT("{\"Width\": 2}")})
			{
				TestRefused(TEXT("SetFixtures"), Head(Moved(TEXT("Zoom"), TEXT("Phaser"), First, 20.0)), TEXT("Command.Fixtures[0].Parameters.Zoom.Phaser.Steps[0].Value is 0, outside 5 to 55."));
				TestRefused(TEXT("SetFixtures"), Head(Moved(TEXT("FocusDistance"), TEXT("Phaser"), First, 20.0)), TEXT("Command.Fixtures[0].Parameters.FocusDistance.Phaser.Steps[0].Value is 0, outside 2 to 100."));

				for (const TPair<const TCHAR*, double>& Channel : OfLayer)
				{
					const FString Fields = Moved(Channel.Key, TEXT("Phaser"), First, Channel.Value);
					TestRefusedField(TEXT("SetScreens"), Drawing(Fields), TEXT("Command.Uses[0].Layers[0].") + (Channel.Key + Step));
					TestRefusedField(TEXT("SetScreenPresets"), FString::Printf(TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"Star\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\", %s}]}]}}"), *Fields),
						TEXT("Command.Presets[0].Layers[0].") + (Channel.Key + Step));
				}

				TestRefusedField(TEXT("SetScreens"), Drawing(FString::Printf(TEXT("\"Effects\": [{\"Kind\": \"Posterise\", %s}]"), *Moved(TEXT("Count"), TEXT("Phaser"), First, 4.0))), TEXT("Command.Uses[0].Layers[0].Effects[0].Count") + Step);

				// Nothing stands at 0 of a swing, 0 turns the segments off, and a head may stand at a dimmer of 0.
				TestTaken(TEXT("SetFixtures"), Head(Moved(TEXT("Zoom"), TEXT("Swing"), First, 20.0)));
				TestTaken(TEXT("SetFixtures"), Head(Moved(TEXT("Dimmer"), TEXT("Phaser"), First, 1.0)));
				TestTaken(TEXT("SetScreens"), Drawing(Moved(TEXT("Segments"), TEXT("Phaser"), First, 4.0)));
				TestTaken(TEXT("SetScreens"), Drawing(Moved(TEXT("Scale"), TEXT("Swing"), First, 1.0)));
			}

			// Remote Control reads a field's name in any case, so a value under a small letter is given.
			TestTaken(TEXT("SetFixtures"), Head(Moved(TEXT("Zoom"), TEXT("Phaser"), TEXT("{\"value\": 20}"), 30.0)));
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
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": {\"Seconds\": 1e999}}}"), TEXT("Command.Seconds is not a finite number"));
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
			TestTaken(TEXT("SetColorPresets"), Named(FString::ChrN(Names::Longest, TEXT('a'))));

			for (const FString& Name : {FString(), FString(TEXT("2nd")), FString(TEXT("Rosé")), FString(TEXT("a.b")), FString::ChrN(Names::Longest + 1, TEXT('a')), FString(TEXT("Key")), FString(TEXT("accent"))})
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

		It(TEXT("take a use of the screens that shows a preset the desk holds or layers of its own, and refuse both, neither and a name it does not hold"), [this]() {
			ScreenPresets = {};
			StoreScreen(TEXT("Tide"));

			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"tide\"")));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\", \"Surfaces\": \"Battens\", \"Selection\": {\"Every\": 2, \"Order\": \"Lines\"}, \"Frame\": \"Panel\", \"Fit\": \"Mirror\", \"PhaseAcross\": 540, \"bIsBackFlipped\": false, "
													   "\"bIsResynced\": true, \"Crossing\": {\"Kind\": \"Iris\", \"Beats\": 8, \"Start\": \"Phrase\"}, \"Overrides\": [{\"Name\": \"Gone\", \"Level\": {\"Values\": [0.5]}}]")));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\"}, {\"Name\": \"Over\", \"Generator\": \"Beams\", \"Blend\": {\"Blend\": \"Mask\"}}]")));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"House\"")), TEXT("Command.Uses[0].Preset"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"\"")), TEXT("Command.Uses[0]"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"\", \"Layers\": []")), TEXT("Command.Uses[0]"));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\", \"Layers\": []")));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\", \"Palette\": [], \"Level\": {\"Values\": []}}]")));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\", \"Look\": []")), TEXT("Command.Uses[0].Look"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\"}]")), TEXT("Command.Uses[0].Preset"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Surfaces\": \"Wall\"")), TEXT("Command.Uses[0]"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\", \"Crossing\": {\"Beats\": 65}")), TEXT("Command.Uses[0].Crossing.Beats"));
			ScreenPresets = {};
		});

		It(TEXT("hold the screens' stacks to one to four layers of different names, each with a name and a generator"), [this]() {
			/**
			 * A layer of a name as JSON.
			 */
			const auto Layer = [](const TCHAR* const Name) {
				return FString::Printf(TEXT("{\"Name\": \"%s\", \"Generator\": \"Rings\"}"), Name);
			};

			/**
			 * So many layers of a name each as the field of a use or a preset.
			 */
			const auto Stack = [&Layer](const TConstArrayView<const TCHAR*> Names) {
				TArray<FString> Layers;

				for (const TCHAR* const Name : Names)
				{
					Layers.Add(Layer(Name));
				}

				return FString::Printf(TEXT("\"Layers\": [%s]"), *FString::Join(Layers, TEXT(", ")));
			};

			TestTaken(TEXT("SetScreens"), Showing(Stack({TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D")})));
			TestRefusedField(TEXT("SetScreens"), Showing(Stack({TEXT("A"), TEXT("B"), TEXT("C"), TEXT("D"), TEXT("E")})), TEXT("Command.Uses[0].Layers"));
			TestRefusedField(TEXT("SetScreens"), Showing(Stack({})), TEXT("Command.Uses[0]"));
			TestRefusedField(TEXT("SetScreens"), Showing(Stack({TEXT("Base"), TEXT("Over"), TEXT("base")})), TEXT("Command.Uses[0].Layers[2].Name"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Layers\": [{\"Generator\": \"Rings\"}]")), TEXT("Command.Uses[0].Layers[0]"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Layers\": [{\"Name\": \"Base\"}]")), TEXT("Command.Uses[0].Layers[0]"));
			TestRefusedField(TEXT("SetScreens"), Showing(TEXT("\"Layers\": [{\"Name\": \"2nd\", \"Generator\": \"Rings\"}]")), TEXT("Command.Uses[0].Layers[0].Name"));
		});

		It(TEXT("hold a use's overrides to a name each, no name twice, and as many as there may be"), [this]() {
			/**
			 * A use with overrides, as JSON.
			 */
			const auto Overriding = [](const FString& Overrides) {
				return Showing(FString::Printf(TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\"}], \"Overrides\": [%s]"), *Overrides));
			};

			TArray<FString> Many;

			for (int32 Override = 0; Override <= ScreenLimits::MostOverrides; ++Override)
			{
				Many.Add(FString::Printf(TEXT("{\"Name\": \"L%d\"}"), Override));
			}

			TestRefusedField(TEXT("SetScreens"), Overriding(FString::Join(Many, TEXT(", "))), TEXT("Command.Uses[0].Overrides"));
			Many.Pop();
			TestTaken(TEXT("SetScreens"), Overriding(FString::Join(Many, TEXT(", "))));
			TestRefusedField(TEXT("SetScreens"), Overriding(TEXT("{\"Level\": {\"Values\": [1]}}")), TEXT("Command.Uses[0].Overrides[0]"));
			TestRefusedField(TEXT("SetScreens"), Overriding(TEXT("{\"Name\": \"Base\"}, {\"Name\": \"BASE\"}")), TEXT("Command.Uses[0].Overrides[1].Name"));
			TestRefusedField(TEXT("SetScreens"), Overriding(TEXT("{\"Name\": \"Base\", \"Generator\": \"Rings\"}")), TEXT("Command.Uses[0].Overrides[0].Generator"));
		});

		It(TEXT("hold a layer's parameters to their ranges, take a cycle of 0 beats that stands still, and refuse a spread over panels"), [this]() {
			TestTaken(TEXT("SetScreens"), Drawing(TEXT("\"Beats\": {\"Beats\": 0}, \"Segments\": {\"Values\": [0]}, \"Seed\": {\"Seed\": 65535}, \"Scale\": {\"Phaser\": {\"Beats\": 4, \"Phases\": [90], \"Steps\": [{\"Value\": 1}, {\"Value\": 2}]}}")));

			const TPair<const TCHAR*, const TCHAR*> Refused[] = {
				{TEXT("\"Beats\": {\"Beats\": 0.1}"), TEXT("Beats")},
				{TEXT("\"Beats\": {\"Beats\": 4501}"), TEXT("Beats")},
				{TEXT("\"Seed\": {\"Seed\": -1}"), TEXT("Seed")},
				{TEXT("\"Segments\": {\"Values\": [1]}"), TEXT("Segments.Values[0]")},
				{TEXT("\"Count\": {\"Values\": [0]}"), TEXT("Count.Values[0]")},
				{TEXT("\"Level\": {\"Values\": [1.5]}"), TEXT("Level.Values[0]")},
				{TEXT("\"Scale\": {\"Values\": [1, 2]}"), TEXT("Scale.Values")},
				{TEXT("\"Width\": {\"Phaser\": {\"Beats\": 4, \"Phases\": [0, 360], \"Steps\": [{\"Value\": 0}, {\"Value\": 1}]}}"), TEXT("Width.Phaser.Phases")},
				{TEXT("\"Palette\": [{\"R\": 1}, {\"R\": 1}, {\"R\": 1}, {\"R\": 1}, {\"R\": 1}, {\"R\": 1}]"), TEXT("Palette")},
				{TEXT("\"Palette\": [{\"Preset\": \"Aisle\"}]"), TEXT("Palette[0].Preset")},
				{TEXT("\"Palette\": [{\"Preset\": \"Key\", \"R\": 1}]"), TEXT("Palette[0].Preset")},
			};

			for (const TPair<const TCHAR*, const TCHAR*>& Field : Refused)
			{
				TestRefusedField(TEXT("SetScreens"), Drawing(Field.Key), FString::Printf(TEXT("Command.Uses[0].Layers[0].%s"), Field.Value));
			}

			TestRefused(TEXT("SetScreens"), Drawing(TEXT("\"Beats\": {\"Beats\": 0.1}")), TEXT("Command.Uses[0].Layers[0].Beats is 0.1, neither 0 nor in 0.25 to 4500."));
		});

		It(TEXT("hold an effect to what its kind reads and to four in a layer"), [this]() {
			/**
			 * The parameters of a layer with effects, as JSON.
			 */
			const auto Effects = [](const FString& Entries) {
				return Drawing(FString::Printf(TEXT("\"Effects\": [%s]"), *Entries));
			};

			TestTaken(TEXT("SetScreens"), Effects(TEXT("{\"Kind\": \"Twirl\", \"Amount\": {\"Values\": [-720]}, \"Size\": {\"Values\": [0.5]}, \"Wet\": {\"Swing\": {\"Beats\": 1, \"Steps\": [{\"Value\": -1}, {\"Value\": 1}]}}}")));
			TestTaken(TEXT("SetScreens"), Effects(TEXT("{\"Kind\": \"Glitch\", \"Angle\": {\"Values\": [-360], \"Swing\": {\"Beats\": 1, \"Steps\": [{\"Value\": -720}, {\"Value\": 720}]}}}")));
			TestTaken(TEXT("SetScreens"), Effects(TEXT("{\"Kind\": \"Split\", \"Angle\": {\"Values\": [360], \"Swing\": {\"Beats\": 1, \"Steps\": [{\"Value\": -720}, {\"Value\": 720}]}}}")));
			TestTaken(TEXT("SetScreens"), Effects(TEXT("{\"Kind\": \"Invert\"},{\"Kind\": \"Invert\"}, {\"Kind\": \"Invert\"}, {\"Kind\": \"Posterise\", \"Count\": {\"Values\": [4]}}")));

			const TPair<const TCHAR*, const TCHAR*> Refused[] = {
				{TEXT("{\"Wet\": {\"Values\": [1]}}"), TEXT("Effects[0]")},
				{TEXT("{\"Kind\": \"Invert\"}, {\"Kind\": \"Invert\"}, {\"Kind\": \"Invert\"}, {\"Kind\": \"Invert\"}, {\"Kind\": \"Invert\"}"), TEXT("Effects")},
				{TEXT("{\"Kind\": \"Invert\", \"Amount\": {\"Values\": [1]}}"), TEXT("Effects[0].Amount")},
				{TEXT("{\"Kind\": \"Pixelate\", \"Seed\": {\"Seed\": 1}}"), TEXT("Effects[0].Seed")},
				{TEXT("{\"Kind\": \"Threshold\", \"Beats\": {\"Beats\": 4}}"), TEXT("Effects[0].Beats")},
				{TEXT("{\"Kind\": \"Warp\", \"Amount\": {\"Values\": [2.5]}}"), TEXT("Effects[0].Amount.Values[0]")},
				{TEXT("{\"Kind\": \"Warp\", \"Angle\": {\"Values\": [90]}}"), TEXT("Effects[0].Angle")},
				{TEXT("{\"Kind\": \"Glitch\", \"Angle\": {\"Values\": [361]}}"), TEXT("Effects[0].Angle.Values[0]")},
				{TEXT("{\"Kind\": \"Split\", \"Amount\": {\"Values\": [90]}}"), TEXT("Effects[0].Amount")},
				{TEXT("{\"Kind\": \"Split\", \"Angle\": {\"Values\": [-361]}}"), TEXT("Effects[0].Angle.Values[0]")},
				{TEXT("{\"Kind\": \"Echo\", \"Count\": {\"Values\": [9]}}"), TEXT("Effects[0].Count.Values[0]")},
				{TEXT("{\"Kind\": \"Warp\", \"Amount\": {\"Phaser\": {\"Beats\": 4, \"Steps\": [{\"Value\": 0}, {\"Value\": 3}]}}}"), TEXT("Effects[0].Amount.Phaser.Steps[1].Value")},
				{TEXT("{\"Kind\": \"Warp\", \"Amount\": {\"Swing\": {\"Beats\": 4, \"Steps\": [{\"Value\": -3}, {\"Value\": 0}]}}}"), TEXT("Effects[0].Amount.Swing.Steps[0].Value")},
				{TEXT("{\"Kind\": \"Warp\", \"Wet\": {\"Values\": [0, 1]}}"), TEXT("Effects[0].Wet.Values")},
			};

			for (const TPair<const TCHAR*, const TCHAR*>& Entry : Refused)
			{
				TestRefusedField(TEXT("SetScreens"), Effects(Entry.Key), FString::Printf(TEXT("Command.Uses[0].Layers[0].%s"), Entry.Value));
			}
		});

		It(TEXT("hold a stack to the pictures it may draw, with its echoes, its split, its glitch, its posterising and a use's overrides, and name what draws more"), [this]() {
			/**
			 * A layer or an override of a name that echoes so many times, and is split or not, as JSON.
			 */
			const auto Echoing = [](const TCHAR* const Name, const FString& Count, const bool bIsSplit, const TCHAR* const Generator = TEXT("\"Generator\": \"Rings\", ")) {
				return FString::Printf(TEXT("{\"Name\": \"%s\", %s\"Effects\": [{\"Kind\": \"Echo\", \"Count\": {%s}}%s]}"), Name, Generator, *Count, bIsSplit ? TEXT(", {\"Kind\": \"Split\"}") : TEXT(""));
			};

			const FString Eight = TEXT("\"Values\": [8]");
			const FString Plain = TEXT("{\"Name\": \"Plain\", \"Generator\": \"Rings\"}");
			const FString ToEight = TEXT("\"Phaser\": {\"Beats\": 4, \"Steps\": [{\"Value\": 2}, {\"Value\": 8}]}");
			const FString Full = Echoing(TEXT("Base"), Eight, true);

			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *Full)));
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s, %s]"), *Echoing(TEXT("A"), Eight, false), *Echoing(TEXT("B"), Eight, false), *Echoing(TEXT("C"), ToEight, false))));
			TestRefused(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Full, *Plain)),
				TEXT("Command.Uses[0].Layers draws 25 pictures a texel with its overrides; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its "
					 "light into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo."));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Echoing(TEXT("Base"), ToEight, true), *Plain)), TEXT("Command.Uses[0].Layers"));

			// A glitch parts a layer's colours as a split does, and the two together ask for no more than one of them.
			const FString Torn = TEXT("{\"Name\": \"Torn\", \"Generator\": \"Rings\", \"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [8]}}, {\"Kind\": \"Glitch\", \"Wet\": {\"Values\": [0]}}]}");
			const FString TornAndSplit = TEXT("{\"Name\": \"Both\", \"Generator\": \"Rings\", \"Effects\": [{\"Kind\": \"Split\"}, {\"Kind\": \"Echo\", \"Count\": {\"Values\": [8]}}, {\"Kind\": \"Glitch\"}, {\"Kind\": \"Glitch\"}]}");
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *Torn)));
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *TornAndSplit)));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Torn, *Plain)), TEXT("Command.Uses[0].Layers"));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *TornAndSplit, *Plain)), TEXT("Command.Uses[0].Layers"));

			/**
			 * A posterised layer of a name, with other effects, as JSON.
			 */
			const auto Stepped = [](const TCHAR* const Name, const TCHAR* const Others) {
				return FString::Printf(TEXT("{\"Name\": \"%s\", \"Generator\": \"Rings\", \"Effects\": [{\"Kind\": \"Posterise\"}%s]}"), Name, Others);
			};

			const TCHAR* const Split = TEXT(", {\"Kind\": \"Split\"}");
			const TCHAR* const SplitTwice = TEXT(", {\"Kind\": \"Split\"}, {\"Kind\": \"Echo\", \"Count\": {\"Values\": [2]}}");
			const TCHAR* const SplitThrice = TEXT(", {\"Kind\": \"Split\"}, {\"Kind\": \"Echo\", \"Count\": {\"Values\": [3]}}");
			const TCHAR* const FourTimes = TEXT(", {\"Kind\": \"Echo\", \"Count\": {\"Values\": [4]}}");
			const TCHAR* const FiveTimes = TEXT(", {\"Kind\": \"Echo\", \"Count\": {\"Values\": [5]}}");
			const TCHAR* const EightTimes = TEXT(", {\"Kind\": \"Echo\", \"Count\": {\"Values\": [8]}}");

			// The colour of a posterised layer is asked for at three places.
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *Stepped(TEXT("A"), EightTimes))));
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Stepped(TEXT("A"), FourTimes), *Stepped(TEXT("B"), FourTimes))));
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *Stepped(TEXT("A"), SplitTwice))));
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Stepped(TEXT("A"), Split), *Stepped(TEXT("B"), Split))));
			TestRefused(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s]"), *Stepped(TEXT("A"), SplitThrice))),
				TEXT("Command.Uses[0].Layers draws 27 pictures a texel with its overrides; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its "
					 "light into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo."));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s]"), *Stepped(TEXT("A"), FiveTimes), *Stepped(TEXT("B"), FiveTimes))), TEXT("Command.Uses[0].Layers"));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s, %s]"), *Stepped(TEXT("A"), Split), *Stepped(TEXT("B"), Split), *Stepped(TEXT("C"), Split))), TEXT("Command.Uses[0].Layers"));

			// An override's effects take the place of its layer's, up and down.
			const FString Bare = TEXT("{\"Name\": \"base\", \"Effects\": [{\"Kind\": \"Invert\"}]}");
			TestTaken(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [%s, %s], \"Overrides\": [%s]"), *Full, *Plain, *Bare)));

			ScreenPresets = {};
			FPerihelionScreenPreset Tide;
			Tide.Name = TEXT("Tide");
			Tide.Layers.SetNum(2);
			Tide.Layers[0].Name = TEXT("Base");
			Tide.Layers[1].Name = TEXT("Plain");
			ScreenPresets.Store(Tide);
			const FString Over = Echoing(TEXT("Base"), Eight, true, TEXT(""));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Preset\": \"Tide\"")));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Preset\": \"Tide\", \"Overrides\": [%s]"), *Over)), TEXT("Command.Uses[0].Preset"));

			/**
			 * The parameters that store Tide with some layers.
			 */
			const auto Storing = [](const FString& Layers) {
				return FString::Printf(TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"Tide\", \"Layers\": [%s]}]}}"), *Layers);
			};

			const FString Base = TEXT("{\"Name\": \"Base\", \"Generator\": \"Rings\"}");
			TestRefusedField(TEXT("SetScreenPresets"), Storing(Full + TEXT(", ") + Plain), TEXT("Command.Presets[0].Layers"));
			FPerihelionScreenUse Held;
			Held.Preset = TEXT("tide");
			Held.Surfaces = EPerihelionScreenSurfaces::Rails;
			Held.Overrides.AddDefaulted_GetRef().Name = TEXT("Base");
			Held.Overrides[0].Effects.SetNum(2);
			Held.Overrides[0].Effects[0].Kind = EPerihelionScreenEffectKind::Echo;
			Held.Overrides[0].Effects[0].Count.Values = {8};
			Held.Overrides[0].Effects[1].Kind = EPerihelionScreenEffectKind::Split;
			ScreenUses = {Held};
			TestTaken(TEXT("SetScreenPresets"), Storing(Base));
			TestRefused(TEXT("SetScreenPresets"), Storing(Base + TEXT(", ") + Plain),
				TEXT("Command.Presets[0].Layers draws 25 pictures a texel as the held use of Tide on Rails overrides it; a stack draws 24 at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three "
					 "where a Posterise cuts its light into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo."));
			ScreenUses.Reset();
			TestTaken(TEXT("SetScreenPresets"), Storing(Base + TEXT(", ") + Plain));
			ScreenPresets = {};
		});

		It(TEXT("pick panels by a selection and refuse one that picks none or turns them"), [this]() {
			/**
			 * A use of the booth's one panel with a selection's rules, as JSON.
			 */
			const auto Selecting = [](const TCHAR* const Rules) {
				return Showing(FString::Printf(TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\"}], \"Surfaces\": \"Booth\", \"Selection\": {%s}"), Rules));
			};

			TestTaken(TEXT("SetScreens"), Selecting(TEXT("\"Every\": 2")));
			TestRefused(TEXT("SetScreens"), Selecting(TEXT("\"Offset\": 1")), TEXT("Command.Uses[0].Selection.Offset is 1, and the entry names 1 panels, so it picks none."));
			TestRefusedField(TEXT("SetScreens"), Selecting(TEXT("\"bIsPanMirrored\": true")), TEXT("Command.Uses[0].Selection.bIsPanMirrored"));
			TestRefusedField(TEXT("SetScreens"), Selecting(TEXT("\"bIsTiltMirrored\": true")), TEXT("Command.Uses[0].Selection.bIsTiltMirrored"));
			TestTaken(TEXT("SetScreens"), Selecting(TEXT("\"Blocks\": 39")));
			TestRefusedField(TEXT("SetScreens"), Selecting(TEXT("\"Blocks\": 40")), TEXT("Command.Uses[0].Selection.Blocks"));
		});

		It(TEXT("take what the stage reports of the screens as it is, which leaves the desk as it was"), [this]() {
			ScreenPresets = {};
			FPerihelionScreenPreset Tide;
			Tide.Name = TEXT("Tide");
			FPerihelionScreenLayer& Base = Tide.Layers.AddDefaulted_GetRef();
			Base.Name = TEXT("Base");
			Base.Generator = EPerihelionScreenGenerator::Smoke;
			Base.Beats = 16.0;
			Base.Palette = {FPerihelionColor::Following(TEXT("Key")), FPerihelionColor::Hard(FLinearColor::White)};
			Base.Scale.Phaser.Steps.SetNum(2);
			Base.Scale.Phaser.Steps[0].Value = 1.0;
			Base.Scale.Phaser.Steps[1].Value = 2.0;
			Base.Effects.AddDefaulted_GetRef().Kind = EPerihelionScreenEffectKind::Split;
			ScreenPresets.Store(Tide);
			FPerihelionScreenUse Following;
			Following.Preset = TEXT("Tide");
			Following.Overrides.AddDefaulted_GetRef().Name = TEXT("Base");
			Following.Overrides[0].Level = FPerihelionNumbers::Hard(0.5);
			FPerihelionScreenUse Own;
			Own.Surfaces = EPerihelionScreenSurfaces::Rails;
			Own.Layers = Tide.Layers;
			Own.Selection.Every = 2;
			Own.PhaseAcross = 180.0;
			Own.Crossing.Kind = EPerihelionScreenCrossingKind::Wipe;
			Perihelion::FDesk Desk;
			Desk.SetScreenPresets({{Tide}});
			Desk.SetScreens({{Following, Own}});
			const FPerihelionStageState Before = Desk.State();

			if (!TestEqual(TEXT("Held"), Before.Screens.Num(), 2))
			{
				return;
			}

			FPerihelionScreens Again;

			for (const FPerihelionScreenUseState& Held : Before.Screens)
			{
				Again.Uses.Add(Held.Use);
			}

			TestTaken(TEXT("SetScreens"), FString::Printf(TEXT("{\"Command\": %s}"), *Written(Again)));
			TestTaken(TEXT("SetScreenPresets"), FString::Printf(TEXT("{\"Command\": %s}"), *Written(FPerihelionScreenPresets{Before.ScreenPresets})));

			// A push leaves out what is unset or empty.
			const TArray<uint8> Push = StatePush::WholeOf(Before);
			const FUTF8ToTCHAR PushText(reinterpret_cast<const UTF8CHAR*>(Push.GetData()), Push.Num());
			TSharedPtr<FJsonObject> Pushed;

			if (TestTrue(TEXT("The push parses"), FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(PushText.Length(), PushText.Get())), Pushed)))
			{
				for (const TSharedPtr<FJsonValue>& Held : Pushed->GetObjectField(TEXT("State"))->GetArrayField(TEXT("Screens")))
				{
					FString Use;
					FJsonSerializer::Serialize(Held->AsObject()->GetObjectField(TEXT("Use")).ToSharedRef(), TJsonWriterFactory<>::Create(&Use));
					TestTaken(TEXT("SetScreens"), FString::Printf(TEXT("{\"Command\": {\"Uses\": [%s]}}"), *Use));
				}
			}

			Desk.SetScreens(Again);
			FPerihelionStageState After = Desk.State();

			for (int32 Use = 0; Use < After.Screens.Num() && Use < Before.Screens.Num(); ++Use)
			{
				After.Screens[Use].Crossed = Before.Screens[Use].Crossed;
			}

			After.FlashForecast = Before.FlashForecast;
			TestTrue(TEXT("The state is the same but for how far a crossing has come"), After == Before);
			ScreenPresets = {};
		});

		It(TEXT("take no more uses than there are panels"), [this]() {
			TArray<FString> Uses;
			Uses.Init(TEXT("{\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\"}]}"), ScreenLimits::MostUses);
			TestTaken(TEXT("SetScreens"), FString::Printf(TEXT("{\"Command\": {\"Uses\": [%s]}}"), *FString::Join(Uses, TEXT(", "))));
			Uses.Add(FString(Uses[0]));
			TestRefusedField(TEXT("SetScreens"), FString::Printf(TEXT("{\"Command\": {\"Uses\": [%s]}}"), *FString::Join(Uses, TEXT(", "))), TEXT("Command.Uses"));
		});

		It(TEXT("store a screen preset with its layers, up to as many as the desk holds, and remove those stored alone"), [this]() {
			/**
			 * The parameters that store a stack of one layer under a name.
			 */
			const auto Named = [](const TCHAR* const Name) {
				return FString::Printf(TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"%s\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\"}]}]}}"), Name);
			};

			ScreenPresets = {};
			TestTaken(TEXT("SetScreenPresets"), Named(TEXT("Tide")));
			TestTaken(TEXT("SetScreenPresets"), Named(TEXT("Key")));
			TestRefusedField(TEXT("SetScreenPresets"), Named(TEXT("2nd")), TEXT("Command.Presets[0].Name"));
			TestRefusedField(TEXT("SetScreenPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"Tide\"}]}}"), TEXT("Command.Presets[0]"));
			TestRefusedField(TEXT("SetScreenPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"Tide\", \"Layers\": []}]}}"), TEXT("Command.Presets[0]"));
			TestRefusedField(TEXT("SetScreenPresets"), TEXT("{\"Command\": {\"Presets\": [{\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Rings\"}]}]}}"), TEXT("Command.Presets[0]"));

			for (int32 Preset = 0; Preset < FScreenPresets::MostStored; ++Preset)
			{
				StoreScreen(FString::Printf(TEXT("P%d"), Preset));
			}

			TestTaken(TEXT("SetScreenPresets"), Named(TEXT("p0")));
			TestRefusedField(TEXT("SetScreenPresets"), Named(TEXT("Tide")), TEXT("Command.Presets[0]"));
			TestTaken(TEXT("RemoveScreenPresets"), TEXT("{\"Command\": {\"Names\": [\"P0\", \"p1\"]}}"));
			TestRefusedField(TEXT("RemoveScreenPresets"), TEXT("{\"Command\": {\"Names\": [\"P0\", \"Tide\"]}}"), TEXT("Command.Names[1]"));
			ScreenPresets = {};
		});

		It(TEXT("refuse a field the command does not have, a parameter the function does not take and an enumerator its enum does not name"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Spin\": {\"Spin\": 1}}}]}}"), TEXT("Command.Fixtures[0].Parameters.Spin is no field"));
			TestRefused(TEXT("GetState"), TEXT("{\"Command\": {}}"), TEXT("Command is no parameter of GetState."));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Drone\"}}"), TEXT("Command.View is no enumerator"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"EPerihelionView_MAX\"}}"), TEXT("Command.View is no enumerator"));
		});
	});

	Describe(TEXT("A drawing"), [this]() {
		BeforeEach([this]() {
			ScreenPresets = {};
			ScreenUses.Reset();
			Drawings = {};
			Drawings.Store({TEXT("Few"), Lines(1)});
			Drawings.Store({TEXT("Many"), Lines(12)});
			DrawingsToCome.Reset();
		});

		It(TEXT("is shown by a layer that names one the desk holds, with all that moves it"), [this]() {
			TestTaken(TEXT("SetScreens"),
				Marking(TEXT("\"Drawing\": \"few\", \"Paint\": {\"Paint\": \"Luminance\"}, \"Draw\": {\"Phaser\": {\"Steps\": [{\"Value\": 0}, {\"Value\": 1}]}}, \"DrawOrder\": {\"DrawOrder\": \"Together\"}, \"Trace\": {\"Values\": [0.5]}, \"Outline\": "
							 "{\"Values\": [2]}, \"Fill\": {\"Values\": [0], \"Swing\": {\"Steps\": [{\"Value\": 0}, {\"Value\": 1}]}}, \"Elements\": [{\"Id\": \"mark\", \"Color\": {\"Color\": {\"Preset\": \"Key\"}}, \"Level\": {\"Values\": [0.5]}}, "
							 "{\"Id\": \"Mark\", \"Draw\": {\"Values\": [0]}}]")));
			TestTaken(TEXT("SetScreens"), Showing(TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\"}], \"Overrides\": [{\"Name\": \"Base\", \"Drawing\": \"Few\"}]")));
			TestRefused(TEXT("SetScreens"), Marking(TEXT("\"Drawing\": \"Logo\"")), TEXT("Command.Uses[0].Layers[0].Drawing is Logo, and the desk holds no drawing of that name."));
			TestRefused(TEXT("SetScreens"), Marking(TEXT("\"Level\": {\"Values\": [1]}")), TEXT("Command.Uses[0].Layers[0] gives no Drawing to show"));
			TestRefusedField(TEXT("SetScreens"), Drawing(TEXT("\"Drawing\": \"Few\"")), TEXT("Command.Uses[0].Layers[0].Drawing"));
		});

		It(TEXT("masks a layer of any generator that names one the desk holds, with what moves its shape"), [this]() {
			/**
			 * The parameters that mask a layer, the mask's fields as JSON.
			 */
			const auto Masking = [](const FString& Fields) {
				return Drawing(FString::Printf(TEXT("\"Mask\": {%s}"), *Fields));
			};
			const FString Mask = TEXT("Command.Uses[0].Layers[0].Mask");

			TestTaken(TEXT("SetScreens"),
				Masking(TEXT(
					"\"Drawing\": \"few\", \"bIsInverted\": {\"bIsInverted\": true}, \"Level\": {\"Values\": [0.5]}, \"Scale\": {\"Values\": [1.2]}, \"Rotation\": {\"Phaser\": {\"Steps\": [{\"Value\": 0}, {\"Value\": 90}]}}, \"DrawOrder\": {\"DrawOrder\": "
					"\"InTurn\"}, \"RevealKind\": {\"RevealKind\": \"FromCentre\"}, \"Trace\": {\"Values\": [0.5], \"Swing\": {\"Steps\": [{\"Value\": 0}, {\"Value\": 0.2}]}}")));
			TestTaken(TEXT("SetScreens"), Marking(TEXT("\"Drawing\": \"Few\", \"Mask\": {\"Drawing\": \"Few\"}")));

			for (const TCHAR* const Kind : {TEXT("Pixelate"), TEXT("Twirl"), TEXT("Warp"), TEXT("Glitch"), TEXT("ZoomPulse"), TEXT("Echo")})
			{
				TestTaken(TEXT("SetScreens"), Masking(FString::Printf(TEXT("\"Drawing\": \"Few\", \"Effects\": [{\"Kind\": \"%s\"}]"), Kind)));
			}

			for (const TCHAR* const Kind : {TEXT("HueShift"), TEXT("Threshold"), TEXT("Posterise"), TEXT("Invert"), TEXT("Strobe"), TEXT("Split")})
			{
				TestRefused(TEXT("SetScreens"), Masking(FString::Printf(TEXT("\"Drawing\": \"Few\", \"Effects\": [{\"Kind\": \"Echo\"}, {\"Kind\": \"%s\"}]"), Kind)),
					FString::Printf(TEXT("%s.Effects[1].Kind is %s, which works on colours or light, and a mask has neither. It takes Pixelate, Twirl, Warp, Glitch, ZoomPulse and Echo."), *Mask, Kind));
			}

			TestRefused(TEXT("SetScreens"), Masking(TEXT("\"Scale\": {\"Values\": [1.2]}")), Mask + TEXT(" gives no Drawing to mask with: it names one that SetScreenDrawings stored."));
			TestRefused(TEXT("SetScreens"), Masking(TEXT("\"Drawing\": \"Logo\"")), Mask + TEXT(".Drawing is Logo, and the desk holds no drawing of that name."));
			TestRefusedField(TEXT("SetScreens"), Masking(TEXT("\"Drawing\": \"Few\", \"Level\": {\"Values\": [1.5]}")), Mask + TEXT(".Level.Values[0]"));
			TestRefusedField(TEXT("SetScreens"), Masking(TEXT("\"Drawing\": \"Few\", \"Scale\": {\"Values\": [1, 2]}")), Mask + TEXT(".Scale.Values"));
			TestRefusedField(TEXT("SetScreens"), Masking(TEXT("\"Drawing\": \"Few\", \"Glow\": {\"Values\": [1]}")), Mask + TEXT(".Glow"));
			TestRefusedField(TEXT("SetScreens"), Masking(TEXT("\"Drawing\": \"Few\", \"Effects\": [{\"Kind\": \"Echo\"}, {\"Kind\": \"Echo\"}, {\"Kind\": \"Echo\"}, {\"Kind\": \"Echo\"}, {\"Kind\": \"Echo\"}]")), Mask + TEXT(".Effects"));
		});

		It(TEXT("masks a layer from an override too, which may leave it out, and in a preset"), [this]() {
			const FString Haze = TEXT("\"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\"}], \"Overrides\": [{\"Name\": \"Base\", \"Mask\": {%s}}]");
			TestTaken(TEXT("SetScreens"), Showing(Haze.Replace(TEXT("%s"), TEXT("\"Drawing\": \"Few\""))));
			TestTaken(TEXT("SetScreens"), Showing(Haze.Replace(TEXT("%s"), TEXT("\"Level\": {\"Values\": [0.5]}"))));
			TestRefusedField(TEXT("SetScreens"), Showing(Haze.Replace(TEXT("%s"), TEXT("\"Effects\": [{\"Kind\": \"Split\"}]"))), TEXT("Command.Uses[0].Overrides[0].Mask.Effects[0].Kind"));

			const FString Preset = TEXT("{\"Command\": {\"Presets\": [{\"Name\": \"Tide\", \"Layers\": [{\"Name\": \"Base\", \"Generator\": \"Smoke\", \"Mask\": {%s}}]}]}}");
			TestTaken(TEXT("SetScreenPresets"), Preset.Replace(TEXT("%s"), TEXT("\"Drawing\": \"Few\"")));
			TestRefusedField(TEXT("SetScreenPresets"), Preset.Replace(TEXT("%s"), TEXT("\"Drawing\": \"Logo\"")), TEXT("Command.Presets[0].Layers[0].Mask.Drawing"));
		});

		It(TEXT("counts in the pictures of the stack it masks a layer of, and the refusal names the mask"), [this]() {
			TestRefused(TEXT("SetScreens"), Drawing(TEXT("\"Mask\": {\"Drawing\": \"Many\", \"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [4]}}]}")),
				TEXT("Command.Uses[0].Layers draws 29 pictures a texel with its overrides, 29 of them in the layer Base, which a drawing masks; a stack draws 24 at most. Take out the Mask or the Echo of the Mask of Base, or have the Mask of Base show a "
					 "simpler drawing."));
		});

		It(TEXT("has elements changed that are named, each once, 32 of them at most"), [this]() {
			/**
			 * The parameters that change elements, the entries as JSON.
			 */
			const auto Changing = [](const FString& Entries) {
				return Marking(FString::Printf(TEXT("\"Drawing\": \"Few\", \"Elements\": [%s]"), *Entries));
			};

			TArray<FString> Entries;

			for (int32 Entry = 0; Entry < ScreenLimits::MostElements; ++Entry)
			{
				Entries.Add(FString::Printf(TEXT("{\"Id\": \"e%d\"}"), Entry));
			}

			TestTaken(TEXT("SetScreens"), Changing(FString::Join(Entries, TEXT(", "))));
			TestRefusedField(TEXT("SetScreens"), Changing(FString::Join(Entries, TEXT(", ")) + TEXT(", {\"Id\": \"more\"}")), TEXT("Command.Uses[0].Layers[0].Elements"));
			TestRefusedField(TEXT("SetScreens"), Changing(TEXT("{\"Id\": \"a\"}, {\"Id\": \"a\"}")), TEXT("Command.Uses[0].Layers[0].Elements[1].Id"));
			TestRefusedField(TEXT("SetScreens"), Changing(TEXT("{\"Id\": \"a\"}, {}")), TEXT("Command.Uses[0].Layers[0].Elements[1]"));
			TestRefusedField(TEXT("SetScreens"), Changing(FString::Printf(TEXT("{\"Id\": \"%s\"}"), *FString::ChrN(ScreenLimits::LongestElementId + 1, TEXT('a')))), TEXT("Command.Uses[0].Layers[0].Elements[0].Id"));
			TestRefusedField(TEXT("SetScreens"), Changing(TEXT("{\"Id\": \"a\", \"Level\": {\"Values\": [1.5]}}")), TEXT("Command.Uses[0].Layers[0].Elements[0].Level.Values[0]"));
			TestRefusedField(TEXT("SetScreens"), Changing(TEXT("{\"Id\": \"a\", \"Level\": {\"Values\": [0, 1]}}")), TEXT("Command.Uses[0].Layers[0].Elements[0].Level.Values"));
		});

		It(TEXT("is stored with a name and a text, four in a command and 32 on the desk"), [this]() {
			const FString Logo = TEXT("{\"Name\": \"Logo\", \"Svg\": \"<svg/>\"}");
			TestTaken(TEXT("SetScreenDrawings"), StoringDrawings(Logo));
			TestTaken(TEXT("SetScreenDrawings"), StoringDrawings(FString::Printf(TEXT("{\"Name\": \"Logo\", \"Svg\": \"%s\"}"), *FString::ChrN(SvgLimits::Characters, TEXT(' ')))));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(FString()), TEXT("Command.Drawings"));
			TestRefusedField(TEXT("SetScreenDrawings"), TEXT("{}"), TEXT("Command.Drawings"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"A\", \"Svg\": \"x\"}, {\"Name\": \"B\", \"Svg\": \"x\"}, {\"Name\": \"C\", \"Svg\": \"x\"}, {\"Name\": \"D\", \"Svg\": \"x\"}, {\"Name\": \"E\", \"Svg\": \"x\"}")),
				TEXT("Command.Drawings"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(Logo + TEXT(", {\"Svg\": \"<svg/>\"}")), TEXT("Command.Drawings[1]"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"Logo\"}")), TEXT("Command.Drawings[0]"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"1\", \"Svg\": \"<svg/>\"}")), TEXT("Command.Drawings[0].Name"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"Logo\", \"Svg\": 4}")), TEXT("Command.Drawings[0].Svg"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"Logo\", \"Svg\": \"\"}")), TEXT("Command.Drawings[0].Svg"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(FString::Printf(TEXT("{\"Name\": \"Logo\", \"Svg\": \"%s\"}"), *FString::ChrN(SvgLimits::Characters + 1, TEXT(' ')))), TEXT("Command.Drawings[0].Svg"));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(Logo + TEXT(", {\"Name\": \"LOGO\", \"Svg\": \"<svg/>\"}")), TEXT("Command.Drawings[1].Name"));

			while (Drawings.Num() < FScreenDrawings::MostStored)
			{
				Drawings.Store({FString::Printf(TEXT("Mark %d"), Drawings.Num()), Lines(1)});
			}

			TestTaken(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"few\", \"Svg\": \"<svg/>\"}")));
			TestRefusedField(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"few\", \"Svg\": \"<svg/>\"}, ") + Logo), TEXT("Command.Drawings[1]"));
		});

		It(TEXT("counts for the desk's room once it is removed, while a preset or a use shows it, and the refusal says which"), [this]() {
			for (int32 Mark = Drawings.Num(); Mark < FScreenDrawings::MostStored; ++Mark)
			{
				Drawings.Store({FString::Printf(TEXT("Mark %d"), Mark), Lines(1)});
			}

			FPerihelionScreenLayer Layer;
			Layer.Name = TEXT("Mark");
			Layer.Generator = EPerihelionScreenGenerator::Drawing;
			Layer.Drawing = TEXT("few");
			FPerihelionScreenPreset Preset;
			Preset.Name = TEXT("Tide");
			Preset.Layers = {Layer};
			ScreenPresets.Store(Preset);
			FPerihelionScreenUse& Use = ScreenUses.AddDefaulted_GetRef();
			Use.Surfaces = EPerihelionScreenSurfaces::Wings;
			Use.Preset = TEXT("Tide");
			FPerihelionScreenOverride& Override = Use.Overrides.AddDefaulted_GetRef();
			Override.Name = TEXT("Mark");
			Override.Drawing = TEXT("Many");
			Drawings.Remove(TEXT("Few"));
			Drawings.Remove(TEXT("Many"));
			const FString Logo = StoringDrawings(TEXT("{\"Name\": \"Logo\", \"Svg\": \"<svg/>\"}"));
			TestRefused(TEXT("SetScreenDrawings"), Logo, TEXT("Command.Drawings[0] is one drawing more than the desk holds, 32: remove one first. A removed one counts for as long as something shows it: Few in the preset Tide, Many in the held use on Wings."));
			// Under the name of a removed one the new drawing takes its place.
			TestTaken(TEXT("SetScreenDrawings"), StoringDrawings(TEXT("{\"Name\": \"few\", \"Svg\": \"<svg/>\"}")));
			Drawings.LetGo([](const FString& Name) {
				return Name.Equals(TEXT("Few"));
			});
			TestTaken(TEXT("SetScreenDrawings"), Logo);
		});

		It(TEXT("is removed by its name, from when the command that stores it was sent"), [this]() {
			TestTaken(TEXT("RemoveScreenDrawings"), TEXT("{\"Command\": {\"Names\": [\"FEW\"]}}"));
			TestRefusedField(TEXT("RemoveScreenDrawings"), TEXT("{\"Command\": {\"Names\": [\"Few\", \"Logo\"]}}"), TEXT("Command.Names[1]"));
			DrawingsToCome = {TEXT("Logo")};
			TestTaken(TEXT("RemoveScreenDrawings"), TEXT("{\"Command\": {\"Names\": [\"logo\"]}}"));
			TestRefusedField(TEXT("SetScreens"), Marking(TEXT("\"Drawing\": \"Logo\"")), TEXT("Command.Uses[0].Layers[0].Drawing"));
		});

		It(TEXT("holds a stack to the pictures it may draw, and names the layer, its pictures and what to take out"), [this]() {
			const FString Echo = TEXT("\"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [4]}}]");
			TestTaken(TEXT("SetScreens"), Marking(TEXT("\"Drawing\": \"Few\", ") + Echo));
			TestRefused(TEXT("SetScreens"), Marking(TEXT("\"Drawing\": \"Many\", ") + Echo),
				TEXT("Command.Uses[0].Layers draws 28 pictures a texel with its overrides, 28 of them in the layer Mark, which shows a drawing; a stack draws 24 at most. Take out the Echo of Mark, or have Mark show a simpler drawing."));
			TestRefused(TEXT("SetScreens"),
				Showing(TEXT("\"Layers\": [{\"Name\": \"Mark\", \"Generator\": \"Drawing\", \"Drawing\": \"Few\"}, {\"Name\": \"Haze\", \"Generator\": \"Smoke\", \"Effects\": [{\"Kind\": \"Echo\", \"Count\": {\"Values\": [8]}}, {\"Kind\": "
							 "\"Glitch\"}]}]")),
				TEXT("Command.Uses[0].Layers draws 26 pictures a texel with its overrides, 24 of them in the layer Haze; a stack draws 24 at most. Take out the Glitch or the Echo of Haze or a layer, or have Mark show a simpler drawing."));
			TestRefusedField(TEXT("SetScreens"), Showing(FString::Printf(TEXT("\"Layers\": [{\"Name\": \"Mark\", \"Generator\": \"Drawing\", \"Drawing\": \"Few\", %s}], \"Overrides\": [{\"Name\": \"mark\", \"Drawing\": \"Many\"}]"), *Echo)),
				TEXT("Command.Uses[0].Layers"));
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

	Describe(TEXT("The words"), [this]() {
		It(TEXT("are the same in an answer over HTTP, which gives an enumerator's display name, as in a request and a push, which give its name"), [this]() {
			TSet<const UEnum*> Enums;

			for (TFieldIterator<UFunction> Function(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Function; ++Function)
			{
				for (TFieldIterator<FProperty> Parameter(*Function); Parameter && Parameter->HasAnyPropertyFlags(CPF_Parm); ++Parameter)
				{
					CollectEnums(**Parameter, Enums);
				}
			}

			TestTrue(TEXT("The state's forecast is among them"), Enums.Contains(StaticEnum<EPerihelionFlashForecast>()));

			for (const UEnum* const Enum : Enums)
			{
				// The last is the maximum the engine adds.
				for (int32 Index = 0; Index < Enum->NumEnums() - 1; ++Index)
				{
					TestEqual(FString::Printf(TEXT("%s"), *Enum->GetNameByIndex(Index).ToString()), Enum->GetDisplayNameTextByIndex(Index).ToString(), Enum->GetNameStringByIndex(Index));
				}
			}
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
