#include "Documents/DocumentShape.h"

#include "Algo/AllOf.h"
#include "Algo/Find.h"
#include "UObject/Class.h"

#include "Screens/WrittenText.h"
#include "Stage/CommandFields.h"
#include "Stage/CommandRanges.h"
#include "Stage/Names.h"
#include "Stage/QuotedText.h"

namespace Perihelion::DocumentShape
{
	using CommandFields::FJsonEntry;
	using CommandFields::FTerms;
	using CommandFields::KindOf;

	namespace
	{
		/**
		 * The field by which an object says which of its forms it is.
		 */
		constexpr const TCHAR* KindField = TEXT("Kind");

		/**
		 * The field that an entry of heads has where it sends them to a stored position.
		 */
		constexpr const TCHAR* PositionField = TEXT("Position");

		/**
		 * The most characters of an ID.
		 */
		constexpr int32 LongestId = 64;

		/**
		 * The most characters of words for people.
		 */
		constexpr int32 MostWords = 255;

		/**
		 * The largest number in what is written as a command takes it, on either side of 0.
		 */
		constexpr double LargestNumber = 65535.0;

		/**
		 * The path of a field of an object; that of a document itself is empty.
		 */
		FString PathOf(const FString& Object, const FString& Field)
		{
			return Object.IsEmpty() ? Field : Object + TEXT(".") + Field;
		}

		/**
		 * The refusal of a value for its type.
		 */
		FRefusal WrongType(const FString& Path, const FJsonValue& Value, const TCHAR* const Due)
		{
			return Refused(Path, FString::Printf(TEXT(" is %s, not %s."), KindOf(Value), Due));
		}

		/**
		 * Whether a text may be an ID.
		 */
		bool IsId(const FString& Text)
		{
			return !Text.IsEmpty() && Text.Len() <= LongestId && Algo::AllOf(Text, [](const TCHAR Character) {
				return (Character >= TEXT('0') && Character <= TEXT('9')) || (Character >= TEXT('a') && Character <= TEXT('z')) || Character == TEXT('-');
			});
		}

		/**
		 * A number that is too large, and where it lies in the value that was looked through.
		 */
		struct FLargeNumber
		{
			/**
			 * The number.
			 */
			double Number = 0.0;

			/**
			 * Its path from that value on (`.Parameters.Pan`), empty where the value is the number.
			 */
			FString Path;
		};

		/**
		 * The first number in a value that is too large. The path is put together on the way
		 * back from it alone: a list may hold millions of numbers, and most Scores no such one.
		 */
		TOptional<FLargeNumber> LargeNumberIn(const FJsonValue& Value)
		{
			if (Value.Type == EJson::Number && FMath::Abs(Value.AsNumber()) > LargestNumber)
			{
				return FLargeNumber{.Number = Value.AsNumber()};
			}

			if (Value.Type == EJson::Array)
			{
				const TArray<TSharedPtr<FJsonValue>>& Elements = Value.AsArray();

				for (int32 Index = 0; Index < Elements.Num(); ++Index)
				{
					if (TOptional<FLargeNumber> Large = LargeNumberIn(*Elements[Index]))
					{
						Large->Path = FString::Printf(TEXT("[%d]%s"), Index, *Large->Path);

						return Large;
					}
				}
			}

			if (Value.Type == EJson::Object)
			{
				for (const FJsonEntry& Entry : Value.AsObject()->Values)
				{
					if (TOptional<FLargeNumber> Large = LargeNumberIn(*Entry.Value))
					{
						Large->Path = FString::Printf(TEXT(".%s%s"), *Entry.Key, *Large->Path);

						return Large;
					}
				}
			}

			return {};
		}

		/**
		 * Why a number somewhere in what is written as a command takes it may not stand there,
		 * whatever its field takes: a field with no range of its own takes any number of its type.
		 */
		TOptional<FRefusal> RefusalOfLargeNumbers(const FJsonValue& Value, const FString& Path)
		{
			const TOptional<FLargeNumber> Large = LargeNumberIn(Value);

			return Large ? Refused(Path + Large->Path, FString::Printf(TEXT(" is %.10g, outside %.10g to %.10g (small-numbers)."), Large->Number, -LargestNumber, LargestNumber)) : TOptional<FRefusal>();
		}

