#include "Stage/RemoteControlGuard.h"

#include "Backends/JsonStructDeserializerBackend.h"
#include "Dom/JsonObject.h"
#include "HttpRequestHandler.h"
#include "HttpServerRequest.h"
#include "HttpServerResponse.h"
#include "IWebRemoteControlModule.h"
#include "Logging/StructuredLog.h"
#include "Misc/WildcardString.h"
#include "Modules/ModuleManager.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "RCAllowedRemoteFunctionCall.h"
#include "RCAllowedRemoteFunctionCallUtilities.h"
#include "RemoteControlSettings.h"
#include "RemoteControlWebsocketRoute.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"
#include "Serialization/MemoryReader.h"
#include "StructDeserializer.h"
#include "UObject/EnumProperty.h"
#include "UObject/StructOnScope.h"
#include "UObject/UnrealType.h"

#include "PerihelionColor.h"
#include "PerihelionFixtureGroup.h"
#include "PerihelionLaserBank.h"
#include "PerihelionStage.h"
#include "Stage/CommandRanges.h"
#include "Stage/CommandRules.h"
#include "Stage/DrawingMessage.h"
#include "Stage/DrawingQueue.h"
#include "Stage/ScreenStackRules.h"
#include "Stage/StageLog.h"
#include "Stage/StoredPresets.h"

namespace Perihelion::RemoteControlGuard
{
	namespace
	{
		/**
		 * The route that lists Remote Control's routes, which a client
		 * may read. Beside this one it reaches only the two below.
		 */
		const FStringView InfoRoute = TEXTVIEW("/remote/info");

		/**
		 * The route that calls a function of an object, which a client may use on the stage actor (`RefusalOfCall`).
		 */
		const FStringView CallRoute = TEXTVIEW("/remote/object/call");

		/**
		 * The route that reads a property of an object, which a
		 * client may use for the stage's state (`RefusalOfProperty`).
		 */
		const FStringView PropertyRoute = TEXTVIEW("/remote/object/property");

		/**
		 * The WebSocket messages that reach objects without passing Remote Control's router
		 * (`WebSocketMessageHandler.cpp`, `RegisterRoutes`).
		 */
		constexpr const TCHAR* UnroutedMessages[] = {
			TEXT("object.call"),
			TEXT("preset.property.modify"),
			TEXT("preset.register"),
			TEXT("preset.unregister"),
			TEXT("preset.transient.autodestroy"),
			TEXT("actors.register"),
			TEXT("actors.unregister"),
			TEXT("transaction.begin"),
			TEXT("transaction.end"),
		};

		/**
		 * The header Remote Control marks a request with that a WebSocket
		 * message or a batch wraps (WebRemoteControlInternalUtils.h).
		 */
		const FString WrappedRequestHeader = TEXT("UE-Wrapped-Request");

		/**
		 * The handle of the preprocessor while it is registered.
		 */
		FDelegateHandle PreprocessorHandle;

		/**
		 * One field of a JSON object as the engine keeps it: its key in the engine's shared string, and its value.
		 */
		using FJsonEntry = TPair<FJsonObject::FStringType, TSharedPtr<FJsonValue>>;

		/**
		 * A JSON value's kind, as an answer names it.
		 */
		const TCHAR* KindOf(const FJsonValue& Value)
		{
			switch (Value.Type)
			{
				case EJson::String:
					return TEXT("a string");
				case EJson::Number:
					return TEXT("a number");
				case EJson::Boolean:
					return TEXT("a boolean");
				case EJson::Array:
					return TEXT("an array");
				case EJson::Object:
					return TEXT("an object");
				default:
					return TEXT("null");
			}
		}

		/**
		 * The field of a struct a JSON key names, compared as Remote Control does, without regard to case.
		 */
		const FProperty* FieldOf(const UStruct& Struct, const FString& Key)
		{
			for (TFieldIterator<FProperty> Field(&Struct); Field; ++Field)
			{
				if (Field->GetName().Equals(Key, ESearchCase::IgnoreCase))
				{
					return *Field;
				}
			}

			return nullptr;
		}

		/**
		 * The enum a field holds one enumerator of, none where it holds something else.
		 */
		const UEnum* EnumOf(const FProperty& Field)
		{
			if (const FEnumProperty* const Enum = CastField<FEnumProperty>(&Field))
			{
				return Enum->GetEnum();
			}

			const FByteProperty* const Byte = CastField<FByteProperty>(&Field);

			return Byte ? Byte->Enum.Get() : nullptr;
		}

		TSharedRef<FJsonObject> WithoutDefaults(const UStruct& Struct, const FJsonObject& Object);

		/**
		 * A field's value without what says nothing in it: the fields of an
		 * object and of a list's objects that hold what their struct starts with.
		 */
		TSharedRef<FJsonValue> WithoutDefaults(const FProperty& Field, const TSharedRef<FJsonValue>& Value)
		{
			const TSharedPtr<FJsonObject>* Object = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field); Struct && Value->Type == EJson::Object && Value->TryGetObject(Object))
			{
				return MakeShared<FJsonValueObject>(WithoutDefaults(*Struct->Struct, **Object));
			}

