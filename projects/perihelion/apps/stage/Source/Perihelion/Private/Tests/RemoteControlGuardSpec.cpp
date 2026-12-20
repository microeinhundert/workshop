#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "RCAllowedRemoteFunctionCall.h"
#include "RCAllowedRemoteFunctionCallUtilities.h"
#include "RemoteControlSettings.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/UnrealType.h"

#include "PerihelionFixtureGroup.h"
#include "PerihelionStage.h"
#include "ShowFrame.h"
#include "Stage/CommandRanges.h"
#include "Stage/RemoteControlGuard.h"

#if WITH_DEV_AUTOMATION_TESTS

BEGIN_DEFINE_SPEC(FRemoteControlGuardSpec, "Perihelion.RemoteControlGuard", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/** A JSON text as an object. */
TSharedPtr<FJsonObject> Parse(const FString& Json)
{
	TSharedPtr<FJsonObject> Object;
	FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::Create(Json), Object);
	TestNotNull(*FString::Printf(TEXT("%s parses"), *Json), Object.Get());

	return Object;
}

/** Why the guard refuses parameters for a function of the stage, none where it takes them. */
TOptional<FString> RefusalOf(const TCHAR* Function, const FString& Parameters)
{
	const TSharedPtr<FJsonObject> Object = Parse(Parameters);

	return Object ? Perihelion::RemoteControlGuard::RefusalOf(*APerihelionStage::StaticClass()->FindFunctionByName(Function), *Object) : TOptional<FString>(TEXT("unparsed"));
}

/** Tests that the guard takes a function's parameters. */
void TestTaken(const TCHAR* Function, const FString& Parameters)
{
	const TOptional<FString> Refusal = RefusalOf(Function, Parameters);
	TestFalse(FString::Printf(TEXT("%s takes %s, refused: %s"), Function, *Parameters, *Refusal.Get(FString())), Refusal.IsSet());
}

/** Tests that the guard refuses a function's parameters with an answer that holds a text, such as the path of the field. */
void TestRefused(const TCHAR* Function, const FString& Parameters, const FString& Naming)
{
	const TOptional<FString> Refusal = RefusalOf(Function, Parameters);

	if (TestTrue(FString::Printf(TEXT("%s refuses %s"), Function, *Parameters), Refusal.IsSet()))
	{
		TestTrue(FString::Printf(TEXT("\"%s\" names %s"), **Refusal, *Naming), Refusal->Contains(Naming));
	}
}

/** Whether Remote Control's lists of callable functions let a function of an object be called, as every call's check asks them. */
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

