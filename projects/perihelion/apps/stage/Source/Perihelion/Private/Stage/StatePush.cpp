#include "Stage/StatePush.h"

#include "Policies/CondensedJsonPrintPolicy.h"
#include "Serialization/JsonWriter.h"
#include "UObject/EnumProperty.h"
#include "UObject/PropertyOptional.h"
#include "UObject/StructOnScope.h"
#include "UObject/UnrealType.h"

#include "PerihelionColors.h"
#include "PerihelionCounts.h"
#include "PerihelionNumbers.h"
#include "PerihelionScreenMask.h"
#include "PerihelionStageState.h"

namespace Perihelion::StatePush
{
	namespace
	{
		/**
		 * Writes a push's text on one line.
		 */
		using FWriter = TJsonWriter<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>;

		/**
		 * Whether a field may be left out where it is as its struct starts: one that can be empty or unset, a
		 * parameter's channel, which then gives nothing, or a layer's mask, which then masks nothing. Everything else
		 * is always written, so no client has to know what it starts with, and a black colour is still a colour.
		 */
		bool MayBeLeftOut(const FProperty& Field)
		{
			if (const FStructProperty* const Struct = CastField<FStructProperty>(&Field))
			{
				return Struct->Struct == FPerihelionNumbers::StaticStruct() || Struct->Struct == FPerihelionCounts::StaticStruct() || Struct->Struct == FPerihelionColors::StaticStruct() || Struct->Struct == FPerihelionScreenMask::StaticStruct();
			}

			return Field.IsA<FArrayProperty>() || Field.IsA<FOptionalProperty>() || Field.IsA<FStrProperty>();
		}

		void WriteStruct(FWriter& Writer, const UStruct& Struct, const void* Values);

		/**
		 * Writes the value of a property, whose name is written already where it has one.
		 */
		void WriteValue(FWriter& Writer, const FProperty& Property, const void* const Value)
		{
			if (const FOptionalProperty* const Optional = CastField<FOptionalProperty>(&Property))
			{
				Writer.WriteObjectStart();

				if (const void* const Set = Optional->GetValuePointerForReadIfSet(Value))
				{
					Writer.WriteIdentifierPrefix(Optional->GetName());
					WriteValue(Writer, *Optional->GetValueProperty(), Set);
				}

				Writer.WriteObjectEnd();
			}
			else if (const FArrayProperty* const Array = CastField<FArrayProperty>(&Property))
			{
				FScriptArrayHelper Entries(Array, Value);
				Writer.WriteArrayStart();

				for (int32 Index = 0; Index < Entries.Num(); ++Index)
				{
					WriteValue(Writer, *Array->Inner, Entries.GetRawPtr(Index));
				}

				Writer.WriteArrayEnd();
			}
			else if (const FStructProperty* const Struct = CastField<FStructProperty>(&Property))
			{
				WriteStruct(Writer, *Struct->Struct, Value);
			}
			else if (const FEnumProperty* const Enum = CastField<FEnumProperty>(&Property))
			{
				Writer.WriteValue(Enum->GetEnum()->GetNameStringByValue(Enum->GetUnderlyingProperty()->GetSignedIntPropertyValue(Value)));
			}
			else if (const FBoolProperty* const Bool = CastField<FBoolProperty>(&Property))
			{
				Writer.WriteValue(Bool->GetPropertyValue(Value));
			}
			else if (Property.IsA<FStrProperty>())
			{
				Writer.WriteValue(FStrProperty::GetPropertyValue(Value));
			}
			else
			{
				const FNumericProperty& Number = *CastFieldChecked<FNumericProperty>(&Property);

				if (Number.IsInteger())
				{
					Writer.WriteValue(Number.GetSignedIntPropertyValue(Value));
				}
				else
				{
					Writer.WriteValue(Number.GetFloatingPointPropertyValue(Value));
				}
			}
		}

		/**
		 * Writes a struct's values as an object, without the fields that may be left out as they are.
		 */
		void WriteStruct(FWriter& Writer, const UStruct& Struct, const void* const Values)
		{
			const FStructOnScope Start(&Struct);
			Writer.WriteObjectStart();

			for (TFieldIterator<FProperty> Field(&Struct); Field; ++Field)
			{
				if (!MayBeLeftOut(**Field) || !Field->Identical_InContainer(Values, Start.GetStructMemory()))
				{
					Writer.WriteIdentifierPrefix(Field->GetName());
					WriteValue(Writer, **Field, Field->ContainerPtrToValuePtr<void>(Values));
				}
			}

			Writer.WriteObjectEnd();
		}

		/**
		 * The push of some fields of a state, which are as much of it as a word says.
		 */
		TArray<uint8> PushOf(const FPerihelionStageState& State, const FFields& Fields, const TCHAR* const Extent)
		{
			FString Json;
			const TSharedRef<FWriter> Writer = TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Json);
			Writer->WriteObjectStart();
			Writer->WriteValue(TEXT("Type"), TEXT("StageStateChanged"));
			Writer->WriteValue(TEXT("Extent"), Extent);
			Writer->WriteObjectStart(TEXT("State"));

			for (const FProperty* const Field : Fields)
			{
				Writer->WriteIdentifierPrefix(Field->GetName());
				WriteValue(*Writer, *Field, Field->ContainerPtrToValuePtr<void>(&State));
			}

			Writer->WriteObjectEnd();
			Writer->WriteObjectEnd();
			Writer->Close();
			const FTCHARToUTF8 Utf8(*Json);

			return TArray<uint8>(reinterpret_cast<const uint8*>(Utf8.Get()), Utf8.Length());
		}
	}

	FFields ChangedBetween(const FPerihelionStageState& Before, const FPerihelionStageState& After)
	{
		FFields Changed;

		for (TFieldIterator<FProperty> Field(FPerihelionStageState::StaticStruct()); Field; ++Field)
		{
			if (!Field->Identical_InContainer(&Before, &After))
			{
				Changed.Add(*Field);
			}
		}

		return Changed;
	}

	void Copy(const FFields& Fields, const FPerihelionStageState& From, FPerihelionStageState& To)
	{
		for (const FProperty* const Field : Fields)
		{
			Field->CopyCompleteValue_InContainer(&To, &From);
		}
	}

	TArray<uint8> WholeOf(const FPerihelionStageState& State)
	{
		FFields All;

		for (TFieldIterator<FProperty> Field(FPerihelionStageState::StaticStruct()); Field; ++Field)
		{
			All.Add(*Field);
		}

		return PushOf(State, All, TEXT("Whole"));
	}

	TArray<uint8> ChangesOf(const FPerihelionStageState& State, const FFields& Changed)
	{
		return PushOf(State, Changed, TEXT("Changes"));
	}
}
