#include "Documents/StrictJson.h"

#include "Containers/StringConv.h"
#include "Containers/StringView.h"
#include "Math/UnrealMathUtility.h"
#include "Misc/CString.h"
#include "Misc/StringBuilder.h"

#include "Stage/QuotedText.h"

namespace Perihelion::StrictJson
{
	namespace
	{
		/**
		 * The list whose empty objects say something: a framing blade is known by its place among them.
		 */
		constexpr FStringView Blades = TEXTVIEW("Framing");

		/**
		 * The list of a Lane whose objects are remembered.
		 */
		constexpr FStringView Clips = TEXTVIEW("Clips");

		/**
		 * How many arrays and objects a Clip lies in: `Lanes[0].Clips[0]`.
		 */
		constexpr int32 ClipDepth = 4;

		/**
		 * More characters than the name of any field has. A key is written into the
		 * path of all that lies under it, so a long one would be copied for each value.
		 */
		constexpr int32 LongestKey = 64;

		/**
		 * More fields than any object has. The engine's objects find a field by a hash that a
		 * document can have all its keys share, and then compare each key with every one before it.
		 */
		constexpr int32 MostFields = 256;

		/**
		 * Whether a byte is one of the four that may stand between two tokens.
		 */
		bool IsSpace(const uint8 Byte)
		{
			return Byte == ' ' || Byte == '\t' || Byte == '\n' || Byte == '\r';
		}

		/**
		 * Whether a byte is a digit.
		 */
		bool IsDigit(const uint8 Byte)
		{
			return Byte >= '0' && Byte <= '9';
		}

		/**
		 * The value of a hexadecimal digit; none for any other byte.
		 */
		TOptional<uint32> HexOf(const uint8 Byte)
		{
			if (IsDigit(Byte))
			{
				return Byte - '0';
			}

			const uint8 Small = Byte | 0x20;

			return Small >= 'a' && Small <= 'f' ? TOptional<uint32>(Small - 'a' + 10) : TOptional<uint32>();
		}

		/**
		 * How many bytes a character says it has by its first one: none where no character starts with it.
		 */
		int32 LengthSaidBy(const uint8 First)
		{
			if (First < 0x80)
			{
				return 1;
			}

			// A first byte below this one would only write a character of one byte in two.
			if (First < 0xC2 || First > 0xF4)
			{
				return 0;
			}

			if (First < 0xE0)
			{
				return 2;
			}

			return First < 0xF0 ? 3 : 4;
		}

		/**
		 * How many bytes the character has that starts a text, by RFC 3629: none where the bytes are no UTF-8, as an
		 * overlong form, half of a surrogate pair and a character past the last one are.
		 */
		int32 CharacterLength(const TConstArrayView<uint8> Text)
		{
			const uint8 First = Text[0];
			const int32 Length = LengthSaidBy(First);

			if (Length == 0 || Length > Text.Num())
			{
				return 0;
			}

			for (int32 Index = 1; Index < Length; ++Index)
			{
				if ((Text[Index] & 0xC0) != 0x80)
				{
					return 0;
				}
			}

			const bool bIsOverlong = (First == 0xE0 && Text[1] < 0xA0) || (First == 0xF0 && Text[1] < 0x90);
			const bool bIsPastLast = (First == 0xED && Text[1] > 0x9F) || (First == 0xF4 && Text[1] > 0x8F);

			return bIsOverlong || bIsPastLast ? 0 : Length;
		}

		/**
		 * Reads one text from its start to its end, and stops at the first thing wrong with it.
		 */
		class FReader
		{
		public:
			/**
			 * A reader of a text, with what is known of the one before.
			 */
			FReader(const TConstArrayView<uint8> InText, const FMemory& InMemory) : Text(InText), Memory(InMemory)
			{
			}

			/**
			 * What the text holds, or why it is refused.
			 */
			TValueOrError<TSharedRef<FJsonObject>, FRefusal> Document()
			{
				const TSharedPtr<FJsonValue> Value = ValueFrom();

				if (Value)
				{
					SkipSpace();
				}

				if (Value && At < Text.Num())
				{
					RefuseText(TEXT("has more after its one value"));
				}

				if (Refusal)
				{
					return MakeError(MoveTemp(*Refusal));
				}

				if (Value->Type != EJson::Object)
				{
					return MakeError(Refused(TEXT("The document is no object (strict-json).")));
				}

				return MakeValue(Value->AsObject().ToSharedRef());
			}