/** The patterns of every number a function's parameters hold, as `CommandRanges` names them; a colour's channels are the guard's own rule. */
static void CollectNumbers(const FProperty& Field, const FString& Pattern, TSet<FString>& Patterns)
{
	if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
	{
		CollectNumbers(*Optional->GetValueProperty(), Pattern, Patterns);
	}
	else if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
	{
		CollectNumbers(*Array->Inner, Pattern + TEXT("[]"), Patterns);
	}
	else if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
	{
		if (Struct->Struct != TBaseStructure<FLinearColor>::Get())
		{
			for (TFieldIterator<FProperty> Inner(Struct->Struct); Inner; ++Inner)
			{
				CollectNumbers(**Inner, Pattern + TEXT(".") + Inner->GetName(), Patterns);
			}
		}
	}
	else if (const FNumericProperty* const Numeric = CastField<FNumericProperty>(&Field); Numeric && !Numeric->IsEnum())
	{
		Patterns.Add(Pattern);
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

		It(TEXT("are the stage actor's own nine, and none of what it inherits"), [this]() {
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

			TestEqual(TEXT("The stage's own functions"), Own, 9);
			TestEqual(TEXT("The project's list"), GetDefault<URemoteControlSettings>()->CustomAllowedRemoteFunctionCalls.Num(), 9);

			for (const TCHAR* const Inherited : {TEXT("K2_DestroyActor"), TEXT("SetActorHiddenInGame"), TEXT("SetActorTickEnabled")})
			{
				TestFalse(FString::Printf(TEXT("%s is not callable on the stage"), Inherited), IsCallable(Stage, Inherited));
			}

			TestFalse(TEXT("K2_DestroyActor is not callable on another actor"), IsCallable(*GetDefault<AActor>(), TEXT("K2_DestroyActor")));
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
			const auto Read = [](const FString& ObjectPath, const TCHAR* const Property) {
				return RemoteControlGuard::RefusalOf(TEXT("/remote/object/property"), EHttpServerRequestVerbs::VERB_PUT, FString::Printf(TEXT("{\"objectPath\": \"%s\", \"propertyName\": \"%s\", \"access\": \"READ_ACCESS\"}"), *ObjectPath, Property));
			};

			for (const TCHAR* const State : {TEXT("Seconds"), TEXT("View"), TEXT("ControlSource"), TEXT("controlsource")})
			{
				const TOptional<FString> Refusal = Read(StagePath, State);
				TestFalse(FString::Printf(TEXT("The stage's %s is read, refused: %s"), State, *Refusal.Get(FString())), Refusal.IsSet());
			}

			// What the stage inherits or keeps for itself, another actor's property, every property at once and an object that is not there.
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
				const TOptional<FString> Refusal = Read(Request.Key, Request.Value);

				if (TestTrue(FString::Printf(TEXT("A read of '%s' on %s refused"), Request.Value, *Request.Key), Refusal.IsSet()))
				{
					TestTrue(FString::Printf(TEXT("\"%s\" names what is read"), **Refusal), Refusal->Contains(TEXT("only the stage actor's Seconds, View and ControlSource are read")));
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
			TestTaken(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": 383}, \"Parameters\": {\"Pan\": {\"Pan\": -180}, \"Dimmer\": {}, \"Color\": {\"Color\": {\"R\": 1, \"G\": 0, \"B\": 0.5, \"A\": 7}}}}, "
												"{\"Group\": {\"Group\": \"BackRow\"}, \"Index\": {\"Index\": 4}, \"Parameters\": {\"Zoom\": {\"Zoom\": 90}}}]}}"));
			TestTaken(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Crane\", \"Yaw\": 4000, \"Pitch\": -75, \"Zoom\": 7}}"));
			TestTaken(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": -12.5, \"bIsPlaying\": false, \"Rate\": 0}}"));
			TestTaken(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 6, \"Parameters\": {\"Tilt\": {\"Tilt\": 45}}}], \"Flown\": [{\"Index\": 19, \"Parameters\": {\"Travel\": {\"Travel\": 1}}}]}}"));
			TestTaken(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Act\": 5}}, \"Screens\": {\"Look\": {\"Look\": \"Rings\"}}, \"Effects\": {\"JetMask\": {\"JetMask\": 63}}}}"));
			TestTaken(TEXT("Release"), TEXT("{\"Command\": {\"Channels\": [\"Fixtures\", \"Lasers\"]}}"));
			TestTaken(TEXT("GetState"), TEXT("{}"));
		});

		It(TEXT("refuse an optional field as a bare value, the form Remote Control would drop without a word"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Dimmer\": 1}}]}}"), TEXT("Command.Fixtures[0].Parameters.Dimmer is optional"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Clock\": {\"Act\": {\"Bar\": 4}}}}"), TEXT("Command.Clock.Act is optional"));
		});

		It(TEXT("refuse a number outside its field's range, naming the field"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{}, {}, {}, {\"Parameters\": {\"Pan\": {\"Pan\": 400}}}]}}"), TEXT("Command.Fixtures[3].Parameters.Pan is 400"));
			TestRefused(TEXT("SetFixtures"), FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {\"Id\": %d}}]}}"), FixtureCount), FString::Printf(TEXT("Command.Fixtures[0].Id is %d"), FixtureCount));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Gap\": {\"Gap\": 10}}]}}"), TEXT("Command.Lasers[0].Gap is 10"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 26}]}}"), TEXT("Command.Lasers[0].Index is 26"));
			TestTaken(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 25}, {\"Bank\": {\"Bank\": \"Gaps\"}, \"Gap\": {\"Gap\": 9}}, {\"Bank\": {\"Bank\": \"Wing\"}}]}}"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{}, {\"Bank\": {\"Bank\": \"Upper\"}, \"Gap\": {\"Gap\": 3}}]}}"), TEXT("Command.Lasers[1].Gap names a gap column, whose projectors are in the bank Gaps, not Upper."));
			TestRefused(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Rails\": [{\"Index\": 7}]}}"), TEXT("Command.Rails[0].Index is 7"));
			TestRefused(TEXT("SetTrusses"), TEXT("{\"Command\": {\"Flown\": [{\"Index\": 19, \"Parameters\": {\"Height\": {\"Height\": -1}}}]}}"), TEXT("Command.Flown[0].Parameters.Height is -1"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"Zoom\": 0.5}}"), TEXT("Command.Zoom is 0.5"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Screens\": {\"WallLevel\": {\"WallLevel\": 1.2}}}}"), TEXT("Command.Screens.WallLevel is 1.2"));
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Rate\": -1}}"), TEXT("Command.Rate is -1"));
			TestRefused(TEXT("SetShow"), TEXT("{\"Command\": {\"Palette\": {\"Primary\": {\"Primary\": {\"R\": 2, \"G\": 0, \"B\": 0}}}}}"), TEXT("Command.Palette.Primary.R is 2"));
		});

		It(TEXT("take a group's last head by its index and refuse the index past it, naming the group and its size"), [this]() {
			const UEnum* const Groups = StaticEnum<EPerihelionFixtureGroup>();

			for (int32 Group = 0; Group < FixtureGroupCount; ++Group)
			{
				const FString Name = Groups->GetNameStringByValue(Group);
				const int32 Size = FixtureGroupSizes[Group];
				const auto Entry = [&Name](const int32 Index) {
					return FString::Printf(TEXT("{\"Command\": {\"Fixtures\": [{\"Id\": {}}, {\"Group\": {\"Group\": \"%s\"}, \"Index\": {\"Index\": %d}, \"Parameters\": {\"Dimmer\": {\"Dimmer\": 1}}}]}}"), *Name, Index);
				};

				TestTaken(TEXT("SetFixtures"), Entry(Size - 1));
				TestRefused(TEXT("SetFixtures"), Entry(Size), FString::Printf(TEXT("Command.Fixtures[1].Index is %d, past the last head of %s, whose %d heads are 0 to %d."), Size, *Name, Size, Size - 1));
			}
		});

		It(TEXT("refuse a number that is not finite, a fraction for a whole number and the wrong kind of value"), [this]() {
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"Seconds\": 1e999}}"), TEXT("Command.Seconds is not a finite number"));
			TestRefused(TEXT("SetLasers"), TEXT("{\"Command\": {\"Lasers\": [{\"Index\": 1.5}]}}"), TEXT("Command.Lasers[0].Index is 1.5"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"Pitch\": \"up\"}}"), TEXT("Command.Pitch is a string"));
			TestRefused(TEXT("SetTransport"), TEXT("{\"Command\": {\"bIsPlaying\": 1}}"), TEXT("Command.bIsPlaying is a number"));
		});

		It(TEXT("refuse a field the command does not have, a parameter the function does not take and an enumerator its enum does not name"), [this]() {
			TestRefused(TEXT("SetFixtures"), TEXT("{\"Command\": {\"Fixtures\": [{\"Parameters\": {\"Spin\": {\"Spin\": 1}}}]}}"), TEXT("Command.Fixtures[0].Parameters.Spin is no field"));
			TestRefused(TEXT("GetState"), TEXT("{\"Command\": {}}"), TEXT("GetState takes no parameter Command"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"Drone\"}}"), TEXT("Command.View is no enumerator"));
			TestRefused(TEXT("SetView"), TEXT("{\"Command\": {\"View\": \"EPerihelionView_MAX\"}}"), TEXT("Command.View is no enumerator"));
		});
	});

	Describe(TEXT("The ranges"), [this]() {
		It(TEXT("declare every number the stage's functions take, and nothing else"), [this]() {
			TSet<FString> Numbers;

			for (TFieldIterator<UFunction> Function(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Function; ++Function)
			{
				for (TFieldIterator<FProperty> Parameter(*Function); Parameter && Parameter->HasAnyPropertyFlags(CPF_Parm) && !Parameter->HasAnyPropertyFlags(CPF_ReturnParm); ++Parameter)
				{
					CollectNumbers(**Parameter, Function->GetName() + TEXT(".") + Parameter->GetName(), Numbers);
				}
			}

			TSet<FString> Declared;

			for (const CommandRanges::FDeclared& Declaration : CommandRanges::All())
			{
				Declared.Add(Declaration.Pattern);
				TestTrue(FString::Printf(TEXT("%s is a number of a command"), *Declaration.Pattern), Numbers.Contains(Declaration.Pattern));
			}

			for (const FString& Number : Numbers)
			{
				TestTrue(FString::Printf(TEXT("%s has a declared range"), *Number), Declared.Contains(Number));
			}
		});
	});
}

#endif