			if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field); Array && Value->Type == EJson::Array && Value->TryGetArray(Entries))
			{
				TArray<TSharedPtr<FJsonValue>> Kept;

				for (const TSharedPtr<FJsonValue>& Entry : *Entries)
				{
					Kept.Add(WithoutDefaults(*Array->Inner, Entry.ToSharedRef()));
				}

				return MakeShared<FJsonValueArray>(Kept);
			}

			return Value;
		}

		/**
		 * The number a numeric field of a struct holds.
		 */
		double NumberOf(const FNumericProperty& Field, const void* const Struct)
		{
			const void* const Number = Field.ContainerPtrToValuePtr<void>(Struct);

			return Field.IsInteger() ? static_cast<double>(Field.GetSignedIntPropertyValue(Number)) : Field.GetFloatingPointPropertyValue(Number);
		}

		/**
		 * Whether a field's value, without the defaults in it, is what the field holds where it is left out: an empty
		 * list, an empty name, an empty object, or the number or the truth value its struct starts with.
		 */
		bool IsDefault(const FProperty& Field, const FJsonValue& Value, const void* const Defaults)
		{
			const TSharedPtr<FJsonObject>* Object = nullptr;

			switch (Value.Type)
			{
				case EJson::String:
					return Field.IsA<FStrProperty>() && Value.AsString().IsEmpty();
				case EJson::Array:
					return Field.IsA<FArrayProperty>() && Value.AsArray().IsEmpty();
				case EJson::Object:
					return (Field.IsA<FStructProperty>() || Field.IsA<FOptionalProperty>()) && Value.TryGetObject(Object) && (*Object)->Values.IsEmpty();
				case EJson::Boolean:
				{
					const FBoolProperty* const Bool = CastField<FBoolProperty>(&Field);

					return Bool != nullptr && Bool->GetPropertyValue_InContainer(Defaults) == Value.AsBool();
				}
				case EJson::Number:
				{
					const FNumericProperty* const Numeric = CastField<FNumericProperty>(&Field);

					if (!Numeric)
					{
						return false;
					}

					return Value.AsNumber() == NumberOf(*Numeric, Defaults);
				}
				default:
					return false;
			}
		}

		/**
		 * An object that stands for a struct without the fields that hold what they hold where they are left out. The
		 * stage writes every field of what it reports, so what it reported can be sent back.
		 */
		TSharedRef<FJsonObject> WithoutDefaults(const UStruct& Struct, const FJsonObject& Object)
		{
			const FStructOnScope Defaults(&Struct);
			const TSharedRef<FJsonObject> Kept = MakeShared<FJsonObject>();

			for (const FJsonEntry& Entry : Object.Values)
			{
				const FProperty* const Field = FieldOf(Struct, FString(*Entry.Key));
				const TSharedRef<FJsonValue> Value = Field ? WithoutDefaults(*Field, Entry.Value.ToSharedRef()) : Entry.Value.ToSharedRef();

				if (!Field || !IsDefault(*Field, *Value, Defaults.GetStructMemory()))
				{
					Kept->Values.Add(Entry.Key, Value);
				}
			}

			return Kept;
		}

		TOptional<FRefusal> RefusalOfValue(const FProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets);

		/**
		 * Why the numbers of a struct an object leaves out may not stand as the struct starts them:
		 * outside their range, as the value of a phaser's step is where its channel does not reach 0.
		 */
		TOptional<FRefusal> RefusalOfLeftOut(const UStruct& Struct, const FJsonObject& Object, const FString& Path, const FString& Pattern)
		{
			const FStructOnScope Defaults(&Struct);

			for (TFieldIterator<FNumericProperty> Field(&Struct); Field; ++Field)
			{
				if (Object.HasField(Field->GetName()))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = CommandRules::RefusalOfNumber(NumberOf(**Field, Defaults.GetStructMemory()), Path + TEXT(".") + Field->GetName(), Pattern + TEXT(".") + Field->GetName()))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why an object may not stand for a struct: a key that names no field,
		 * or a field, given or left out, whose value may not stand for it.
		 */
		TOptional<FRefusal> RefusalOfObject(const UStruct& Struct, const FJsonObject& Object, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			for (const FJsonEntry& Entry : Object.Values)
			{
				const FString Key(*Entry.Key);
				const FProperty* const Field = FieldOf(Struct, Key);

				if (!Field)
				{
					return Refused(Path + TEXT(".") + Key, FString::Printf(TEXT(" is no field of %s."), *Struct.GetName()));
				}

				if (TOptional<FRefusal> Refusal = RefusalOfValue(*Field, *Entry.Value, Path + TEXT(".") + Field->GetName(), Pattern + TEXT(".") + Field->GetName(), Presets))
				{
					return Refusal;
				}
			}

			return RefusalOfLeftOut(Struct, Object, Path, Pattern);
		}

		/**
		 * How many entries a list of an object has, none where the object
		 * leaves it out; the field checks took it, so it is a list.
		 */
		int32 LengthOf(const FJsonObject& Object, const TCHAR* const Field)
		{
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			return Object.TryGetArrayField(Field, Entries) ? Entries->Num() : 0;
		}

		/**
		 * What a phaser or a swing of a channel lists; none where the channel leaves it out.
		 */
		TOptional<CommandRules::FGivenPhaser> GivenIn(const FJsonObject& Channel, const TCHAR* const Name)
		{
			const TSharedPtr<FJsonObject>* Phaser = nullptr;

			if (!Channel.TryGetObjectField(Name, Phaser))
			{
				return {};
			}

			return CommandRules::FGivenPhaser{.Steps = LengthOf(**Phaser, TEXT("Steps")), .Phases = LengthOf(**Phaser, TEXT("Phases"))};
		}

		/**
		 * What a channel gives: an empty list or object that is written out counts as given.
		 */
		CommandRules::FGivenChannel GivenBy(const FJsonObject& Channel)
		{
			return {
				.Values = Channel.HasField(TEXT("Values")) ? TOptional<int32>(LengthOf(Channel, TEXT("Values"))) : TOptional<int32>(),
				.Phaser = GivenIn(Channel, TEXT("Phaser")),
				.Swing = GivenIn(Channel, TEXT("Swing")),
			};
		}

		/**
		 * Whether the text a field of a pattern takes is a name,
		 * as an answer calls it; an undeclared one counts as one.
		 */
		bool IsName(const FString& Pattern)
		{
			const CommandRanges::FDeclared* const Declared = CommandRanges::Find(Pattern);

			return Declared == nullptr || !(Declared->Bound.IsType<CommandRanges::FFreeText>() || Declared->Bound.IsType<CommandRanges::FDigest>() || Declared->Bound.IsType<CommandRanges::FArtistName>());
		}

		/**
		 * Why a value may not stand for a text or a name: it is none, or not one its field takes.
		 */
		TOptional<FRefusal> RefusalOfText(const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			FString Text;

			if (Value.Type != EJson::String || !Value.TryGetString(Text))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not a %s."), KindOf(Value), IsName(Pattern) ? TEXT("name") : TEXT("string")));
			}

			return CommandRules::RefusalOfText(Text, Path, Pattern, Presets);
		}

		/**
		 * Why a number may not stand for a numeric field: it is a fraction for an
		 * integer, outside the integer's type, or not one the field takes.
		 */
		TOptional<FRefusal> RefusalOfNumber(const FNumericProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern)
		{
			double Number = 0.0;

			if (Value.Type != EJson::Number || !Value.TryGetNumber(Number))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not a number."), KindOf(Value)));
			}

			// One that is not finite is no fraction either, and is refused as what it is below.
			if (Field.IsInteger() && FMath::IsFinite(Number))
			{
				const bool bIsByte = Field.IsA<FByteProperty>();
				const double Lowest = bIsByte ? 0.0 : static_cast<double>(TNumericLimits<int32>::Min());
				const double Highest = bIsByte ? 255.0 : static_cast<double>(TNumericLimits<int32>::Max());

				if (FMath::Frac(Number) != 0.0 || Number < Lowest || Number > Highest)
				{
					return Refused(Path, FString::Printf(TEXT(" is %.10g, not a whole number from %.10g to %.10g."), Number, Lowest, Highest));
				}
			}

			return CommandRules::RefusalOfNumber(Number, Path, Pattern);
		}

		/**
		 * Why a value may not stand for an optional field: it is neither empty nor the field's value under its name.
		 *
		 * The engine opens an optional only for an object (`FStructDeserializer::Deserialize`,
		 * `StructDeserializer.cpp`), and reads its one value whatever that is named. It hands a bare value to the
		 * backend's `ReadProperty`, which knows no optional, and then drops it with no more than a `Verbose` line. A
		 * request preprocessor is given the request as `const`, so it cannot rewrite one either, only refuse it.
		 */
		TOptional<FRefusal> RefusalOfOptional(const FOptionalProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			const TSharedPtr<FJsonObject>* Wrapper = nullptr;

			if (Value.Type != EJson::Object || !Value.TryGetObject(Wrapper) || (*Wrapper)->Values.Num() > 1)
			{
				return Refused(Path, FString::Printf(TEXT(" is optional, so it is {} or {\"%s\": <value>}; a bare value is not read."), *Field.GetName()));
			}

			if ((*Wrapper)->Values.IsEmpty())
			{
				return {};
			}

			const FJsonEntry& Held = *(*Wrapper)->Values.CreateConstIterator();
			const FString Key(*Held.Key);

			if (!Key.Equals(Field.GetName(), ESearchCase::IgnoreCase))
			{
				return Refused(Path, FString::Printf(TEXT(" is optional, so it is {} or {\"%s\": <value>}, not {\"%s\": ...}."), *Field.GetName(), *Key));
			}

			return RefusalOfValue(*Field.GetValueProperty(), *Held.Value, Path, Pattern, Presets);
		}

		/**
		 * Why a value may not stand for an array: it is none, or one of its entries may not stand for the array's kind.
		 */
		TOptional<FRefusal> RefusalOfArray(const FArrayProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			if (Value.Type != EJson::Array || !Value.TryGetArray(Entries))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not an array."), KindOf(Value)));
			}

			for (int32 Index = 0; Index < Entries->Num(); ++Index)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfValue(*Field.Inner, *(*Entries)[Index], FString::Printf(TEXT("%s[%d]"), *Path, Index), Pattern + TEXT("[]"), Presets))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * An optional field's value in a command's JSON, none where the field is left out or `{}`; the command has
		 * passed the field checks, so the field is `{"<name>": <value>}` where it is set.
		 */
		TSharedPtr<FJsonValue> HeldValueOf(const FJsonObject& Object, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonObject>* Wrapper = nullptr;

			if (!Object.TryGetObjectField(Field, Wrapper))
			{
				return nullptr;
			}

			const TSharedPtr<FJsonValue>* const Held = (*Wrapper)->Values.Find(Field);

			return Held ? *Held : nullptr;
		}

		/**
		 * A command or a part of one as the desk gets it, by the engine's own reader
		 * of what Remote Control is sent. The field checks took what it reads.
		 */
		template <typename StructType> StructType Read(const FJsonObject& Fields)
		{
			FString Json;
			FJsonSerializer::Serialize(MakeShared<FJsonObject>(Fields), TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));
			const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*Json), Json.Len() * static_cast<int32>(sizeof(TCHAR)));
			FMemoryReader Reader(Bytes);
			FJsonStructDeserializerBackend Backend(Reader);
			StructType Given;
			ensure(FStructDeserializer::Deserialize(Given, Backend));

			return Given;
		}

		/**
		 * Why the channels of a part of a picture may not be taken, though each is
		 * well formed: one is spread, in the order the request gives them.
		 */
		TOptional<FRefusal> RefusalOfSpreads(const UStruct& Struct, const FJsonObject& Fields, const FString& Path)
		{
			for (const FJsonEntry& Entry : Fields.Values)
			{
				const FStructProperty* const Field = CastField<FStructProperty>(FieldOf(Struct, FString(*Entry.Key)));

				if (!Field || !CommandRules::IsChannel(Field->Struct))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = CommandRules::RefusalOfSpread(GivenBy(*Entry.Value->AsObject()), Path + TEXT(".") + Field->GetName()))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why a part of a picture (`CommandRules::IsPicturePart`)
		 * may not be taken, though its fields are each well formed.
		 */
		TOptional<FRefusal> RefusalOfPicturePart(const UStruct& Struct, const FJsonObject& Fields, const FString& Path)
		{
			TOptional<FRefusal> Refusal;

			if (&Struct == FPerihelionScreenEffect::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(Read<FPerihelionScreenEffect>(Fields), Fields.HasField(TEXT("Kind")), Path);
			}
			else if (&Struct == FPerihelionScreenDrawingElement::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(Read<FPerihelionScreenDrawingElement>(Fields), Path);
			}
			else if (&Struct == FPerihelionScreenMask::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(Read<FPerihelionScreenMask>(Fields), Path);
			}
			else if (&Struct == FPerihelionScreenOverride::StaticStruct())
			{
				Refusal = ScreenStackRules::RefusalOf(Read<FPerihelionScreenOverride>(Fields), Path);
			}
			else
			{
				FString Generator;
				Fields.TryGetStringField(TEXT("Generator"), Generator);
				Refusal = ScreenStackRules::RefusalOf(Read<FPerihelionScreenLayer>(Fields), Generator, Path);
			}

			return Refusal ? Refusal : RefusalOfSpreads(Struct, Fields, Path);
		}

		/**
		 * Why a value may not stand for a struct: it is no object, or not one of the struct's.
		 */
		TOptional<FRefusal> RefusalOfStruct(const FStructProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			const TSharedPtr<FJsonObject>* Object = nullptr;

			if (Value.Type != EJson::Object || !Value.TryGetObject(Object))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not an object."), KindOf(Value)));
			}

			if (TOptional<FRefusal> Refusal = RefusalOfObject(*Field.Struct, **Object, Path, Pattern, Presets))
			{
				return Refusal;
			}

			if (CommandRules::IsChannel(Field.Struct))
			{
				return CommandRules::RefusalOfChannel(GivenBy(**Object), Path);
			}

			if (Field.Struct == FPerihelionColor::StaticStruct())
			{
				return CommandRules::RefusalOfColor((*Object)->HasField(TEXT("Preset")), (*Object)->Values.Num() > 1, Path);
			}

			return CommandRules::IsPicturePart(Field.Struct) ? RefusalOfPicturePart(*Field.Struct, **Object, Path) : TOptional<FRefusal>();
		}

		/**
		 * Why a value may not stand for an enumerator: it names none of the enum's, or the one that only counts them.
		 */
		TOptional<FRefusal> RefusalOfEnumerator(const UEnum& Enum, const FJsonValue& Value, const FString& Path)
		{
			FString Name;

			return CommandRules::RefusalOfEnumerator(Enum, Value.Type == EJson::String && Value.TryGetString(Name) ? Enum.GetIndexByNameString(Name) : INDEX_NONE, Path);
		}

		/**
		 * Why a JSON value may not stand for a field, naming the field by its path.
		 */
		TOptional<FRefusal> RefusalOfValue(const FProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FStoredPresets& Presets)
		{
			if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
			{
				return RefusalOfOptional(*Optional, Value, Path, Pattern, Presets);
			}

			if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
			{
				return RefusalOfArray(*Array, Value, Path, Pattern, Presets);
			}

			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
			{
				return RefusalOfStruct(*Struct, Value, Path, Pattern, Presets);
			}

			if (const UEnum* const Enum = EnumOf(Field))
			{
				return RefusalOfEnumerator(*Enum, Value, Path);
			}

			if (Field.IsA<FBoolProperty>())
			{
				return Value.Type == EJson::Boolean ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is %s, not a boolean."), KindOf(Value)));
			}

			if (const FNumericProperty* const Numeric = CastField<FNumericProperty>(&Field))
			{
				return RefusalOfNumber(*Numeric, Value, Path, Pattern);
			}

			if (Field.IsA<FStrProperty>())
			{
				return RefusalOfText(Value, Path, Pattern, Presets);
			}

			return Refused(Path, TEXT(" is a field the stage takes no value for."));
		}

		/**
		 * A request's body as a JSON object, none where it is not one.
		 */
		TSharedPtr<FJsonObject> ObjectOf(const FStringView Body)
		{
			TSharedPtr<FJsonObject> Object;
			FJsonSerializer::Deserialize(TJsonReaderFactory<TCHAR>::CreateFromView(Body), Object);

			return Object;
		}

		/**
		 * Whether a property is part of the stage actor's own state: declared
		 * on the stage actor itself and readable, never writable, from outside.
		 */
		bool IsStageState(const FProperty& Property)
		{
			return Property.GetOwnerClass() == APerihelionStage::StaticClass() && Property.HasAllPropertyFlags(CPF_BlueprintVisible | CPF_BlueprintReadOnly);
		}

		/**
		 * The names of the stage actor's state, as a refusal lists them: `Seconds, View and ControlSource`.
		 */
		FString StageStateNames()
		{
			TArray<FString> Names;

			for (TFieldIterator<FProperty> Property(APerihelionStage::StaticClass(), EFieldIteratorFlags::ExcludeSuper); Property; ++Property)
			{
				if (IsStageState(**Property))
				{
					Names.Add(Property->GetName());
				}
			}

			const FString Last = Names.Num() > 1 ? Names.Pop() : FString();

			return Last.IsEmpty() ? FString::Join(Names, TEXT(", ")) : FString::Join(Names, TEXT(", ")) + TEXT(" and ") + Last;
		}

		/**
		 * Why a property request may not go on: it writes, or it reads anything but the stage actor's own state.
		 */
		TOptional<FRefusal> RefusalOfProperty(const FJsonObject& Request)
		{
			FString Access;
			bool bIsReset = false;

			if (Request.HasField(TEXT("propertyValue")) || (Request.TryGetStringField(TEXT("access"), Access) && Access != TEXT("READ_ACCESS") && Access != TEXT("NO_ACCESS")) || (Request.TryGetBoolField(TEXT("resetToDefault"), bIsReset) && bIsReset))
			{
				return Refused(TEXT("A property is only read through Remote Control: the stage is driven by its functions."));
			}

			FString ObjectPath;
			FString PropertyName;
			Request.TryGetStringField(TEXT("objectPath"), ObjectPath);
			Request.TryGetStringField(TEXT("propertyName"), PropertyName);
			const UObject* const Object = ObjectPath.IsEmpty() ? nullptr : StaticFindObject(UObject::StaticClass(), nullptr, *ObjectPath);
			// Without a property name Remote Control answers every property of the object, so a read names one.
			const FProperty* const Property = Object && Object->IsA<APerihelionStage>() && !PropertyName.IsEmpty() ? FindFProperty<FProperty>(APerihelionStage::StaticClass(), FName(PropertyName)) : nullptr;

			if (!Property || !IsStageState(*Property))
			{
				return Refused(FString::Printf(TEXT("%s of %s is not the stage's state: only the stage actor's %s are read."), PropertyName.IsEmpty() ? TEXT("Every property") : *PropertyName, *ObjectPath, *StageStateNames()));
			}

			return {};
		}

		/**
		 * The entries a command lists in a field, none where it leaves the
		 * field out; the field checks took them, so each is an object.
		 */
		TConstArrayView<TSharedPtr<FJsonValue>> EntriesOf(const FJsonObject& Parameters, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonObject>* Command = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			return Parameters.TryGetObjectField(TEXT("Command"), Command) && (*Command)->TryGetArrayField(Field, Entries) ? TConstArrayView<TSharedPtr<FJsonValue>>(*Entries) : TConstArrayView<TSharedPtr<FJsonValue>>();
		}

		/**
		 * The first refusal among the entries a command lists in a field, each by its path.
		 */
		template <typename RuleType> TOptional<FRefusal> RefusalAmong(const FJsonObject& Parameters, const TCHAR* const Field, const RuleType& Rule)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Entries = EntriesOf(Parameters, Field);

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				if (TOptional<FRefusal> Refusal = Rule(*Entries[Entry]->AsObject(), FString::Printf(TEXT("Command.%s[%d]"), Field, Entry)))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * The selection of an entry, as far as it decides whether it picks anything: what it counts, and from where.
		 */
		FPerihelionSelection SelectionOf(const FJsonObject& Entry)
		{
			const TSharedPtr<FJsonObject>* Fields = nullptr;
			FPerihelionSelection Selection;
			FString Order;

			if (!Entry.TryGetObjectField(TEXT("Selection"), Fields))
			{
				return Selection;
			}

			(*Fields)->TryGetNumberField(TEXT("Offset"), Selection.Offset);

			if ((*Fields)->TryGetStringField(TEXT("Order"), Order))
			{
				Selection.Order = static_cast<EPerihelionSelectionOrder>(StaticEnum<EPerihelionSelectionOrder>()->GetValueByNameString(Order));
			}

			return Selection;
		}

		/**
		 * The enumerator an entry's optional field holds; none where it holds none.
		 */
		template <typename EnumType> TOptional<EnumType> EnumeratorOf(const FJsonObject& Entry, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonValue> Held = HeldValueOf(Entry, Field);
			FString Name;

			return Held && Held->TryGetString(Name) ? TOptional<EnumType>(static_cast<EnumType>(StaticEnum<EnumType>()->GetValueByNameString(Name))) : TOptional<EnumType>();
		}

		/**
		 * The whole number an entry's optional field holds; none where it holds none.
		 */
		TOptional<int32> CountOf(const FJsonObject& Entry, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonValue> Held = HeldValueOf(Entry, Field);
			int32 Number = 0;

			return Held && Held->TryGetNumber(Number) ? TOptional<int32>(Number) : TOptional<int32>();
		}

		/**
		 * The number an entry's optional field holds; none where it holds none.
		 */
		TOptional<double> NumberIn(const FJsonObject& Entry, const TCHAR* const Field)
		{
			const TSharedPtr<FJsonValue> Held = HeldValueOf(Entry, Field);
			double Number = 0.0;

			return Held && Held->TryGetNumber(Number) ? TOptional<double>(Number) : TOptional<double>();
		}

		/**
		 * An entry of a `SetFixtures` command without what it programs: the heads it names and its selection.
		 */
		FPerihelionFixture FixtureOf(const FJsonObject& Fields)
		{
			FPerihelionFixture Entry;
			Entry.Id = CountOf(Fields, TEXT("Id"));
			Entry.Group = EnumeratorOf<EPerihelionFixtureGroup>(Fields, TEXT("Group"));
			Entry.Index = CountOf(Fields, TEXT("Index"));
			Entry.Selection = SelectionOf(Fields);

			return Entry;
		}

		/**
		 * An entry of a `SetLasers` command without what it programs: the projectors it names and its selection.
		 */
		FPerihelionLaser LaserOf(const FJsonObject& Fields)
		{
			FPerihelionLaser Entry;
			Fields.TryGetNumberField(TEXT("Index"), Entry.Index);
			Entry.Bank = EnumeratorOf<EPerihelionLaserBank>(Fields, TEXT("Bank"));
			Entry.Gap = CountOf(Fields, TEXT("Gap"));
			Entry.Selection = SelectionOf(Fields);

			return Entry;
		}

		/**
		 * Why the entries of a `SetFixtures` command may not reach the desk, checked
		 * after the field checks: what they name first, and then their selections.
		 */
		TOptional<FRefusal> RefusalOfFixtures(const FJsonObject& Parameters)
		{
			const TOptional<FRefusal> Refusal = RefusalAmong(Parameters, TEXT("Fixtures"), [](const FJsonObject& Fields, const FString& Path) {
				const TSharedPtr<FJsonObject>* Channels = nullptr;
				const int32 Blades = Fields.TryGetObjectField(TEXT("Parameters"), Channels) ? LengthOf(**Channels, TEXT("Framing")) : 0;
				const TOptional<FRefusal> OfFraming = CommandRules::RefusalOfFraming(Blades, Path);

				return OfFraming ? OfFraming : CommandRules::RefusalOfPlace(FixtureOf(Fields), Path);
			});

			return Refusal ? Refusal : RefusalAmong(Parameters, TEXT("Fixtures"), [](const FJsonObject& Fields, const FString& Path) {
				return CommandRules::RefusalOfSelection(FixtureOf(Fields), Path);
			});
		}

		/**
		 * Why the entries of a `SetLasers` command may not, checked the same way. An entry without an
		 * `Index` would reach the desk as projector 0, the field's default, so the rule is told of it.
		 */
		TOptional<FRefusal> RefusalOfLasers(const FJsonObject& Parameters)
		{
			const TOptional<FRefusal> Refusal = RefusalAmong(Parameters, TEXT("Lasers"), [](const FJsonObject& Fields, const FString& Path) {
				return CommandRules::RefusalOfPlace(LaserOf(Fields), Fields.HasField(TEXT("Index")), Path);
			});

			return Refusal ? Refusal : RefusalAmong(Parameters, TEXT("Lasers"), [](const FJsonObject& Fields, const FString& Path) {
				return CommandRules::RefusalOfSelection(LaserOf(Fields), Path);
			});
		}

		/**
		 * Why the entries of a `SetStrobes` command may not, checked after the field checks.
		 */
		TOptional<FRefusal> RefusalOfStrobes(const FJsonObject& Parameters)
		{
			return RefusalAmong(Parameters, TEXT("Strobes"), [](const FJsonObject& Fields, const FString& Path) {
				FPerihelionStrobe Entry;
				Entry.Index = CountOf(Fields, TEXT("Index"));
				Entry.Row = CountOf(Fields, TEXT("Row"));
				Entry.Column = CountOf(Fields, TEXT("Column"));

				return CommandRules::RefusalOfPlace(Entry, Path);
			});
		}

		/**
		 * Why the entries of a `SetPixelLines` command may not, checked after the field checks.
		 */
		TOptional<FRefusal> RefusalOfPixelLines(const FJsonObject& Parameters)
		{
			return RefusalAmong(Parameters, TEXT("Lines"), [](const FJsonObject& Fields, const FString& Path) {
				FPerihelionPixelLine Entry;
				Entry.Line = CountOf(Fields, TEXT("Line"));
				Entry.From = NumberIn(Fields, TEXT("From"));
				Entry.To = NumberIn(Fields, TEXT("To"));

				return CommandRules::RefusalOfPlace(Entry, Path);
			});
		}

		/**
		 * What the entries of a command that stores presets or drawings give, by the field of what they store.
		 */
		TArray<CommandRules::FGivenEntry> GivenEntries(const FJsonObject& Parameters, const TCHAR* const List, const TCHAR* const Content)
		{
			TArray<CommandRules::FGivenEntry> Given;

			for (const TSharedPtr<FJsonValue>& Entry : EntriesOf(Parameters, List))
			{
				const FJsonObject& Fields = *Entry->AsObject();
				CommandRules::FGivenEntry& Each = Given.AddDefaulted_GetRef();
				Fields.TryGetStringField(TEXT("Name"), Each.Name);
				Each.bHasContent = Fields.HasField(Content);
			}

			return Given;
		}

		/**
		 * The command among a function's parameters as the desk gets it. The field checks took it.
		 */
		template <typename CommandType> CommandType CommandOf(const FJsonObject& Parameters)
		{
			const TSharedPtr<FJsonObject>* Command = nullptr;

			return Parameters.TryGetObjectField(TEXT("Command"), Command) ? Read<CommandType>(**Command) : CommandType();
		}

		/**
		 * Whether the project's list lets a client call a function of the stage
		 * (`Config/DefaultRemoteControl.ini`), as the engine checks it for every call it makes itself.
		 */
		bool IsListed(const APerihelionStage& Stage, const UFunction& Function)
		{
			const UE::RemoteControl::FRCRemoteFunctionCallParams Call = UE::RemoteControl::MakeRemoteFunctionCallParams(&Stage, &Function);

			return GetDefault<URemoteControlSettings>()->CustomAllowedRemoteFunctionCalls.ContainsByPredicate([&Call](const FRCAllowedRemoteFunctionCall& Allowed) {
				return UE::RemoteControl::IsRemoteFunctionCallAllowed(Call, Allowed);
			});
		}

		/**
		 * The command that stores drawings, of the parameters that were found to hold one.
		 * It is not read as the other commands are, which would copy each text three times.
		 */
		FPerihelionScreenDrawings DrawingsOf(const FJsonObject& Parameters)
		{
			FPerihelionScreenDrawings Command;

			for (const TSharedPtr<FJsonValue>& Entry : EntriesOf(Parameters, TEXT("Drawings")))
			{
				FPerihelionScreenDrawing& Drawing = Command.Drawings.AddDefaulted_GetRef();
				Entry->AsObject()->TryGetStringField(TEXT("Name"), Drawing.Name);
				Entry->AsObject()->TryGetStringField(TEXT("Svg"), Drawing.Svg);
			}

			return Command;
		}

		/**
		 * What becomes of a call: it is refused where it is not one of the stage actor's own functions on the stage
		 * actor or its parameters may not reach it, and kept from the engine where it stores drawings.
		 */
		FJudgement JudgementOfCall(const FJsonObject& Request, const EHttpServerRequestVerbs Verb)
		{
			FString ObjectPath;
			FString FunctionName;
			Request.TryGetStringField(TEXT("objectPath"), ObjectPath);
			Request.TryGetStringField(TEXT("functionName"), FunctionName);
			UObject* const Object = ObjectPath.IsEmpty() ? nullptr : StaticFindObject(UObject::StaticClass(), nullptr, *ObjectPath);
			const UFunction* const Function = Object && Object->IsA<APerihelionStage>() ? Object->FindFunction(FName(FunctionName)) : nullptr;

			if (!Function || Function->GetOuterUClass() != APerihelionStage::StaticClass())
			{
				return MakeError(Refused(FString::Printf(TEXT("%s on %s is not a function of the stage actor; only the stage actor's own functions are called."), *FunctionName, *ObjectPath)));
			}

			const bool bIsStoring = Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenDrawings);
			// Every other command that is left out stands as its struct starts, which the desk takes.
			const bool bNeedsCommand = bIsStoring || Function->GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadTrack);
			const TSharedPtr<FJsonObject>* Parameters = nullptr;

			if (!bNeedsCommand && !Request.HasField(TEXT("parameters")))
			{
				return MakeValue();
			}

			if (!Request.TryGetObjectField(TEXT("parameters"), Parameters))
			{
				return MakeError(Refused(TEXT("parameters is not an object.")));
			}

			APerihelionStage& Stage = *CastChecked<APerihelionStage>(Object);

			if (TOptional<FRefusal> Refusal = RefusalOf(*Function, **Parameters, Stage.StoredPresets()))
			{
				return MakeError(MoveTemp(*Refusal));
			}

			if (!bIsStoring)
			{
				return MakeValue();
			}

			// The engine's own checks of a call, which this one never gets to.
			if (Verb != EHttpServerRequestVerbs::VERB_PUT)
			{
				return MakeError(Refused(TEXT("SetScreenDrawings is called with PUT.")));
			}

			if (!IsListed(Stage, *Function))
			{
				return MakeError(Refused(TEXT("SetScreenDrawings is not on the project's list of functions a client may call.")));
			}

			return MakeValue(FStoring{.Stage = &Stage, .Command = DrawingsOf(**Parameters)});
		}

		/**
		 * An origin as the engine's origin check compares it:
		 * without its scheme, a leading `www.` and a trailing slash.
		 */
		FString SimplifiedOrigin(FString Origin)
		{
			for (const TCHAR* const Prefix : {TEXT("https://www."), TEXT("http://www."), TEXT("https://"), TEXT("http://")})
			{
				Origin.RemoveFromStart(Prefix);
			}

			Origin.RemoveFromEnd(TEXT("/"));

			return Origin;
		}

		/**
		 * Whether a request's origin passes the engine's origin check
		 * (RemoteControlDefaultPreprocessors.cpp, IPValidationPreprocessor): a request without
		 * one, or with one that matches the allowed origin, or any where the engine checks none.
		 */
		bool IsOriginAllowed(const FHttpServerRequest& Request)
		{
			const URemoteControlSettings& Settings = *GetDefault<URemoteControlSettings>();
			const TArray<FString>* const Origins = Request.Headers.Find(TEXT("Origin"));

			if (!Settings.bRestrictServerAccess || !Origins)
			{
				return true;
			}

			if (Origins->Num() != 1 || (*Origins)[0].Contains(TEXT(",")))
			{
				return false;
			}

			const FString Origin = (*Origins)[0].TrimStartAndEnd();

			if (Origin.IsEmpty() || Origin.Contains(TEXT(" ")) || Origin.Contains(TEXT("\t")))
			{
				return false;
			}

			return Settings.AllowedOrigin == TEXT("*") || FWildcardString(SimplifiedOrigin(Settings.AllowedOrigin)).IsMatch(SimplifiedOrigin(Origin));
		}

		/**
		 * What becomes of a request of Remote Control's router, whose
		 * body is decoded only where it is no longer than any command.
		 */
		FJudgement JudgementOfRequest(const FHttpServerRequest& Request)
		{
			// A request a WebSocket message or a batch wraps carries its body as the engine's own characters, every
			// other request as UTF-8 (WebRemoteControlInternalUtils.h, DeserializeRequest).
			if (Request.Headers.Contains(WrappedRequestHeader))
			{
				return JudgementOf(Request.RelativePath.GetPath(), Request.Verb, FStringView(reinterpret_cast<const TCHAR*>(Request.Body.GetData()), Request.Body.Num() / static_cast<int32>(sizeof(TCHAR))));
			}

			const UTF8CHAR* const Bytes = reinterpret_cast<const UTF8CHAR*>(Request.Body.GetData());

			// A character takes a byte at least, so only a longer body is counted.
			if (Request.Body.Num() > MostCharacters)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfLength(FPlatformString::ConvertedLength<TCHAR>(Bytes, Request.Body.Num())))
				{
					return MakeError(MoveTemp(*Refusal));
				}
			}

			const FUTF8ToTCHAR Body(Bytes, Request.Body.Num());

			return JudgementOf(Request.RelativePath.GetPath(), Request.Verb, FStringView(Body.Get(), Body.Length()));
		}

		/**
		 * An answer over HTTP with a body of JSON. Where the page that asked may read it, it
		 * carries the headers the engine's own answers carry
		 * (WebRemoteControlInternalUtils.cpp, AddCORSHeaders), which the module keeps private.
		 */
		TUniquePtr<FHttpServerResponse> AnswerWith(const EHttpServerResponseCodes Code, const FString& Body, const bool bIsReadable)
		{
			TUniquePtr<FHttpServerResponse> Answer = FHttpServerResponse::Create(Body, TEXT("application/json"));
			Answer->Code = Code;

			if (bIsReadable)
			{
				const URemoteControlSettings& Settings = *GetDefault<URemoteControlSettings>();
				Answer->Headers.Add(TEXT("Access-Control-Allow-Origin"), {Settings.bRestrictServerAccess ? Settings.AllowedOrigin : FString(TEXT("*"))});
				Answer->Headers.Add(TEXT("Access-Control-Allow-Methods"), {TEXT("PUT, POST, GET, OPTIONS")});
				Answer->Headers.Add(TEXT("Access-Control-Allow-Headers"), {TEXT("Origin, X-Requested-With, Content-Type, Accept")});
				Answer->Headers.Add(TEXT("Access-Control-Max-Age"), {TEXT("600")});
			}

			return Answer;
		}

		/**
		 * Why the drawings of a request of Remote Control's router are not built, though the command is as it should
		 * be: the request cannot be answered later, or the engine's checks of one, which this never gets to, refuse it.
		 */
		TOptional<FRefusal> RefusalOfAsking(const FHttpServerRequest& Request)
		{
			if (Request.Headers.Contains(WrappedRequestHeader))
			{
				return Refused(FString::Printf(TEXT("An http message is answered at once, and drawings take a while to build: send this call as a %s message, with the same Parameters."), FDrawingMessage::Name));
			}

			const TArray<FString>* const Types = Request.Headers.Find(TEXT("Content-Type"));

			if (!Types || !Types->ContainsByPredicate([](const FString& Type) {
				return Type.StartsWith(TEXT("application/json"));
			}))
			{
				return Refused(TEXT("The Content-Type is not application/json."));
			}

			if (!IsOriginAllowed(Request))
			{
				return Refused(TEXT("The origin is not the one Remote Control allows."));
			}

			return {};
		}
	}

	bool Preprocess(const FHttpServerRequest& Request, const FHttpResultCallback& OnComplete)
	{
		FJudgement Judgement = JudgementOfRequest(Request);
		TOptional<FRefusal> Refusal;

		if (Judgement.HasError())
		{
			Refusal = Judgement.StealError();
		}
		else if (!Judgement.GetValue())
		{
			return false;
		}
		else
		{
			Refusal = RefusalOfAsking(Request);
		}

		if (!Refusal)
		{
			// The engine lets an answer come frames later, and drops one whose
			// connection has closed by then (HttpConnection.cpp, ProcessRequest).
			Refusal = Take(MoveTemp(*Judgement.GetValue()), [OnComplete, bIsReadable = IsOriginAllowed(Request)](const FDrawingQueue::FOutcome& Outcome) {
				OnComplete(Outcome.HasError() ? AnswerWith(EHttpServerResponseCodes::Forbidden, BodyOf(Outcome.GetError()), bIsReadable) : AnswerWith(EHttpServerResponseCodes::Ok, BodyOf(Outcome.GetValue()), bIsReadable));
			});
		}

		if (Refusal)
		{
			UE_LOGFMT(LogPerihelionStage, Warning, "Remote Control refused {Route}: {Refusal}", Request.RelativePath.GetPath(), Refusal->Message);
			OnComplete(AnswerOf(*Refusal, Request));
		}

		return true;
	}

	TOptional<FRefusal> Take(FStoring&& Storing, FDrawingQueue::FAnswer Answer)
	{
		FDrawingQueue* const Queue = Storing.Stage->DrawingQueue();

		return Queue ? Queue->Take(MoveTemp(Storing.Command), MoveTemp(Answer)) : Refused(TEXT("The stage has ended."));
	}

	FString BodyOf(const FPerihelionAnswer& Answer)
	{
		return FString::Printf(TEXT("{\"ReturnValue\":{\"FlashForecast\":\"%s\"}}"), *StaticEnum<EPerihelionFlashForecast>()->GetNameStringByValue(static_cast<int64>(Answer.FlashForecast)));
	}

	FString BodyOf(const FRefusal& Refusal)
	{
		const TSharedRef<FJsonObject> Error = MakeShared<FJsonObject>();
		Error->SetStringField(TEXT("errorMessage"), Refusal.Message);

		if (Refusal.Field)
		{
			Error->SetStringField(TEXT("field"), *Refusal.Field);
		}

		FString Json;
		FJsonSerializer::Serialize(Error, TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));

		return Json;
	}

	TUniquePtr<FHttpServerResponse> AnswerOf(const FRefusal& Refusal, const FHttpServerRequest& Request)
	{
		return AnswerWith(EHttpServerResponseCodes::Forbidden, BodyOf(Refusal), IsOriginAllowed(Request));
	}

	TOptional<FRefusal> RefusalOfLength(const int32 Characters)
	{
		if (Characters <= MostCharacters)
		{
			return {};
		}

		return Refused(FString::Printf(TEXT("The body holds %d characters; the stage takes %d at most."), Characters, MostCharacters));
	}

	FJudgement JudgementOf(const FStringView Route, const EHttpServerRequestVerbs Verb, const FStringView Body)
	{
		if (TOptional<FRefusal> Refusal = RefusalOfLength(Body.Len()))
		{
			return MakeError(MoveTemp(*Refusal));
		}

		return JudgementOf(Route, Verb, ObjectOf(Body));
	}

	FJudgement JudgementOf(FStringView Route, const EHttpServerRequestVerbs Verb, const TSharedPtr<FJsonObject>& Body)
	{
		// The engine's own handler answers a preflight with the CORS
		// headers only, after its origin check refused a foreign origin.
		if (Verb == EHttpServerRequestVerbs::VERB_OPTIONS)
		{
			return MakeValue();
		}

		Route.RemoveSuffix(Route.EndsWith(TEXT('/')) ? 1 : 0);

		if (Route.Equals(InfoRoute, ESearchCase::IgnoreCase) && Verb == EHttpServerRequestVerbs::VERB_GET)
		{
			return MakeValue();
		}

		const bool bIsCall = Route.Equals(CallRoute, ESearchCase::IgnoreCase);

		if (!bIsCall && !Route.Equals(PropertyRoute, ESearchCase::IgnoreCase))
		{
			return MakeError(Refused(FString::Printf(TEXT("%.*s is not served: the stage answers /remote/info, /remote/object/call and reads of /remote/object/property."), Route.Len(), Route.GetData())));
		}

		if (!Body)
		{
			return MakeError(Refused(TEXT("The body is not a JSON object.")));
		}

		if (bIsCall)
		{
			return JudgementOfCall(*Body, Verb);
		}

		TOptional<FRefusal> Refusal = RefusalOfProperty(*Body);

		return Refusal ? FJudgement(MakeError(MoveTemp(*Refusal))) : FJudgement(MakeValue());
	}

	TOptional<FRefusal> RefusalOf(const FStringView Route, const EHttpServerRequestVerbs Verb, const FStringView Body)
	{
		FJudgement Judgement = JudgementOf(Route, Verb, Body);

		return Judgement.HasError() ? TOptional<FRefusal>(Judgement.StealError()) : TOptional<FRefusal>();
	}

	TOptional<FRefusal> RefusalOf(const UFunction& Function, const FJsonObject& Given, const FStoredPresets& Presets)
	{
		const bool bIsOfScreens = Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreens) || Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenPresets);
		const FJsonObject Parameters = bIsOfScreens ? *WithoutDefaults(Function, Given) : Given;

		for (const FJsonEntry& Entry : Parameters.Values)
		{
			const FString Key(*Entry.Key);
			const FProperty* const Parameter = FieldOf(Function, Key);

			if (!Parameter || !Parameter->HasAnyPropertyFlags(CPF_Parm) || Parameter->HasAnyPropertyFlags(CPF_ReturnParm) || (Parameter->HasAnyPropertyFlags(CPF_OutParm) && !Parameter->HasAnyPropertyFlags(CPF_ConstParm)))
			{
				return Refused(Key, FString::Printf(TEXT(" is no parameter of %s."), *Function.GetName()));
			}

			if (TOptional<FRefusal> Refusal = RefusalOfValue(*Parameter, *Entry.Value, Parameter->GetName(), Function.GetName() + TEXT(".") + Parameter->GetName(), Presets))
			{
				return Refusal;
			}
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetFixtures))
		{
			return RefusalOfFixtures(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetLasers))
		{
			return RefusalOfLasers(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetStrobes))
		{
			return RefusalOfStrobes(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetPixelLines))
		{
			return RefusalOfPixelLines(Parameters);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetColorPresets))
		{
			return CommandRules::RefusalOfColorPresets(GivenEntries(Parameters, TEXT("Presets"), TEXT("Color")), Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenPresets))
		{
			return CommandRules::RefusalOfScreenPresets(CommandOf<FPerihelionScreenPresets>(Parameters).Presets, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreens))
		{
			return CommandRules::RefusalOfScreenUses(CommandOf<FPerihelionScreens>(Parameters).Uses, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenDrawings))
		{
			return CommandRules::RefusalOfScreenDrawings(GivenEntries(Parameters, TEXT("Drawings"), TEXT("Svg")), Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, LoadTrack))
		{
			// A track that is given was checked as a field; one that is left out names none.
			return CommandRules::RefusalOfText(CommandOf<FPerihelionTrackLoad>(Parameters).Track, TEXT("Command.Track"), TEXT("LoadTrack.Command.Track"), Presets);
		}

		return {};
	}

	void Start()
	{
		// The engine's list of functions any client may call, filled in the settings'
		// constructor (RemoteControlCommon/Private/RemoteControlSettings.cpp) and read from
		// the class default object by every call's check (WebRemoteControlInternalUtils.cpp,
		// ValidateFunctionCall): emptied, so the project's list is the only one.
		GetMutableDefault<URemoteControlSettings>()->AllowedRemoteFunctionCalls.Reset();

		IWebRemoteControlModule* const Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (!Module)
		{
			return;
		}

		PreprocessorHandle = Module->RegisterRequestPreprocessor(FHttpRequestHandler::CreateStatic(&Preprocess));

		for (const TCHAR* const Message : UnroutedMessages)
		{
			Module->UnregisterWebsocketRoute({FString(), Message, FWebSocketMessageDelegate()});
		}
	}

	void Stop()
	{
		IWebRemoteControlModule* const Module = FModuleManager::GetModulePtr<IWebRemoteControlModule>(TEXT("WebRemoteControl"));

		if (Module && PreprocessorHandle.IsValid())
		{
			Module->UnregisterRequestPreprocessor(PreprocessorHandle);
		}

		PreprocessorHandle.Reset();
	}
}
