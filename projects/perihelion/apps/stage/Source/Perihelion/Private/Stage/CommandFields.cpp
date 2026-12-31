#include "Stage/CommandFields.h"

#include "UObject/EnumProperty.h"
#include "UObject/PropertyOptional.h"
#include "UObject/StructOnScope.h"
#include "UObject/UnrealType.h"

#include "PerihelionColor.h"
#include "PerihelionFixture.h"
#include "PerihelionFixtureGroup.h"
#include "PerihelionLaser.h"
#include "PerihelionLaserBank.h"
#include "PerihelionPixelLine.h"
#include "PerihelionScreenDrawingElement.h"
#include "PerihelionScreenEffect.h"
#include "PerihelionScreenLayer.h"
#include "PerihelionScreenMask.h"
#include "PerihelionScreenOverride.h"
#include "PerihelionSelection.h"
#include "PerihelionStrobe.h"
#include "Stage/CommandRanges.h"
#include "Stage/CommandRules.h"
#include "Stage/Names.h"
#include "Stage/ScreenStackRules.h"

namespace Perihelion::CommandFields
{
	namespace
	{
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
		TOptional<FRefusal> RefusalOfObject(const UStruct& Struct, const FJsonObject& Object, const FString& Path, const FString& Pattern, const FTerms& Terms)
		{
			for (const FJsonEntry& Entry : Object.Values)
			{
				const FString Key(*Entry.Key);
				const FProperty* const Field = FieldOf(Struct, Key, Terms.Capitals);

				if (!Field)
				{
					return Refused(Path + TEXT(".") + Key, FString::Printf(TEXT(" is no field of %s%s."), *Struct.GetName(), Terms.bNamesRules ? TEXT(" (known-fields)") : TEXT("")));
				}

				if (TOptional<FRefusal> Refusal = RefusalOfValue(*Field, *Entry.Value, Path + TEXT(".") + Field->GetName(), Pattern + TEXT(".") + Field->GetName(), Terms))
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
		TOptional<FRefusal> RefusalOfText(const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms)
		{
			FString Text;

			if (Value.Type != EJson::String || !Value.TryGetString(Text))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not a %s."), KindOf(Value), IsName(Pattern) ? TEXT("name") : TEXT("string")));
			}

			TOptional<FRefusal> Refusal = CommandRules::RefusalOfText(Text, Path, Pattern, Terms.Presets);
			const CommandRanges::FDeclared* const Declared = Refusal && Terms.bNamesRules && Names::IsWellFormed(Text) ? CommandRanges::Find(Pattern) : nullptr;

			if (const CommandRanges::FPresetName* const Preset = Declared ? Declared->Bound.TryGet<CommandRanges::FPresetName>() : nullptr)
			{
				Refusal->Message.RemoveFromEnd(TEXT("."));
				Refusal->Message += Preset->Use == CommandRanges::EPresetUse::Stores ? TEXT(" (palette-names).") : TEXT(" (known-names).");
			}

			return Refusal;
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
		TOptional<FRefusal> RefusalOfOptional(const FOptionalProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms)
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

			if (!Key.Equals(Field.GetName(), Terms.Capitals))
			{
				return Refused(Path, FString::Printf(TEXT(" is optional, so it is {} or {\"%s\": <value>}, not {\"%s\": ...}."), *Field.GetName(), *Key));
			}

			return RefusalOfValue(*Field.GetValueProperty(), *Held.Value, Path, Pattern, Terms);
		}

		/**
		 * Why a value may not stand for an array: it is none, or one of its entries may not stand for the array's kind.
		 */
		TOptional<FRefusal> RefusalOfArray(const FArrayProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms)
		{
			const TArray<TSharedPtr<FJsonValue>>* Entries = nullptr;

			if (Value.Type != EJson::Array || !Value.TryGetArray(Entries))
			{
				return Refused(Path, FString::Printf(TEXT(" is %s, not an array."), KindOf(Value)));
			}

			for (int32 Index = 0; Index < Entries->Num(); ++Index)
			{
				if (TOptional<FRefusal> Refusal = RefusalOfValue(*Field.Inner, *(*Entries)[Index], FString::Printf(TEXT("%s[%d]"), *Path, Index), Pattern + TEXT("[]"), Terms))
				{
					return Refusal;
				}
			}

			return {};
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
		 * Why a value may not stand for an enumerator: it names none of the enum's, or the one that only counts them.
		 */
		TOptional<FRefusal> RefusalOfEnumerator(const UEnum& Enum, const FJsonValue& Value, const FString& Path, const ESearchCase::Type Capitals)
		{
			FString Name;
			const int32 Index = Value.Type == EJson::String && Value.TryGetString(Name) ? Enum.GetIndexByNameString(Name) : INDEX_NONE;
			const bool bIsWritten = Index != INDEX_NONE && (Capitals == ESearchCase::IgnoreCase || Enum.GetNameStringByIndex(Index).Equals(Name, ESearchCase::CaseSensitive));

			return CommandRules::RefusalOfEnumerator(Enum, bIsWritten ? Index : INDEX_NONE, Path);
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
	}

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

	const FProperty* FieldOf(const UStruct& Struct, const FString& Key, const ESearchCase::Type Capitals)
	{
		for (TFieldIterator<FProperty> Field(&Struct); Field; ++Field)
		{
			if (Field->GetName().Equals(Key, Capitals))
			{
				return *Field;
			}
		}

		return nullptr;
	}

	double NumberOf(const FNumericProperty& Field, const void* const Struct)
	{
		const void* const Number = Field.ContainerPtrToValuePtr<void>(Struct);

		return Field.IsInteger() ? static_cast<double>(Field.GetSignedIntPropertyValue(Number)) : Field.GetFloatingPointPropertyValue(Number);
	}

	TOptional<FRefusal> RefusalOfValue(const FProperty& Field, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms)
	{
		if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Field))
		{
			return RefusalOfOptional(*Optional, Value, Path, Pattern, Terms);
		}

		if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Field))
		{
			return RefusalOfArray(*Array, Value, Path, Pattern, Terms);
		}

