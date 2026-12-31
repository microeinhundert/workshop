#include "Stage/RemoteControlGuard.h"

#include "Algo/Accumulate.h"
#include "Algo/AnyOf.h"
#include "Algo/Transform.h"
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
#include "Stage/ScreenEffectFields.h"
#include "Stage/ScreenLimits.h"
#include "Stage/ScreenMasks.h"
#include "Stage/ScreenStackAdvice.h"
#include "Stage/ScreenStackCost.h"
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
		 * Why the channels of a layer or an effect of the screens may not be taken, though each is well formed: one
		 * gives several values or phases, which nothing of one picture stands in.
		 */
		TOptional<FRefusal> RefusalOfScreenSpreads(const UStruct& Struct, const FJsonObject& Fields, const FString& Path)
		{
			for (const FJsonEntry& Entry : Fields.Values)
			{
				const FProperty* const Property = FieldOf(Struct, FString(*Entry.Key));
				const FStructProperty* const Field = CastField<FStructProperty>(Property);

				if (!Field || !CommandRules::IsChannel(Field->Struct))
				{
					continue;
				}

				const FJsonObject& Channel = *Entry.Value->AsObject();
				const FString ChannelPath = Path + TEXT(".") + Field->GetName();

				if (const int32 Values = LengthOf(Channel, TEXT("Values")); Values > 1)
				{
					return Refused(ChannelPath + TEXT(".Values"), FString::Printf(TEXT(" lists %d values; a picture has one for all its panels."), Values));
				}

				for (const TCHAR* const Name : {TEXT("Phaser"), TEXT("Swing")})
				{
					const TSharedPtr<FJsonObject>* Phaser = nullptr;

					if (Channel.TryGetObjectField(Name, Phaser) && LengthOf(**Phaser, TEXT("Phases")) > 1)
					{
						return Refused(FString::Printf(TEXT("%s.%s.Phases"), *ChannelPath, Name), TEXT(" lists two phases; a picture has one for all its panels, and a use's PhaseAcross spreads them."));
					}
				}
			}

			return {};
		}

		/**
		 * Why what a layer or an override does with a drawing may not be taken, though its fields are
		 * each well formed: a layer of the generator `Drawing` names none, one of another generator
		 * names one, a layer's mask names none, or too many elements are changed or one of them twice.
		 */
		TOptional<FRefusal> RefusalOfDrawingUse(const FJsonObject& Layer, const FString& Path)
		{
			const TArray<TSharedPtr<FJsonValue>>* Elements = nullptr;
			const TSharedPtr<FJsonObject>* Mask = nullptr;
			FString Generator;

			// An override gives no generator, and works on the layer of its name whatever that has.
			if (Layer.TryGetStringField(TEXT("Generator"), Generator))
			{
				const UEnum* const Generators = StaticEnum<EPerihelionScreenGenerator>();
				const bool bIsDrawing = Generators->GetValueByNameString(Generator) == static_cast<int64>(EPerihelionScreenGenerator::Drawing);

				if (bIsDrawing && !Layer.HasField(TEXT("Drawing")))
				{
					return Refused(Path, TEXT(" gives no Drawing to show: it names one that SetScreenDrawings stored."));
				}

				if (!bIsDrawing && Layer.HasField(TEXT("Drawing")))
				{
					return Refused(Path + TEXT(".Drawing"), FString::Printf(TEXT(" is not read by the generator %s; a layer shows a drawing with the generator Drawing."), *Generator));
				}

				if (Layer.TryGetObjectField(TEXT("Mask"), Mask) && !(*Mask)->HasField(TEXT("Drawing")))
				{
					return Refused(Path + TEXT(".Mask"), TEXT(" gives no Drawing to mask with: it names one that SetScreenDrawings stored."));
				}
			}

			if (!Layer.TryGetArrayField(TEXT("Elements"), Elements))
			{
				return {};
			}

			if (Elements->Num() > ScreenLimits::MostElements)
			{
				return Refused(Path + TEXT(".Elements"), FString::Printf(TEXT(" lists %d elements; a layer changes %d at most."), Elements->Num(), ScreenLimits::MostElements));
			}

			TArray<FString> Known;

			for (int32 Element = 0; Element < Elements->Num(); ++Element)
			{
				const FString Id = (*Elements)[Element]->AsObject()->GetStringField(TEXT("Id"));

				// An SVG's ids differ in their capitals too.
				if (Known.ContainsByPredicate([&Id](const FString& Other) {
					return Other.Equals(Id, ESearchCase::CaseSensitive);
				}))
				{
					return Refused(FString::Printf(TEXT("%s.Elements[%d].Id"), *Path, Element), FString::Printf(TEXT(" is %s, which an entry before it has."), *Id));
				}

				Known.Add(Id);
			}

			return {};
		}

		/**
		 * Why what a layer changes on an element of its drawing may not be taken, though its fields are each well
		 * formed: it names no element, or a channel is spread.
		 */
		TOptional<FRefusal> RefusalOfElement(const FJsonObject& Element, const FString& Path)
		{
			if (!Element.HasField(TEXT("Id")))
			{
				return Refused(Path, TEXT(" gives no Id of an element."));
			}

			return RefusalOfScreenSpreads(*FPerihelionScreenDrawingElement::StaticStruct(), Element, Path);
		}

		/**
		 * Why a layer of the screens' content or an override may not be taken, though its fields
		 * are each well formed: it has no name, a layer has no generator, it has too many
		 * colours or effects, what it does with a drawing is refused, or a channel is spread.
		 */
		TOptional<FRefusal> RefusalOfScreenLayer(const UScriptStruct& Struct, const FJsonObject& Layer, const FString& Path)
		{
			if (!Layer.HasField(TEXT("Name")))
			{
				return Refused(Path, TEXT(" gives no Name."));
			}

			if (&Struct == FPerihelionScreenLayer::StaticStruct() && !Layer.HasField(TEXT("Generator")))
			{
				return Refused(Path, TEXT(" gives no Generator to draw it."));
			}

			if (const int32 Stops = LengthOf(Layer, TEXT("Palette")); Stops > ScreenLimits::MostStops)
			{
				return Refused(Path + TEXT(".Palette"), FString::Printf(TEXT(" lists %d colours; a palette has %d at most."), Stops, ScreenLimits::MostStops));
			}

			if (const int32 Effects = LengthOf(Layer, TEXT("Effects")); Effects > ScreenLimits::MostEffects)
			{
				return Refused(Path + TEXT(".Effects"), FString::Printf(TEXT(" lists %d effects; a layer has %d at most."), Effects, ScreenLimits::MostEffects));
			}

			const TOptional<FRefusal> Refusal = RefusalOfDrawingUse(Layer, Path);

			return Refusal ? Refusal : RefusalOfScreenSpreads(Struct, Layer, Path);
		}

		/**
		 * Why a number of an effect of the screens lies outside what the
		 * effect's kind takes, by the list or the phaser it stands in.
		 */
		TOptional<FRefusal> RefusalOfReach(const double Number, const FString& Path, const CommandRanges::FRange& Range, const FString& Kind)
		{
			if (Number >= Range.Lowest && Number <= Range.Highest)
			{
				return {};
			}

			return Refused(Path, FString::Printf(TEXT(" is %.10g, outside %.10g to %.10g of the effect %s."), Number, Range.Lowest, Range.Highest, *Kind));
		}

		/**
		 * Why a channel of an effect of the screens may not be taken: the effect's kind
		 * does not read it, or a value or a step of it lies outside the kind's range.
		 */
		TOptional<FRefusal> RefusalOfEffectChannel(const FJsonObject& Effect, const TCHAR* const Name, const TOptional<CommandRanges::FRange>& Range, const FString& Path, const FString& Kind)
		{
			const TSharedPtr<FJsonObject>* Channel = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;
			const FString ChannelPath = Path + TEXT(".") + Name;

			if (!Effect.TryGetObjectField(Name, Channel) || (*Channel)->Values.IsEmpty())
			{
				return {};
			}

			if (!Range)
			{
				return Refused(ChannelPath, FString::Printf(TEXT(" is not read by the effect %s."), *Kind));
			}

			if ((*Channel)->TryGetArrayField(TEXT("Values"), Entries))
			{
				for (int32 Entry = 0; Entry < Entries->Num(); ++Entry)
				{
					if (TOptional<FRefusal> Refusal = RefusalOfReach((*Entries)[Entry]->AsNumber(), FString::Printf(TEXT("%s.Values[%d]"), *ChannelPath, Entry), *Range, Kind))
					{
						return Refusal;
					}
				}
			}

			// A swing moves the value by the whole range at most either way.
			const double Span = Range->Highest - Range->Lowest;
			const TPair<const TCHAR*, CommandRanges::FRange> Phasers[] = {{TEXT("Phaser"), *Range}, {TEXT("Swing"), CommandRanges::FRange{-Span, Span}}};

			for (const TPair<const TCHAR*, CommandRanges::FRange>& Moving : Phasers)
			{
				const TSharedPtr<FJsonObject>* Phaser = nullptr;

				if (!(*Channel)->TryGetObjectField(Moving.Key, Phaser) || !(*Phaser)->TryGetArrayField(TEXT("Steps"), Entries))
				{
					continue;
				}

				for (int32 Entry = 0; Entry < Entries->Num(); ++Entry)
				{
					double Number = 0.0;
					(*Entries)[Entry]->AsObject()->TryGetNumberField(TEXT("Value"), Number);

					if (TOptional<FRefusal> Refusal = RefusalOfReach(Number, FString::Printf(TEXT("%s.%s.Steps[%d].Value"), *ChannelPath, Moving.Key, Entry), Moving.Value, Kind))
					{
						return Refusal;
					}
				}
			}

			return {};
		}

		/**
		 * Why an effect of the screens may not be taken, though its fields are each well formed: it names no kind,
		 * gives a field its kind does not read, leaves the kind's range or spreads a channel.
		 */
		TOptional<FRefusal> RefusalOfScreenEffect(const FJsonObject& Effect, const FString& Path)
		{
			FString Name;

			if (!Effect.TryGetStringField(TEXT("Kind"), Name))
			{
				return Refused(Path, TEXT(" gives no Kind."));
			}

			const UEnum* const Kinds = StaticEnum<EPerihelionScreenEffectKind>();
			const int64 Value = Kinds->GetValueByNameString(Name);
			const FString Kind = Kinds->GetNameStringByValue(Value);
			const FScreenEffectFields& Read = FScreenEffectFields::Of(static_cast<EScreenEffect>(Value));

			const TPair<const TCHAR*, TOptional<CommandRanges::FRange>> Channels[] = {{TEXT("Amount"), Read.Amount}, {TEXT("Angle"), Read.Angle}, {TEXT("Size"), Read.Size}, {TEXT("Count"), Read.Count}};

			for (const TPair<const TCHAR*, TOptional<CommandRanges::FRange>>& Channel : Channels)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfEffectChannel(Effect, Channel.Key, Channel.Value, Path, Kind))
				{
					return Refusal;
				}
			}

			const TPair<const TCHAR*, bool> Plain[] = {{TEXT("Seed"), Read.bHasSeed}, {TEXT("Beats"), Read.bHasBeats}};

			for (const TPair<const TCHAR*, bool>& Field : Plain)
			{
				if (!Field.Value && HeldValueOf(Effect, Field.Key))
				{
					return Refused(FString::Printf(TEXT("%s.%s"), *Path, Field.Key), FString::Printf(TEXT(" is not read by the effect %s."), *Kind));
				}
			}

			return RefusalOfScreenSpreads(*FPerihelionScreenEffect::StaticStruct(), Effect, Path);
		}

		/**
		 * The effects a mask takes, as a sentence lists them.
		 */
		FString EffectsOfMasks()
		{
			const UEnum* const Kinds = StaticEnum<EPerihelionScreenEffectKind>();
			TArray<FString> Names;
			Algo::Transform(ScreenMasks::Effects, Names, [Kinds](const EPerihelionScreenEffectKind Kind) {
				return Kinds->GetNameStringByValue(static_cast<int64>(Kind));
			});
			const FString Last = Names.Pop();

			return FString::Join(Names, TEXT(", ")) + TEXT(" and ") + Last;
		}

		/**
		 * Why the mask of a layer of the screens' content may not be taken, though its fields and effects are each well
		 * formed: it has too many effects, one of them works on colours or light, or a channel is spread. Whether it
		 * has to name a drawing hangs on what it masks (`RefusalOfDrawingUse`).
		 */
		TOptional<FRefusal> RefusalOfMask(const FJsonObject& Mask, const FString& Path)
		{
			const TArray<TSharedPtr<FJsonValue>>* Effects = nullptr;

			if (!Mask.TryGetArrayField(TEXT("Effects"), Effects))
			{
				return RefusalOfScreenSpreads(*FPerihelionScreenMask::StaticStruct(), Mask, Path);
			}

			if (Effects->Num() > ScreenLimits::MostEffects)
			{
				return Refused(Path + TEXT(".Effects"), FString::Printf(TEXT(" lists %d effects; a mask has %d at most."), Effects->Num(), ScreenLimits::MostEffects));
			}

			const UEnum* const Kinds = StaticEnum<EPerihelionScreenEffectKind>();

			for (int32 Effect = 0; Effect < Effects->Num(); ++Effect)
			{
				const int64 Kind = Kinds->GetValueByNameString((*Effects)[Effect]->AsObject()->GetStringField(TEXT("Kind")));

				if (!MakeConstArrayView(ScreenMasks::Effects).Contains(static_cast<EPerihelionScreenEffectKind>(Kind)))
				{
					return Refused(FString::Printf(TEXT("%s.Effects[%d].Kind"), *Path, Effect), FString::Printf(TEXT(" is %s, which works on colours or light, and a mask has neither. It takes %s."), *Kinds->GetNameStringByValue(Kind), *EffectsOfMasks()));
				}
			}

			return RefusalOfScreenSpreads(*FPerihelionScreenMask::StaticStruct(), Mask, Path);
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

			if (Field.Struct == FPerihelionScreenEffect::StaticStruct())
			{
				return RefusalOfScreenEffect(**Object, Path);
			}

			if (Field.Struct == FPerihelionScreenDrawingElement::StaticStruct())
			{
				return RefusalOfElement(**Object, Path);
			}

			if (Field.Struct == FPerihelionScreenMask::StaticStruct())
			{
				return RefusalOfMask(**Object, Path);
			}

			return Field.Struct->IsChildOf(FPerihelionScreenLayerParameters::StaticStruct()) ? RefusalOfScreenLayer(*Field.Struct, **Object, Path) : TOptional<FRefusal>();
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
		 * Why a command that stores presets may not reach the desk, checked after the field checks: an entry lacks its
		 * name or what it stores, by the field that holds it, or the desk would hold more presets than it can.
		 */
		template <typename PresetsType> TOptional<FRefusal> RefusalOfStoring(const FJsonObject& Parameters, const PresetsType& Presets, const TCHAR* const Content)
		{
			const TSharedPtr<FJsonObject>* Command = nullptr;
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			if (!Parameters.TryGetObjectField(TEXT("Command"), Command) || !(*Command)->TryGetArrayField(TEXT("Presets"), Entries))
			{
				return {};
			}

			TSet<FString> Added;

			for (int32 Entry = 0; Entry < Entries->Num(); ++Entry)
			{
				const TSharedPtr<FJsonObject>& Fields = (*Entries)[Entry]->AsObject();
				const FString EntryPath = FString::Printf(TEXT("Command.Presets[%d]"), Entry);
				FString Name;

				if (!Fields->TryGetStringField(TEXT("Name"), Name))
				{
					return Refused(EntryPath, TEXT(" gives no Name to store it under."));
				}

				if (!Fields->HasField(Content))
				{
					return Refused(EntryPath, FString::Printf(TEXT(" gives no %s to store under %s."), Content, *Name));
				}

				if (!Presets.IsStored(Name))
				{
					Added.Add(Name);
				}

				if (Presets.Num() + Added.Num() > PresetsType::MostStored)
				{
					return Refused(EntryPath, FString::Printf(TEXT(" is one preset more than the desk holds, %d."), PresetsType::MostStored));
				}
			}

			return {};
		}

		/**
		 * Why a list of layers or overrides may not be taken, checked after the field checks: two of it have one name.
		 */
		TOptional<FRefusal> RefusalOfTwins(const FJsonObject& Entry, const TCHAR* const List, const FString& EntryPath)
		{
			const TArray<TSharedPtr<FJsonValue>>* Layers = nullptr;
			TSet<FString> Known;

			if (!Entry.TryGetArrayField(List, Layers))
			{
				return {};
			}

			for (int32 Layer = 0; Layer < Layers->Num(); ++Layer)
			{
				const FString Name = (*Layers)[Layer]->AsObject()->GetStringField(TEXT("Name"));
				bool bIsKnown = false;
				// A set of strings compares them without regard to case, as the desk compares names.
				Known.Add(Name, &bIsKnown);

				if (bIsKnown)
				{
					return Refused(FString::Printf(TEXT("%s.%s[%d].Name"), *EntryPath, List, Layer), FString::Printf(TEXT(" is %s, which an entry before it has."), *Name));
				}
			}

			return {};
		}

		/**
		 * Why the layers an entry lists may not reach the desk, checked after the
		 * field checks: there are too few or too many of them, or two have one name.
		 */
		TOptional<FRefusal> RefusalOfStack(const FJsonObject& Entry, const FString& EntryPath)
		{
			const int32 Layers = LengthOf(Entry, TEXT("Layers"));

			if (Layers < 1 || Layers > ScreenLimits::MostLayers)
			{
				return Refused(EntryPath + TEXT(".Layers"), FString::Printf(TEXT(" lists %d layers; a stack has 1 to %d."), Layers, ScreenLimits::MostLayers));
			}

			return RefusalOfTwins(Entry, TEXT("Layers"), EntryPath);
		}

		/**
		 * An entry as the desk gets it, by the engine's own reader of
		 * what Remote Control is sent. The field checks took the entry.
		 */
		template <typename EntryType> EntryType Read(const FJsonObject& Entry)
		{
			FString Json;
			FJsonSerializer::Serialize(MakeShared<FJsonObject>(Entry), TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json));
			const TArray<uint8> Bytes(reinterpret_cast<const uint8*>(*Json), Json.Len() * static_cast<int32>(sizeof(TCHAR)));
			FMemoryReader Reader(Bytes);
			FJsonStructDeserializerBackend Backend(Reader);
			EntryType Given;
			ensure(FStructDeserializer::Deserialize(Given, Backend));

			return Given;
		}

		/**
		 * Why a stack may not be drawn as a use shows it and as a command's field has it: it
		 * draws more pictures than the stage has time for. `Where` says what draws it so,
		 * after the count. The use has the overrides and the panels, and not always the stack.
		 */
		TOptional<FRefusal> RefusalOfPictures(const TConstArrayView<FPerihelionScreenLayer> Stack, const FPerihelionScreenUse& Use, const FScreenDrawings& Drawings, const FString& Path, const FString& Where)
		{
			const TArray<int32> Each = ScreenStackCost::PicturesOf(Stack, Use, Drawings);
			const int32 Pictures = Algo::Accumulate(Each, 0);

			if (Pictures <= ScreenLimits::MostPictures)
			{
				return {};
			}

			/**
			 * Whether a drawing masks a layer in the use.
			 */
			const auto IsMasked = [&Use](const FPerihelionScreenLayer& Layer) {
				return !Layer.Mask.Drawing.IsEmpty() || Algo::AnyOf(Use.Overrides, [&Layer](const FPerihelionScreenOverride& Override) {
					return Override.Name.Equals(Layer.Name, ESearchCase::IgnoreCase) && !Override.Mask.Drawing.IsEmpty();
				});
			};

			/**
			 * What a layer does with drawings, which cost more than the picture any other layer counts for, as the
			 * answer goes on after its name. Empty where it has none.
			 */
			const auto DrawingsOf = [&IsMasked](const FPerihelionScreenLayer& Layer) {
				TArray<FString> Ways;

				if (Layer.Generator == EPerihelionScreenGenerator::Drawing)
				{
					Ways.Add(TEXT("which shows a drawing"));
				}

				if (IsMasked(Layer))
				{
					Ways.Add(TEXT("which a drawing masks"));
				}

				return Ways.IsEmpty() ? FString() : TEXT(", ") + FString::Join(Ways, TEXT(" and "));
			};

			if (Algo::AnyOf(Stack, [&DrawingsOf](const FPerihelionScreenLayer& Layer) {
				return !DrawingsOf(Layer).IsEmpty();
			}))
			{
				const int32 Dearest = Each.IndexOfByKey(FMath::Max(Each));

				return Refused(Path, FString::Printf(TEXT(" draws %d pictures a texel%s, %d of them in the layer %s%s; a stack draws %d at most. %s"), Pictures, *Where, Each[Dearest], *Stack[Dearest].Name, *DrawingsOf(Stack[Dearest]),
										 ScreenLimits::MostPictures, *ScreenStackAdvice::WaysToLess(Stack, Use, Drawings)));
			}

			return Refused(Path, FString::Printf(TEXT(" draws %d pictures a texel%s; a stack draws %d at most: one for each layer, times its echoes, times three where a Split or a Glitch parts its colours, and times three where a Posterise cuts its light "
													  "into steps. Take out a layer, an Echo, a Split, a Glitch or a Posterise, or lower the Count of an Echo."),
									 Pictures, *Where, ScreenLimits::MostPictures));
		}

		/**
		 * The name of the surfaces a use is on.
		 */
		FString SurfacesOf(const FPerihelionScreenUse& Use)
		{
			return StaticEnum<EPerihelionScreenSurfaces>()->GetNameStringByValue(static_cast<int64>(Use.Surfaces));
		}

		/**
		 * Why the stack of a preset may not be drawn, by itself or in a held use that shows the preset.
		 */
		TOptional<FRefusal> RefusalOfPresetPictures(const FPerihelionScreenPreset& Preset, const FString& Path, const TConstArrayView<FPerihelionScreenUse> Uses, const FScreenDrawings& Drawings)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfPictures(Preset.Layers, {}, Drawings, Path, FString::Printf(TEXT(" as %s"), *Preset.Name)))
			{
				return Refusal;
			}

			for (const FPerihelionScreenUse& Use : Uses)
			{
				if (!Use.Preset.Equals(Preset.Name, ESearchCase::IgnoreCase))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = RefusalOfPictures(Preset.Layers, Use, Drawings, Path, FString::Printf(TEXT(" as the held use of %s on %s overrides it"), *Preset.Name, *SurfacesOf(Use))))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why a `SetScreenPresets` command may not reach the desk, checked after the field checks.
		 */
		TOptional<FRefusal> RefusalOfScreenPresets(const FJsonObject& Parameters, const FStoredPresets& Presets)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfStoring(Parameters, Presets.Screens, TEXT("Layers")))
			{
				return Refusal;
			}

			const TConstArrayView<TSharedPtr<FJsonValue>> Entries = EntriesOf(Parameters, TEXT("Presets"));

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				const FJsonObject& Preset = *Entries[Entry]->AsObject();
				const FString EntryPath = FString::Printf(TEXT("Command.Presets[%d]"), Entry);

				if (TOptional<FRefusal> Refusal = RefusalOfStack(Preset, EntryPath))
				{
					return Refusal;
				}

				if (TOptional<FRefusal> Refusal = RefusalOfPresetPictures(Read<FPerihelionScreenPreset>(Preset), EntryPath + TEXT(".Layers"), Presets.ScreenUses, Presets.Drawings))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Which stored preset or, where none does, which held use still shows a drawing.
		 */
		FString HolderOf(const FString& Drawing, const FStoredPresets& Presets)
		{
			const FPerihelionScreenPreset* const Preset = Presets.Screens.All().FindByPredicate([&Drawing](const FPerihelionScreenPreset& Each) {
				return FScreenDrawings::IsNamedIn(Each.Layers, {}, Drawing);
			});

			if (Preset)
			{
				return FString::Printf(TEXT("%s in the preset %s"), *Drawing, *Preset->Name);
			}

			const FPerihelionScreenUse* const Use = Presets.ScreenUses.FindByPredicate([&Drawing](const FPerihelionScreenUse& Each) {
				return FScreenDrawings::IsNamedIn(Each.Layers, Each.Overrides, Drawing);
			});

			return Use ? FString::Printf(TEXT("%s in the held use on %s"), *Drawing, *SurfacesOf(*Use)) : Drawing;
		}

		/**
		 * Why the desk has no room for drawings, by their names in the order a command
		 * lists them. A removed one that is still shown takes as much room as a stored one.
		 */
		TOptional<FRefusal> RefusalOfRoom(const TConstArrayView<FString> Names, const FStoredPresets& Presets)
		{
			const TArray<FString> Kept = Presets.Drawings.Kept();
			int32 Held = Presets.Drawings.Num() + Kept.Num();

			for (int32 Entry = 0; Entry < Names.Num(); ++Entry)
			{
				Held += Presets.Drawings.Find(Names[Entry]).IsValid() ? 0 : 1;

				if (Held <= FScreenDrawings::MostStored)
				{
					continue;
				}

				FString Reason = FString::Printf(TEXT(" is one drawing more than the desk holds, %d: remove one first."), FScreenDrawings::MostStored);

				if (!Kept.IsEmpty())
				{
					Reason += TEXT(" A removed one counts for as long as something shows it: ");
					Reason += FString::JoinBy(Kept, TEXT(", "), [&Presets](const FString& Drawing) {
						return HolderOf(Drawing, Presets);
					});
					Reason += TEXT(".");
				}

				return Refused(FString::Printf(TEXT("Command.Drawings[%d]"), Entry), Reason);
			}

			return {};
		}

		/**
		 * Why a `SetScreenDrawings` command may not be built, checked after the field checks: it lists no drawing or
		 * too many, an entry lacks its name or its text, two have one name, or the desk has no room for them.
		 */
		TOptional<FRefusal> RefusalOfScreenDrawings(const FJsonObject& Parameters, const FStoredPresets& Presets)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Entries = EntriesOf(Parameters, TEXT("Drawings"));
			TArray<FString> Names;

			if (Entries.IsEmpty() || Entries.Num() > ScreenLimits::MostDrawings)
			{
				return Refused(TEXT("Command.Drawings"), FString::Printf(TEXT(" lists %d drawings; a command stores 1 to %d."), Entries.Num(), ScreenLimits::MostDrawings));
			}

			for (int32 Entry = 0; Entry < Entries.Num(); ++Entry)
			{
				const FJsonObject& Drawing = *Entries[Entry]->AsObject();
				const FString EntryPath = FString::Printf(TEXT("Command.Drawings[%d]"), Entry);
				FString Name;

				if (!Drawing.TryGetStringField(TEXT("Name"), Name))
				{
					return Refused(EntryPath, TEXT(" gives no Name to store it under."));
				}

				if (!Drawing.HasField(TEXT("Svg")))
				{
					return Refused(EntryPath, FString::Printf(TEXT(" gives no Svg to store under %s."), *Name));
				}

				// An array of strings compares them without regard to case, as the desk compares names.
				if (Names.Contains(Name))
				{
					return Refused(EntryPath + TEXT(".Name"), FString::Printf(TEXT(" is %s, which an entry before it has."), *Name));
				}

				Names.Add(Name);
			}

			return RefusalOfRoom(Names, Presets);
		}

		/**
		 * Why a drawing may not be stored, though it can be drawn: a stored preset or a held use that shows it would
		 * draw more with it than the stage has time for. The drawings hold it already.
		 */
		TOptional<FRefusal> RefusalOfDrawingPictures(const FString& Name, const FString& Path, const FScreenDrawings& Drawings, const FStoredPresets& Presets)
		{
			for (const FPerihelionScreenPreset& Preset : Presets.Screens.All())
			{
				if (!FScreenDrawings::IsNamedIn(Preset.Layers, {}, Name))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = RefusalOfPictures(Preset.Layers, {}, Drawings, Path, FString::Printf(TEXT(" with the preset %s"), *Preset.Name)))
				{
					return Refusal;
				}
			}

			for (const FPerihelionScreenUse& Use : Presets.ScreenUses)
			{
				const FPerihelionScreenPreset* const Preset = Use.Preset.IsEmpty() ? nullptr : Presets.Screens.Find(Use.Preset);
				const TArray<FPerihelionScreenLayer>& Stack = Preset ? Preset->Layers : Use.Layers;

				if (!FScreenDrawings::IsNamedIn(Stack, Use.Overrides, Name))
				{
					continue;
				}

				if (TOptional<FRefusal> Refusal = RefusalOfPictures(Stack, Use, Drawings, Path, FString::Printf(TEXT(" with the held use on %s"), *SurfacesOf(Use))))
				{
					return Refusal;
				}
			}

			return {};
		}

		/**
		 * Why a use of the screens may not reach the desk, checked after the field checks: it
		 * shows a preset and layers of its own or neither, its layers make no stack, it overrides
		 * one layer twice or too many, its stack draws too much, or its selection picks no panel.
		 */
		TOptional<FRefusal> RefusalOfScreenUse(const FJsonObject& Use, const FString& UsePath, const FStoredPresets& Presets)
		{
			const bool bHasPreset = Use.HasField(TEXT("Preset"));
			const bool bHasLayers = Use.HasField(TEXT("Layers"));

			if (bHasPreset && bHasLayers)
			{
				return Refused(UsePath + TEXT(".Preset"), TEXT(" is not read beside Layers: a use shows a preset or layers of its own."));
			}

			if (!bHasPreset && !bHasLayers)
			{
				return Refused(UsePath, TEXT(" shows nothing: it gives a Preset or Layers."));
			}

			if (TOptional<FRefusal> Refusal = bHasLayers ? RefusalOfStack(Use, UsePath) : TOptional<FRefusal>())
			{
				return Refusal;
			}

			if (const int32 Overrides = LengthOf(Use, TEXT("Overrides")); Overrides > ScreenLimits::MostOverrides)
			{
				return Refused(UsePath + TEXT(".Overrides"), FString::Printf(TEXT(" lists %d overrides; a use has %d at most."), Overrides, ScreenLimits::MostOverrides));
			}

			if (TOptional<FRefusal> Refusal = RefusalOfTwins(Use, TEXT("Overrides"), UsePath))
			{
				return Refusal;
			}

			const FPerihelionScreenUse Given = Read<FPerihelionScreenUse>(Use);
			// The field checks took the name, so the desk holds the preset.
			const TOptional<FRefusal> Refusal = bHasLayers ? RefusalOfPictures(Given.Layers, Given, Presets.Drawings, UsePath + TEXT(".Layers"), TEXT(" with its overrides"))
														   : RefusalOfPictures(Presets.Screens.Find(Given.Preset)->Layers, Given, Presets.Drawings, UsePath + TEXT(".Preset"), FString::Printf(TEXT(" as this use overrides %s"), *Given.Preset));

			return Refusal ? Refusal : CommandRules::RefusalOfSelection(Given, UsePath);
		}

		/**
		 * Why a `SetScreens` command may not reach the desk, checked after the field checks.
		 */
		TOptional<FRefusal> RefusalOfScreenUses(const FJsonObject& Parameters, const FStoredPresets& Presets)
		{
			const TConstArrayView<TSharedPtr<FJsonValue>> Uses = EntriesOf(Parameters, TEXT("Uses"));

			if (Uses.Num() > ScreenLimits::MostUses)
			{
				return Refused(TEXT("Command.Uses"), FString::Printf(TEXT(" lists %d uses; there are %d panels to cover."), Uses.Num(), ScreenLimits::MostUses));
			}

			for (int32 Use = 0; Use < Uses.Num(); ++Use)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfScreenUse(*Uses[Use]->AsObject(), FString::Printf(TEXT("Command.Uses[%d]"), Use), Presets))
				{
					return Refusal;
				}
			}

			return {};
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
			const TSharedPtr<FJsonObject>* Parameters = nullptr;

			if (!bIsStoring && !Request.HasField(TEXT("parameters")))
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

	TOptional<FRefusal> RefusalOf(const TConstArrayView<FScreenDrawings::FBuilt> Built, const FStoredPresets& Presets)
	{
		TArray<FString> Names;
		FScreenDrawings Stored = Presets.Drawings;

		for (const FScreenDrawings::FBuilt& Each : Built)
		{
			Names.Add(Each.Name);
			Stored.Store(Each);
		}

		if (TOptional<FRefusal> Refusal = RefusalOfRoom(Names, Presets))
		{
			return Refusal;
		}

		for (int32 Entry = 0; Entry < Names.Num(); ++Entry)
		{
			if (TOptional<FRefusal> Refusal = RefusalOfDrawingPictures(Names[Entry], FString::Printf(TEXT("Command.Drawings[%d].Svg"), Entry), Stored, Presets))
			{
				return Refusal;
			}
		}

		return {};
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
			return RefusalOfStoring(Parameters, Presets.Colors, TEXT("Color"));
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenPresets))
		{
			return RefusalOfScreenPresets(Parameters, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreens))
		{
			return RefusalOfScreenUses(Parameters, Presets);
		}

		if (Function.GetFName() == GET_FUNCTION_NAME_CHECKED(APerihelionStage, SetScreenDrawings))
		{
			return RefusalOfScreenDrawings(Parameters, Presets);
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
