#include "Misc/AutomationTest.h"

#include "Dom/JsonObject.h"
#include "Misc/Crc.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "UObject/Class.h"
#include "UObject/EnumProperty.h"
#include "UObject/UnrealType.h"

#include "PerihelionAnswer.h"
#include "PerihelionApi.h"
#include "PerihelionScreenEffectKind.h"
#include "PerihelionScreenLayer.h"
#include "PerihelionScreenUse.h"
#include "PerihelionStage.h"
#include "PerihelionStageState.h"
#include "Screens/WallNames.h"
#include "Stage/ColorPresets.h"
#include "Stage/CommandRanges.h"
#include "Stage/Names.h"
#include "Stage/RemoteControlGuard.h"
#include "Stage/ScreenDrawings.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenPresets.h"
#include "Stage/ScreenStackCost.h"
#include "Stage/StatePush.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What the stage actor offers a Remote Control client: its functions, its readable properties, its version and its path
 * in the map. What a request may then ask of them is `RemoteControlGuardSpec`'s.
 */
BEGIN_DEFINE_SPEC(FPerihelionStageSpec, "Perihelion.PerihelionStage", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * An enum's enumerators by name, without the `_MAX` the header adds.
 */
static FString EnumeratorsOf(const UEnum& Enum)
{
	TArray<FString> Names;

	for (int32 Index = 0; Index < Enum.NumEnums() - (Enum.ContainsExistingMax() ? 1 : 0); ++Index)
	{
		Names.Add(Enum.GetNameStringByIndex(Index));
	}

	return FString::Printf(TEXT("one of %s"), *FString::Join(Names, TEXT("|")));
}

/**
 * What a value of a property is on the wire: an optional's or an array's value,
 * a struct's fields by name, an enum's enumerators, a number's or a text's type.
 */
static FString KindOf(const FProperty& Property)
{
	if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Property))
	{
		return TEXT("optional ") + KindOf(*Optional->GetValueProperty());
	}

	if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Property))
	{
		return TEXT("array of ") + KindOf(*Array->Inner);
	}

	if (const FStructProperty* const Struct = CastField<FStructProperty>(&Property))
	{
		TArray<FString> Fields;

		for (TFieldIterator<FProperty> Field(Struct->Struct); Field; ++Field)
		{
			Fields.Add(Field->GetName() + TEXT(": ") + KindOf(**Field));
		}

		return FString::Printf(TEXT("{%s}"), *FString::Join(Fields, TEXT(", ")));
	}

	if (const FEnumProperty* const Enum = CastField<FEnumProperty>(&Property))
	{
		return EnumeratorsOf(*Enum->GetEnum());
	}

	if (const FByteProperty* const Byte = CastField<FByteProperty>(&Property); Byte && Byte->Enum)
	{
		return EnumeratorsOf(*Byte->Enum);
	}

	return Property.GetCPPType();
}

/**
 * The stage's Remote Control API as a client sees it, one line each: every function the stage
 * actor declares with its parameters and its answer, every property it lets be read, every range
 * the guard holds a number to, the refusal's body, the WebSocket messages and the push's form.
 */