		/**
		 * Goes through a value of each kind for what is wrong with it.
		 */
		struct FCheck
		{
			/**
			 * The value.
			 */
			const FJsonValue& Value;

			/**
			 * Its path.
			 */
			const FString& Path;

			/**
			 * What it is checked against beside its shape.
			 */
			const FTerms& Terms;

			/**
			 * A number.
			 */
			TOptional<FRefusal> operator()(const FNumber& Number) const
			{
				if (Value.Type != EJson::Number)
				{
					return WrongType(Path, Value, TEXT("a number"));
				}

				const double Given = Value.AsNumber();

				if (Given < Number.Lowest || Given > Number.Highest)
				{
					return Refused(Path, FString::Printf(TEXT(" is %.10g, outside %.10g to %.10g."), Given, Number.Lowest, Number.Highest));
				}

				return Number.bIsWhole && FMath::Frac(Given) != 0.0 ? Refused(Path, FString::Printf(TEXT(" is %.10g, not a whole number."), Given)) : TOptional<FRefusal>();
			}

			/**
			 * A truth value.
			 */
			TOptional<FRefusal> operator()(const FSwitch& /*Switch*/) const
			{
				return Value.Type == EJson::Boolean ? TOptional<FRefusal>() : WrongType(Path, Value, TEXT("a boolean"));
			}

			/**
			 * One of a few words.
			 */
			TOptional<FRefusal> operator()(const FWords& Words) const
			{
				if (Value.Type != EJson::String)
				{
					return WrongType(Path, Value, TEXT("a string"));
				}

				const FString Given = Value.AsString();

				const bool bIsTaken = Words.Taken.ContainsByPredicate([&Given](const TCHAR* const Word) {
					return Given.Equals(Word, ESearchCase::CaseSensitive);
				});

				return bIsTaken ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is %s, not one of %s."), *QuotedOf(Given), *FString::Join(Words.Taken, TEXT(", "))));
			}

			/**
			 * A text.
			 */
			TOptional<FRefusal> operator()(const FWriting& Writing) const
			{
				if (Value.Type != EJson::String)
				{
					return WrongType(Path, Value, TEXT("a string"));
				}

				const FString Given = Value.AsString();

				switch (Writing.Form)
				{
					case ETextForm::Id:
						return IsId(Given) ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is no ID: 1 to %d small letters, digits and -."), LongestId));
					case ETextForm::Digest:
						return CommandRanges::FDigest::IsOne(Given) ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is no ID: %d digits, 0 to 9 and a to f."), CommandRanges::FDigest::Digits));
					case ETextForm::Name:
						return Names::IsWellFormed(Given) ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" is no name: a letter, then letters, digits, spaces, - and _, %d characters at most."), Names::Longest));
					case ETextForm::Words:
					{
						const int32 Length = WrittenText::Composed(Given).Len();

						return Length >= 1 && Length <= MostWords ? TOptional<FRefusal>() : Refused(Path, FString::Printf(TEXT(" holds %d characters; it takes 1 to %d."), Length, MostWords));
					}
				}

				checkNoEntry();