		private:
			/**
			 * Refuses the text for something that is no JSON, by the line it stands on.
			 */
			TSharedPtr<FJsonValue> RefuseText(const TCHAR* const Why)
			{
				int32 Line = 1;

				for (int32 Index = 0; Index < FMath::Min(At, Text.Num()); ++Index)
				{
					Line += Text[Index] == '\n' ? 1 : 0;
				}

				Refusal = Refused(FString::Printf(TEXT("Line %d of the document %s (strict-json)."), Line, Why));

				return nullptr;
			}

			/**
			 * Refuses the value the reader is at for a rule, by its path.
			 */
			TSharedPtr<FJsonValue> RefuseValue(const TCHAR* const Why)
			{
				Refusal = Path.Len() == 0 ? Refused(FString(TEXT("The document")) + Why) : Refused(FString(Path.ToView()), Why);

				return nullptr;
			}

			/**
			 * Goes past the space before a token.
			 */
			void SkipSpace()
			{
				while (At < Text.Num() && IsSpace(Text[At]))
				{
					++At;
				}
			}

			/**
			 * Goes past a byte, and the space before it, where it comes next: whether it did.
			 */
			bool Takes(const uint8 Byte)
			{
				SkipSpace();

				if (At >= Text.Num() || Text[At] != Byte)
				{
					return false;
				}

				++At;

				return true;
			}

			/**
			 * Goes past a word where it comes next: whether it did.
			 */
			bool TakesWord(const FAnsiStringView Word)
			{
				if (Text.Num() - At < Word.Len() || ::FMemory::Memcmp(&Text[At], Word.GetData(), Word.Len()) != 0)
				{
					return false;
				}

				At += Word.Len();

				return true;
			}

			/**
			 * The value that comes next; null where the text is refused in it.
			 */
			TSharedPtr<FJsonValue> ValueFrom()
			{
				SkipSpace();

				if (At >= Text.Num())
				{
					return RefuseText(TEXT("ends before a value"));
				}

				switch (Text[At])
				{
					case '{':
						return Memory.This && Depth == ClipDepth && IsAtElementOf(Clips) ? ClipFrom() : Nested(&FReader::ObjectFrom);
					case '[':
						return Nested(&FReader::ArrayFrom);
					case '"':
					{
						TOptional<FString> String = StringFrom();

						return String ? MakeShared<FJsonValueString>(MoveTemp(*String)) : TSharedPtr<FJsonValue>();
					}
					case 't':
						return TakesWord("true") ? MakeShared<FJsonValueBoolean>(true) : RefuseText(TEXT("has a word that is no JSON"));
					case 'f':
						return TakesWord("false") ? MakeShared<FJsonValueBoolean>(false) : RefuseText(TEXT("has a word that is no JSON"));
					case 'n':
						return TakesWord("null") ? RefuseValue(TEXT(" is null: leave the field out (strict-json).")) : RefuseText(TEXT("has a word that is no JSON"));
					default:
						return NumberFrom();
				}
			}

			/**
			 * The Clip that comes next: that of the Score before where it is written the same.
			 */
			TSharedPtr<FJsonValue> ClipFrom()
			{
				const int32 Start = At;
				TSharedPtr<FJsonValue> Clip;

				if (Memory.Last)
				{
					const int32 Length = FKnownClips::EndOf(Text.RightChop(Start));
					Clip = Memory.Last->Find(Text.Slice(Start, Length));
					At += Clip ? Length : 0;
				}

				Clip = Clip ? Clip : Nested(&FReader::ObjectFrom);

				if (Clip)
				{
					Memory.This->Add(Start, At, Clip);
				}

				return Clip;
			}

			/**
			 * The array or the object that comes next, one deeper than the reader was.
			 */
			TSharedPtr<FJsonValue> Nested(TSharedPtr<FJsonValue> (FReader::* const Inner)())
			{
				if (Depth == Deepest)
				{
					Refusal = Refused(FString::Printf(TEXT("The document is nested deeper than %d arrays and objects (nesting)."), Deepest));

					return nullptr;
				}

				++At;
				++Depth;
				const TSharedPtr<FJsonValue> Value = (this->*Inner)();
				--Depth;

				return Value;
			}