		if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
		{
			return RefusalOfStruct(*Struct->Struct, Value, Path, Pattern, Terms);
		}

		if (const UEnum* const Enum = EnumOf(Field))
		{
			return RefusalOfEnumerator(*Enum, Value, Path, Terms.Capitals);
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
			return RefusalOfText(Value, Path, Pattern, Terms);
		}

		return Refused(Path, TEXT(" is a field the stage takes no value for."));
	}

	TOptional<FRefusal> RefusalOfStruct(const UStruct& Struct, const FJsonValue& Value, const FString& Path, const FString& Pattern, const FTerms& Terms)
	{
		const TSharedPtr<FJsonObject>* Object = nullptr;

		if (Value.Type != EJson::Object || !Value.TryGetObject(Object))
		{
			return Refused(Path, FString::Printf(TEXT(" is %s, not an object."), KindOf(Value)));
		}

		if (TOptional<FRefusal> Refusal = RefusalOfObject(Struct, **Object, Path, Pattern, Terms))
		{
			return Refusal;
		}

		if (CommandRules::IsChannel(&Struct))
		{
			return CommandRules::RefusalOfChannel(GivenBy(**Object), Path);
		}

		if (&Struct == FPerihelionColor::StaticStruct())
		{
			return CommandRules::RefusalOfColor((*Object)->HasField(TEXT("Preset")), (*Object)->Values.Num() > 1, Path);
		}

		return CommandRules::IsPicturePart(&Struct) ? RefusalOfPicturePart(Struct, **Object, Path) : TOptional<FRefusal>();
	}

	TOptional<FRefusal> RefusalOfFixturePlace(const FJsonObject& Entry, const FString& Path)
	{
		const TSharedPtr<FJsonObject>* Channels = nullptr;
		const int32 Blades = Entry.TryGetObjectField(TEXT("Parameters"), Channels) ? LengthOf(**Channels, TEXT("Framing")) : 0;
		const TOptional<FRefusal> OfFraming = CommandRules::RefusalOfFraming(Blades, Path);

		return OfFraming ? OfFraming : CommandRules::RefusalOfPlace(FixtureOf(Entry), Path);
	}

	TOptional<FRefusal> RefusalOfFixtureSelection(const FJsonObject& Entry, const FString& Path)
	{
		return CommandRules::RefusalOfSelection(FixtureOf(Entry), Path);
	}

	TOptional<FRefusal> RefusalOfLaserPlace(const FJsonObject& Entry, const FString& Path)
	{
		return CommandRules::RefusalOfPlace(LaserOf(Entry), Entry.HasField(TEXT("Index")), Path);
	}

	TOptional<FRefusal> RefusalOfLaserSelection(const FJsonObject& Entry, const FString& Path)
	{
		return CommandRules::RefusalOfSelection(LaserOf(Entry), Path);
	}

	TOptional<FRefusal> RefusalOfStrobePlace(const FJsonObject& Entry, const FString& Path)
	{
		FPerihelionStrobe Strobe;
		Strobe.Index = CountOf(Entry, TEXT("Index"));
		Strobe.Row = CountOf(Entry, TEXT("Row"));
		Strobe.Column = CountOf(Entry, TEXT("Column"));

		return CommandRules::RefusalOfPlace(Strobe, Path);
	}

	TOptional<FRefusal> RefusalOfPixelLinePlace(const FJsonObject& Entry, const FString& Path)
	{
		FPerihelionPixelLine Line;
		Line.Line = CountOf(Entry, TEXT("Line"));
		Line.From = NumberIn(Entry, TEXT("From"));
		Line.To = NumberIn(Entry, TEXT("To"));

		return CommandRules::RefusalOfPlace(Line, Path);
	}
}