				return {};
			}

			/**
			 * A list.
			 */
			TOptional<FRefusal> operator()(const FList& List) const
			{
				if (Value.Type != EJson::Array)
				{
					return WrongType(Path, Value, TEXT("an array"));
				}

				const TArray<TSharedPtr<FJsonValue>>& Elements = Value.AsArray();

				if (Elements.Num() < List.Least || Elements.Num() > List.Most)
				{
					return Refused(Path, FString::Printf(TEXT(" lists %d; it takes %d to %d."), Elements.Num(), List.Least, List.Most));
				}

				for (int32 Index = 0; Index < Elements.Num(); ++Index)
				{
					if (TOptional<FRefusal> Refusal = RefusalOf(List.Element, *Elements[Index], FString::Printf(TEXT("%s[%d]"), *Path, Index), Terms))
					{
						return Refusal;
					}
				}

				return {};
			}

			/**
			 * The fields of an object, beside one that is checked already.
			 */
			TOptional<FRefusal> OfFields(const FJsonObject& Object, const TConstArrayView<FField> Fields, const TCHAR* const Checked = TEXT("")) const
			{
				for (const FJsonEntry& Entry : Object.Values)
				{
					const FString Key(*Entry.Key);

					if (Key.Equals(Checked, ESearchCase::CaseSensitive))
					{
						continue;
					}

					const FField* const Field = Algo::FindByPredicate(Fields, [&Key](const FField& Each) {
						return Key.Equals(Each.Name, ESearchCase::CaseSensitive);
					});

					if (!Field)
					{
						return Refused(PathOf(Path, Key), TEXT(" is no field here (known-fields)."));
					}

					if (TOptional<FRefusal> Refusal = RefusalOf(Field->Shape, *Entry.Value, PathOf(Path, Key), Terms))
					{
						return Refusal;
					}
				}

				for (const FField& Field : Fields)
				{
					if (Field.Presence == EPresence::Required && !Object.HasField(Field.Name))
					{
						return Refused(PathOf(Path, Field.Name), TEXT(" is missing."));
					}
				}

				return {};
			}

			/**
			 * An object.
			 */
			TOptional<FRefusal> operator()(const FObject& Object) const
			{
				if (Value.Type != EJson::Object)
				{
					return WrongType(Path, Value, TEXT("an object"));
				}

				const FJsonObject& Given = *Value.AsObject();

				return Terms.KnownRight && Terms.KnownRight->Contains(&Given) ? TOptional<FRefusal>() : OfFields(Given, Object.Fields);
			}

			/**
			 * An object in one of several forms.
			 */
			TOptional<FRefusal> operator()(const FForms& Forms) const
			{
				if (Value.Type != EJson::Object)
				{
					return WrongType(Path, Value, TEXT("an object"));
				}

				const FJsonObject& Object = *Value.AsObject();
				const TSharedPtr<FJsonValue> Kind = Object.TryGetField(KindField);

				if (!Kind)
				{
					return Refused(PathOf(Path, KindField), TEXT(" is missing."));
				}

				FWords Kinds;

				for (const FForm& Form : Forms.Taken)
				{
					Kinds.Taken.Add(Form.Kind);

					if (Kind->Type == EJson::String && Kind->AsString().Equals(Form.Kind, ESearchCase::CaseSensitive))
					{
						return OfFields(Object, Form.Fields, KindField);
					}
				}

				return FCheck{.Value = *Kind, .Path = PathOf(Path, KindField), .Terms = Terms}(Kinds);
			}

			/**
			 * What is written as a command takes it.
			 */
			TOptional<FRefusal> operator()(const FCommandPart& Part) const
			{
				if (TOptional<FRefusal> Refusal = RefusalOfLargeNumbers(Value, Path))
				{
					return Refusal;
				}

				return CommandFields::RefusalOfStruct(*Part.Struct(), Value, Path, Part.Pattern, Terms);
			}

			/**
			 * An entry of heads.
			 */
			TOptional<FRefusal> operator()(const FHeadEntry& Entry) const
			{
				const bool bHasPosition = Value.Type == EJson::Object && Value.AsObject()->HasField(PositionField);

				return RefusalOf(bHasPosition ? Entry.Position : Entry.Command, Value, Path, Terms);
			}
		};
	}

	TOptional<FRefusal> RefusalOf(const FHeld& Shape, const FJsonValue& Value, const FString& Path, const FTerms& Terms)
	{
		return Visit(FCheck{.Value = Value, .Path = Path, .Terms = Terms}, Shape->Held);
	}

	TOptional<FRefusal> RefusalOfFields(const FHeld& Shape, const FJsonObject& Object, const TConstArrayView<const TCHAR*> Names, const FTerms& Terms)
	{
		for (const FField& Field : Shape->Held.Get<FObject>().Fields)
		{
			if (!Names.ContainsByPredicate([&Field](const TCHAR* const Name) {
				return FCString::Strcmp(Name, Field.Name) == 0;
			}))
			{
				continue;
			}

			const TSharedPtr<FJsonValue> Value = Object.TryGetField(Field.Name);

			if (!Value)
			{
				return Refused(Field.Name, TEXT(" is missing."));
			}

			if (TOptional<FRefusal> Refusal = RefusalOf(Field.Shape, *Value, Field.Name, Terms))
			{
				return Refusal;
			}
		}

		return {};
	}
}