			/**
			 * The rest of an array whose bracket was read.
			 */
			TSharedPtr<FJsonValue> ArrayFrom()
			{
				TArray<TSharedPtr<FJsonValue>> Elements;

				if (Takes(']'))
				{
					return MakeShared<FJsonValueArray>(MoveTemp(Elements));
				}

				do
				{
					const int32 Outer = Path.Len();
					Path.Appendf(TEXT("[%d]"), Elements.Num());
					const TSharedPtr<FJsonValue> Element = ValueFrom();

					if (!Element)
					{
						return nullptr;
					}

					Path.RemoveSuffix(Path.Len() - Outer);
					Elements.Add(Element);
				} while (Takes(','));

				return Takes(']') ? MakeShared<FJsonValueArray>(MoveTemp(Elements)) : RefuseText(TEXT("has an array with no comma or bracket after an element"));
			}

			/**
			 * Whether the reader is at an element of a list of this name.
			 */
			bool IsAtElementOf(const FStringView List) const
			{
				int32 Bracket = INDEX_NONE;
				const FStringView Here = Path.ToView();

				return Here.EndsWith(TEXT(']')) && Here.FindLastChar(TEXT('['), Bracket) && Here.Left(Bracket).EndsWith(List, ESearchCase::CaseSensitive) && (Bracket == List.Len() || Here[Bracket - List.Len() - 1] == TEXT('.'));
			}

			/**
			 * Why an object takes no field of this key beside those it has; null where it takes one.
			 */
			static const TCHAR* WhyNoField(const FJsonObject& Object, const FString& Key)
			{
				if (Key.Len() > LongestKey || Object.Values.Num() == MostFields)
				{
					return TEXT(" is no field here (known-fields).");
				}

				// The engine's object would let the later of the two
				// take the place of the first, in other capitals too.
				return Object.HasField(Key) ? TEXT(" is there twice, capitals aside (one-key-once).") : nullptr;
			}

			/**
			 * The rest of an object whose bracket was read.
			 */
			TSharedPtr<FJsonValue> ObjectFrom()
			{
				const TSharedRef<FJsonObject> Object = MakeShared<FJsonObject>();

				if (Takes('}'))
				{
					return IsAtElementOf(Blades) ? MakeShared<FJsonValueObject>(Object) : RefuseValue(TEXT(" is an empty object, which says nothing: leave the field out (no-empty-object)."));
				}

				do
				{
					SkipSpace();
					const TOptional<FString> Key = At < Text.Num() && Text[At] == '"' ? StringFrom() : TOptional<FString>();

					if (!Key)
					{
						return Refusal ? nullptr : RefuseText(TEXT("has an object with no key where one is due"));
					}

					const int32 Outer = Path.Len();
					Path << (Outer == 0 ? TEXT("") : TEXT(".")) << QuotedOf(*Key);

					if (const TCHAR* const Why = WhyNoField(*Object, *Key))
					{
						return RefuseValue(Why);
					}

					if (!Takes(':'))
					{
						return RefuseText(TEXT("has a key with no colon after it"));
					}

					SkipSpace();
					const int32 Start = At;
					const TSharedPtr<FJsonValue> Value = ValueFrom();

					if (!Value)
					{
						return nullptr;
					}

					if (Memory.This && Depth == 1)
					{
						Memory.This->AddField(*Key, Start, At);
					}

					Path.RemoveSuffix(Path.Len() - Outer);
					Object->SetField(*Key, Value);
				} while (Takes(','));

				return Takes('}') ? MakeShared<FJsonValueObject>(Object) : RefuseText(TEXT("has an object with no comma or bracket after a field"));
			}

			/**
			 * Goes past the digits that come next: whether there was one.
			 */
			bool TakesDigits()
			{
				const int32 First = At;

				while (At < Text.Num() && IsDigit(Text[At]))
				{
					++At;
				}

				return At > First;
			}

			/**
			 * Goes past a number where one of the form of RFC 8259 comes next: whether one did.
			 */
			bool TakesNumber()
			{
				At += At < Text.Num() && Text[At] == '-' ? 1 : 0;
				const bool bStartsWithZero = At < Text.Num() && Text[At] == '0';
				const int32 First = At;

				if (!TakesDigits() || (bStartsWithZero && At > First + 1))
				{
					return false;
				}

				if (At < Text.Num() && Text[At] == '.')
				{
					++At;

					if (!TakesDigits())
					{
						return false;
					}
				}

				if (At >= Text.Num() || (Text[At] | 0x20) != 'e')
				{
					return true;
				}

				++At;
				At += At < Text.Num() && (Text[At] == '+' || Text[At] == '-') ? 1 : 0;

				return TakesDigits();
			}