static FString ApiDescription()
{
	TArray<FString> Lines;

	for (TFieldIterator<UFunction> Function(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Function; ++Function)
	{
		if (!Function->HasAnyFunctionFlags(FUNC_BlueprintCallable))
		{
			continue;
		}

		TArray<FString> Parameters;
		FString Answer = TEXT("nothing");

		for (TFieldIterator<FProperty> Parameter(*Function); Parameter && Parameter->HasAnyPropertyFlags(CPF_Parm); ++Parameter)
		{
			if (Parameter->HasAnyPropertyFlags(CPF_ReturnParm))
			{
				Answer = KindOf(**Parameter);
			}
			else
			{
				Parameters.Add(Parameter->GetName() + TEXT(": ") + KindOf(**Parameter));
			}
		}

		Lines.Add(FString::Printf(TEXT("call %s(%s) answers %s"), *Function->GetName(), *FString::Join(Parameters, TEXT(", ")), *Answer));
	}

	for (TFieldIterator<FProperty> Property(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Property; ++Property)
	{
		if (Property->HasAllPropertyFlags(CPF_BlueprintVisible | CPF_BlueprintReadOnly))
		{
			Lines.Add(FString::Printf(TEXT("read %s: %s"), *Property->GetName(), *KindOf(**Property)));
		}
	}

	for (const Perihelion::CommandRanges::FDeclared& Declared : Perihelion::CommandRanges::All())
	{
		FString Bound;

		if (const Perihelion::CommandRanges::FRange* const Range = Declared.Bound.TryGet<Perihelion::CommandRanges::FRange>())
		{
			Bound = FString::Printf(TEXT("%.17g to %.17g"), Range->Lowest, Range->Highest);
		}
		else if (const Perihelion::CommandRanges::FRefused* const Refused = Declared.Bound.TryGet<Perihelion::CommandRanges::FRefused>())
		{
			Bound = FString::Printf(TEXT("refused: %s"), Refused->Reason);
		}
		else if (const Perihelion::CommandRanges::FPresetName* const Preset = Declared.Bound.TryGet<Perihelion::CommandRanges::FPresetName>())
		{
			const TPair<const TCHAR*, int32> Kinds[] = {{TEXT("colour preset"), Perihelion::FColorPresets::MostStored}, {TEXT("screen preset"), Perihelion::FScreenPresets::MostStored}, {TEXT("drawing"), Perihelion::FScreenDrawings::MostStored}};
			const TPair<const TCHAR*, int32>& Kind = Kinds[static_cast<int32>(Preset->Kind)];
			const TCHAR* const Uses[] = {TEXT("any the desk holds"), TEXT("any but the palette's"), TEXT("one the Director stored")};
			Bound = FString::Printf(TEXT("a %s's name of %d characters at most, %s, of %d at most"), Kind.Key, Perihelion::Names::Longest, Uses[static_cast<int32>(Preset->Use)], Kind.Value);
		}
		else if (const Perihelion::CommandRanges::FFreeText* const Text = Declared.Bound.TryGet<Perihelion::CommandRanges::FFreeText>())
		{
			Bound = FString::Printf(TEXT("a text of %d characters at most"), Text->Longest);
		}
		else if (Declared.Bound.IsType<Perihelion::CommandRanges::FArtistName>())
		{
			Bound = FString::Printf(TEXT("an artist's name of %d characters at most, composed, with something to see"), Perihelion::WallNames::Longest);
		}
		else if (Declared.Bound.IsType<Perihelion::CommandRanges::FDigest>())
		{
			Bound = FString::Printf(TEXT("%d small hexadecimal digits"), Perihelion::CommandRanges::FDigest::Digits);
		}
		else if (const Perihelion::CommandRanges::FRangeOrOff* const OrOff = Declared.Bound.TryGet<Perihelion::CommandRanges::FRangeOrOff>())
		{
			Bound = FString::Printf(TEXT("0 or %.17g to %.17g"), OrOff->Range.Lowest, OrOff->Range.Highest);
		}
		else if (Declared.Bound.IsType<Perihelion::CommandRanges::FLayerName>())
		{
			Bound = FString::Printf(TEXT("a layer's name of %d characters at most"), Perihelion::Names::Longest);
		}
		else
		{
			Bound = Declared.Bound.IsType<Perihelion::CommandRanges::FWrapped>() ? TEXT("wrapped") : TEXT("a head of its group");
		}

		Lines.Add(FString::Printf(TEXT("range %s: %s"), *Declared.Pattern, *Bound));
	}

	FPerihelionScreenLayer Layer;
	Layer.Effects.SetNum(1);
	const UEnum& Kinds = *StaticEnum<EPerihelionScreenEffectKind>();
	TArray<FString> Counts;

	for (int32 Place = 0; Place < Kinds.NumEnums() - 1; ++Place)
	{
		Layer.Effects[0].Kind = static_cast<EPerihelionScreenEffectKind>(Kinds.GetValueByIndex(Place));
		Counts.Add(FString::Printf(TEXT("%s %d"), *Kinds.GetNameStringByIndex(Place), Perihelion::ScreenStackCost::PicturesOf({Layer}, {}, {})[0]));
	}

	Lines.Add(FString::Printf(TEXT("a stack draws %d pictures at most, a layer with an effect: %s"), Perihelion::ScreenLimits::MostPictures, *FString::Join(Counts, TEXT(", "))));
	Lines.Add(TEXT("refusal ") + Perihelion::RemoteControlGuard::BodyOf({TEXT("<why>"), FString(TEXT("<field>"))}));
	Lines.Add(TEXT("messages ") + FString::Join(GetDefault<APerihelionStage>()->GetApi().WebSocketMessages, TEXT(", ")));

	const TArray<uint8> Push = Perihelion::StatePush::WholeOf(FPerihelionStageState());
	const FUTF8ToTCHAR Json(reinterpret_cast<const UTF8CHAR*>(Push.GetData()), Push.Num());
	TSharedPtr<FJsonObject> Pushed;
	FJsonSerializer::Deserialize(TJsonReaderFactory<>::Create(FString(Json.Length(), Json.Get())), Pushed);
	TArray<FString> Keys;

	if (Pushed)
	{
		for (const auto& Entry : Pushed->Values)
		{
			Keys.Add(FString(Entry.Key));
		}

		Keys.Sort();
	}

	Lines.Add(FString::Printf(TEXT("push %s with %s"), Pushed ? *Pushed->GetStringField(TEXT("Type")) : TEXT("unreadable"), *FString::Join(Keys, TEXT(", "))));

	return FString::Join(Lines, TEXT("\n"));
}

/**
 * Tests that the stage actor answers the function of this name,
 * which takes nothing, remotely and with the struct given.
 */
void TestAnswers(const TCHAR* const Name, const UScriptStruct& Answer)
{
	const UFunction* const Function = APerihelionStage::StaticClass()->FindFunctionByName(Name);

	if (!TestNotNull(Name, Function))
	{
		return;
	}

	TestTrue(FString::Printf(TEXT("%s is callable remotely"), Name), Function->HasAllFunctionFlags(FUNC_BlueprintCallable | FUNC_Public));
	TestEqual(FString::Printf(TEXT("%s's parameters, its answer alone"), Name), static_cast<int32>(Function->NumParms), 1);

	const FStructProperty* const Return = CastField<FStructProperty>(Function->GetReturnProperty());
	TestTrue(FString::Printf(TEXT("%s answers %s"), Name, *Answer.GetName()), Return != nullptr && Return->Struct == &Answer);
}

/**
 * Why the API's fingerprint is not the one set for its version, naming
 * the version to raise to and the fingerprint to add; none where it is.
 */
static TOptional<FString> ApiFingerprintError()
{
	const FString Description = ApiDescription();
	const uint32 Fingerprint = FCrc::StrCrc32(*Description);

	// The fingerprint each version was set for: a change to the API raises
	// `APerihelionStage::ApiVersion` and adds its fingerprint here.
	const TMap<int32, uint32> Fingerprints = {
		{1, 0x230CBDAEu},
		{2, 0x75C6FCCBu},
		{3, 0xC54BCB64u},
		{4, 0x35EADB19u},
		{5, 0x6FBEE563u},
		{6, 0xBAA8B703u},
		{7, 0x4740C6DBu},
		{8, 0x2BC77E64u},
		{9, 0xF17FDC80u},
		{10, 0x29BED11Cu},
		{11, 0x03DBC4EEu},
		{12, 0x27E44C24u},
		{13, 0x5EBD3873u},
		{14, 0xBB36CA9Au},
		{15, 0x2E1EC32Du},
		{16, 0x726B9318u},
		{17, 0x0F12ADA7u},
	};

	const uint32* const Expected = Fingerprints.Find(APerihelionStage::ApiVersion);

	if (Expected && *Expected == Fingerprint)
	{
		return {};
	}

	return FString::Printf(TEXT("The API's fingerprint is 0x%08X, %s version %d: a client would see the change, so raise APerihelionStage::ApiVersion and add {%d, 0x%08Xu} here. The API as described:\n%s"), Fingerprint,
		Expected ? TEXT("not the one set for") : TEXT("and none is set for"), APerihelionStage::ApiVersion, APerihelionStage::ApiVersion + (Expected ? 1 : 0), Fingerprint, *Description);
}

END_DEFINE_SPEC(FPerihelionStageSpec)

void FPerihelionStageSpec::Define()
{
	Describe(TEXT("Remote Control surface"), [this]() {
		It(TEXT("takes each command as a public, Blueprint-callable function of one struct named Command, answering nothing but whether the flicker limit holds back what may flash"), [this]() {
			for (const TCHAR* const Name : {TEXT("SetTransport"), TEXT("Release"), TEXT("SetShow"), TEXT("SetFixtures"), TEXT("SetTrusses"), TEXT("SetLasers"), TEXT("SetStrobes"), TEXT("SetPixelLines"), TEXT("SetColorPresets"), TEXT("RemoveColorPresets"),
					 TEXT("SetScreens"), TEXT("SetScreenPresets"), TEXT("RemoveScreenPresets"), TEXT("SetScreenDrawings"), TEXT("RemoveScreenDrawings"), TEXT("SetFlashes"), TEXT("SetView"), TEXT("NextAct"), TEXT("StartShow"), TEXT("SkipOpening"),
					 TEXT("LoadTrack"), TEXT("UnloadTrack")})
			{
				const UFunction* const Function = APerihelionStage::StaticClass()->FindFunctionByName(Name);

				if (!TestNotNull(Name, Function))
				{
					continue;
				}

				TestTrue(FString::Printf(TEXT("%s is callable remotely"), Name), Function->HasAllFunctionFlags(FUNC_BlueprintCallable | FUNC_Public));
				const bool bMayFlash = TArrayView<const TCHAR* const>({TEXT("SetShow"), TEXT("SetFixtures"), TEXT("SetStrobes"), TEXT("SetPixelLines"), TEXT("SetColorPresets"), TEXT("SetScreens"), TEXT("SetScreenPresets"), TEXT("SetScreenDrawings")})
										   .ContainsByPredicate([Name](const TCHAR* const Other) {
					return FCString::Strcmp(Name, Other) == 0;
				});
				const FStructProperty* const Return = CastField<FStructProperty>(Function->GetReturnProperty());
				TestEqual(FString::Printf(TEXT("%s's parameters, its answer among them"), Name), static_cast<int32>(Function->NumParms), bMayFlash ? 2 : 1);
				TestTrue(FString::Printf(TEXT("%s's answer"), Name), bMayFlash ? Return && Return->Struct == FPerihelionAnswer::StaticStruct() : !Function->GetReturnProperty());

				const FStructProperty* const Command = CastField<FStructProperty>(Function->FindPropertyByName(TEXT("Command")));
				TestNotNull(FString::Printf(TEXT("%s's Command struct"), Name), Command);
			}
		});

		It(TEXT("answers GetState with the stage's state, taking nothing"), [this]() {
			TestAnswers(TEXT("GetState"), *FPerihelionStageState::StaticStruct());
		});

		It(TEXT("answers GetApi with the API's version and the stage's own WebSocket messages, taking nothing"), [this]() {
			TestAnswers(TEXT("GetApi"), *FPerihelionApi::StaticStruct());

			const FPerihelionApi Api = GetDefault<APerihelionStage>()->GetApi();
			TestEqual(TEXT("Version"), Api.Version, APerihelionStage::ApiVersion);
			TestEqual(TEXT("WebSocket messages"), FString::Join(Api.WebSocketMessages, TEXT(", ")), FString(TEXT("stage.subscribe, stage.unsubscribe, stage.setScreenDrawings")));
		});

		It(TEXT("raises the API's version with every change a client would see, which changes the API's fingerprint"), [this]() {
			if (const TOptional<FString> Error = ApiFingerprintError())
			{
				AddError(*Error);
			}
		});

		It(TEXT("lets Seconds, View and ControlSource be read and never written"), [this]() {
			for (const TCHAR* const Name : {TEXT("Seconds"), TEXT("View"), TEXT("ControlSource")})
			{
				const FProperty* const Property = APerihelionStage::StaticClass()->FindPropertyByName(Name);

				if (!TestNotNull(Name, Property))
				{
					continue;
				}

				TestTrue(FString::Printf(TEXT("%s is read-only"), Name), Property->HasAllPropertyFlags(CPF_BlueprintVisible | CPF_BlueprintReadOnly | CPF_EditConst));
#if WITH_METADATA
				// Remote Control in the editor's binary reads a private property only where
				// it allows private access (RemoteControlModule.cpp, IsPropertyAllowed).
				TestTrue(FString::Printf(TEXT("%s is visible to Remote Control"), Name), Property->GetBoolMetaData(TEXT("AllowPrivateAccess")) || !Property->HasAnyPropertyFlags(CPF_NativeAccessSpecifierPrivate));
#endif
			}
		});

		It(TEXT("stands at one fixed object path in the stage map"), [this]() {
			TestEqual(TEXT("Object path"), APerihelionStage::ObjectPath(), FString(TEXT("/Game/Maps/Stage.Stage:PersistentLevel.PerihelionStage")));
		});
	});
}

#endif