			/**
			 * The number that comes next.
			 */
			TSharedPtr<FJsonValue> NumberFrom()
			{
				const int32 First = At;

				if (!TakesNumber())
				{
					return RefuseText(TEXT("has a value that is no JSON"));
				}

				// The text goes on after the number, and has no end that the engine's reader of a number looks for.
				TAnsiStringBuilder<64> Written;
				Written.Append(reinterpret_cast<const ANSICHAR*>(&Text[First]), At - First);
				const double Number = FCStringAnsi::Atod(*Written);

				return FMath::IsFinite(Number) ? MakeShared<FJsonValueNumber>(Number) : RefuseValue(TEXT(" is a number that is not finite (strict-json)."));
			}

			/**
			 * The four digits of an escaped character that come next; none where they are not there.
			 */
			TOptional<uint32> EscapedFrom()
			{
				uint32 Code = 0;

				for (int32 Digit = 0; Digit < 4; ++Digit)
				{
					const TOptional<uint32> Hex = At < Text.Num() ? HexOf(Text[At]) : TOptional<uint32>();

					if (!Hex)
					{
						return {};
					}

					Code = Code * 16 + *Hex;
					++At;
				}

				return Code;
			}

			/**
			 * Writes the character an escape stands for, whose backslash was read: whether it stands for one.
			 */
			bool Unescape(FString& String)
			{
				if (At >= Text.Num())
				{
					return false;
				}

				switch (Text[At++])
				{
					case '"':
						String.AppendChar(TEXT('"'));
						return true;
					case '\\':
						String.AppendChar(TEXT('\\'));
						return true;
					case '/':
						String.AppendChar(TEXT('/'));
						return true;
					case 'b':
						String.AppendChar(TEXT('\b'));
						return true;
					case 'f':
						String.AppendChar(TEXT('\f'));
						return true;
					case 'n':
						String.AppendChar(TEXT('\n'));
						return true;
					case 'r':
						String.AppendChar(TEXT('\r'));
						return true;
					case 't':
						String.AppendChar(TEXT('\t'));
						return true;
					case 'u':
					{
						const TOptional<uint32> Code = EscapedFrom();

						// The engine's strings end at the character 0, so one within a text would hide what follows it.
						if (!Code || *Code == 0)
						{
							return false;
						}

						String.AppendChar(static_cast<TCHAR>(*Code));

						return true;
					}
					default:
						return false;
				}
			}

			/**
			 * The string whose quotation mark comes next; none where the text is refused in it.
			 */
			TOptional<FString> StringFrom()
			{
				++At;
				FString String;
				int32 Plain = At;

				/**
				 * Writes the characters since the last escape as they are.
				 */
				const auto Keep = [&]() {
					if (At > Plain)
					{
						const auto Read = StringCast<TCHAR>(reinterpret_cast<const UTF8CHAR*>(&Text[Plain]), At - Plain);
						String.AppendChars(Read.Get(), Read.Length());
					}
				};

				while (At < Text.Num() && Text[At] != '"')
				{
					if (Text[At] == '\\')
					{
						Keep();
						++At;

						if (!Unescape(String))
						{
							RefuseText(TEXT("has a string with an escape that is none"));

							return {};
						}

						Plain = At;
						continue;
					}

					const int32 Length = Text[At] < 0x20 ? 0 : CharacterLength(Text.RightChop(At));

					if (Length == 0)
					{
						RefuseText(TEXT("has a string with a byte that is no character of UTF-8, or one that has to be escaped"));

						return {};
					}

					At += Length;
				}

				if (At >= Text.Num())
				{
					RefuseText(TEXT("ends within a string"));

					return {};
				}

				Keep();
				++At;

				return String;
			}

			/**
			 * The text.
			 */
			TConstArrayView<uint8> Text;

			/**
			 * What is known already, and what is to be.
			 */
			FMemory Memory;

			/**
			 * The byte the reader is at.
			 */
			int32 At = 0;

			/**
			 * How many arrays and objects it is in.
			 */
			int32 Depth = 0;

			/**
			 * The path of the value it is at.
			 */
			TStringBuilder<256> Path;

			/**
			 * Why the text is refused, once it is.
			 */
			TOptional<FRefusal> Refusal;
		};
	}

	TValueOrError<TSharedRef<FJsonObject>, FRefusal> Read(const TConstArrayView<uint8> Bytes, const int32 MostBytes, const FMemory& Memory)
	{
		if (Bytes.Num() > MostBytes)
		{
			return MakeError(Refused(FString::Printf(TEXT("The document has %d bytes, and may have %d (file-size)."), Bytes.Num(), MostBytes)));
		}

		return FReader(Bytes, Memory).Document();
	}
}
