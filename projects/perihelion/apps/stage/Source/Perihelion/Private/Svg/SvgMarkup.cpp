#include "Svg/SvgMarkup.h"

#include "Svg/SvgLimits.h"
#include "Svg/SvgScanner.h"

namespace Perihelion
{
	const FString* FSvgNode::Find(const TCHAR* const Attribute) const
	{
		for (const FSvgAttribute& Own : Attributes)
		{
			if (Own.Name.Equals(Attribute))
			{
				return &Own.Value;
			}
		}

		return nullptr;
	}

	const FString* FSvgNode::Id() const
	{
		const FString* const Given = Find(TEXT("id"));

		return Given && !Given->IsEmpty() ? Given : nullptr;
	}

	FSvgRefusal FSvgNode::Refused(FSvgReason Reason) const
	{
		const FString* const Own = Id();

		return {.Element = Name, .Id = Own ? *Own : FString(), .Line = Line, .Reason = MoveTemp(Reason)};
	}
}

namespace Perihelion::SvgMarkup
{
	namespace
	{
		/**
		 * Whether a name may begin with a character.
		 */
		bool IsNameStart(const TCHAR Character)
		{
			return (Character >= TEXT('a') && Character <= TEXT('z')) || (Character >= TEXT('A') && Character <= TEXT('Z')) || Character == TEXT('_') || Character == TEXT(':') || Character >= 0xC0;
		}

		/**
		 * Whether a name may hold a character.
		 */
		bool IsName(const TCHAR Character)
		{
			return IsNameStart(Character) || (Character >= TEXT('0') && Character <= TEXT('9')) || Character == TEXT('-') || Character == TEXT('.') || Character == 0xB7;
		}

		/**
		 * Whether XML lets a character stand in a text at all.
		 */
		bool IsAllowed(const TCHAR Character)
		{
			return Character >= 0x20 ? Character < 0xFFFE : IsSpace(Character);
		}

		/**
		 * The highest number of a character.
		 */
		constexpr uint32 MostCode = 0x10FFFF;

		/**
		 * Reads a text from its start to its end.
		 */
		class FReader
		{
		public:
			/**
			 * A reader at the start of a text.
			 */
			explicit FReader(const FStringView ItsText) : Text(ItsText)
			{
			}

			/**
			 * Reads all of it.
			 */
			TValueOrError<TArray<FSvgNode>, FSvgRefusal> Read()
			{
				if (Text.Len() > SvgLimits::Characters)
				{
					return MakeError(At(TEXT("the text is longer than 256 KB; simplify the drawing's paths.")));
				}

				for (const TCHAR Character : Text)
				{
					if (!IsAllowed(Character))
					{
						return MakeError(At(TEXT("the text holds a character that no XML may hold; save the drawing as UTF-8 text.")));
					}

					Line += Character == TEXT('\n') ? 1 : 0;
				}

				Line = 1;

				// A byte order mark says nothing here.
				if (!Text.IsEmpty() && Text[0] == 0xFEFF)
				{
					Next = 1;
				}

				if (StartsWith(TEXT("<?xml ")) && !SkipPast(TEXT("?>")))
				{
					return MakeError(At(TEXT("the XML declaration has no end; the text is cut off.")));
				}

				while (Next < Text.Len())
				{
					if (!ReadPiece())
					{
						return MakeError(MoveTemp(Refusal));
					}
				}

				if (!Open.IsEmpty())
				{
					return MakeError(Nodes[Open.Last()].Refused(TEXT("it has no end; the text is cut off.")));
				}

				if (Nodes.IsEmpty())
				{
					return MakeError(At(TEXT("there is no element; send the text of an SVG.")));
				}

				return MakeValue(MoveTemp(Nodes));
			}

		private:
			/**
			 * Whether the text goes on with some characters.
			 */
			bool StartsWith(const FStringView Characters) const
			{
				return Text.Mid(Next, Characters.Len()).Equals(Characters);
			}

			/**
			 * Goes on by a number of characters, which are there.
			 */
			void Skip(const int32 Count)
			{
				for (int32 Index = 0; Index < Count; ++Index)
				{
					Line += Text[Next] == TEXT('\n') ? 1 : 0;
					++Next;
				}
			}

			/**
			 * Goes on past white space.
			 */
			void SkipSpace()
			{
				while (Next < Text.Len() && IsSpace(Text[Next]))
				{
					Skip(1);
				}
			}

			/**
			 * Goes on past the next place some characters stand at. False where they do not come.
			 */
			bool SkipPast(const FStringView Characters)
			{
				while (Next < Text.Len())
				{
					if (StartsWith(Characters))
					{
						Skip(Characters.Len());

						return true;
					}

					Skip(1);
				}

				return false;
			}

			/**
			 * A refusal of the place the reader stands at, which names the element round it.
			 */
			FSvgRefusal At(FSvgReason Reason) const
			{
				FSvgRefusal Refused{.Line = Line, .Reason = MoveTemp(Reason)};

				if (!Open.IsEmpty())
				{
					const FSvgRefusal Named = Nodes[Open.Last()].Refused({});
					Refused.Element = Named.Element;
					Refused.Id = Named.Id;
				}

				return Refused;
			}

			/**
			 * Refuses the text at the place the reader stands at.
			 */
			bool Refuse(FSvgReason Reason)
			{
				Refusal = At(MoveTemp(Reason));

				return false;
			}

			/**
			 * Refuses the text at an element.
			 */
			bool Refuse(const FSvgNode& Node, FSvgReason Reason)
			{
				Refusal = Node.Refused(MoveTemp(Reason));

				return false;
			}

			/**
			 * Reads what comes next: a tag, a comment or text.
			 */
			bool ReadPiece()
			{
				if (Text[Next] != TEXT('<'))
				{
					return ReadText();
				}

				if (StartsWith(TEXT("<!--")))
				{
					Skip(4);

					return SkipPast(TEXT("-->")) || Refuse(TEXT("a comment has no end; the text is cut off."));
				}

				if (StartsWith(TEXT("<![CDATA[")))
				{
					return ReadPlain();
				}

				if (StartsWith(TEXT("<!")))
				{
					return Refuse(TEXT("a DOCTYPE and its entities are not taken; remove everything before <svg>."));
				}

				if (StartsWith(TEXT("<?")))
				{
					return Refuse(TEXT("an instruction such as a style sheet of its own is not taken; put the colours into the shapes."));
				}

				return StartsWith(TEXT("</")) ? ReadEnd() : ReadElement();
			}

			/**
			 * Reads text up to the next tag.
			 */
			bool ReadText()
			{
				FString Read;

				while (Next < Text.Len() && Text[Next] != TEXT('<'))
				{
					if (!ReadCharacter(Read))
					{
						return false;
					}
				}

				return Take(Read);
			}

			/**
			 * Reads text that stands for itself.
			 */
			bool ReadPlain()
			{
				Skip(9);
				const int32 First = Next;

				if (!SkipPast(TEXT("]]>")))
				{
					return Refuse(TEXT("a CDATA section has no end; the text is cut off."));
				}

				return Take(FString(Text.Mid(First, Next - 3 - First)));
			}

			/**
			 * Keeps text where it says something.
			 */
			bool Take(const FString& Read)
			{
				if (!Open.IsEmpty())
				{
					FSvgNode& Node = Nodes[Open.Last()];

					if (Node.Name.Equals(TEXT("style")))
					{
						Node.Text += Read;
					}

					return true;
				}

				for (int32 Index = 0; Index < Read.Len(); ++Index)
				{
					if (!IsSpace(Read[Index]))
					{
						return Refuse(TEXT("there is text outside <svg>; send the text of an SVG alone."));
					}
				}

				return true;
			}

			/**
			 * Reads a character or the reference that stands for one.
			 */
			bool ReadCharacter(FString& Into)
			{
				if (Text[Next] != TEXT('&'))
				{
					Into.AppendChar(Text[Next]);
					Skip(1);

					return true;
				}

				// No reference that is taken is longer.
				const FStringView Ahead = Text.Mid(Next, 12);
				int32 End = 0;

				while (End < Ahead.Len() && Ahead[End] != TEXT(';'))
				{
					++End;
				}

				if (End == Ahead.Len())
				{
					return Refuse(TEXT("an & begins no reference; write it as &amp;."));
				}

				const FStringView Name = Ahead.Mid(1, End - 1);

				if (Name.Equals(TEXT("lt")))
				{
					Into.AppendChar(TEXT('<'));
				}
				else if (Name.Equals(TEXT("gt")))
				{
					Into.AppendChar(TEXT('>'));
				}
				else if (Name.Equals(TEXT("amp")))
				{
					Into.AppendChar(TEXT('&'));
				}
				else if (Name.Equals(TEXT("quot")))
				{
					Into.AppendChar(TEXT('"'));
				}
				else if (Name.Equals(TEXT("apos")))
				{
					Into.AppendChar(TEXT('\''));
				}
				else if (!Name.StartsWith(TEXT('#')))
				{
					return Refuse(TEXT("an entity of the text's own is not taken; write the characters it stands for."));
				}
				else if (!ReadNumbered(Name, Into))
				{
					return Refuse(TEXT("the number of a reference stands for no character; write the character itself."));
				}

				Skip(End + 1);

				return true;
			}

			/**
			 * Adds the character that a reference by number stands for, given from its `#` on. False for a number that
			 * is none, and for one that stands for nothing XML may hold.
			 */
			static bool ReadNumbered(const FStringView Name, FString& Into)
			{
				const bool bIsHex = Name.Len() > 1 && Name[1] == TEXT('x');
				const int32 First = bIsHex ? 2 : 1;
				uint32 Code = 0;

				for (int32 Index = First; Index < Name.Len(); ++Index)
				{
					const TCHAR Digit = Name[Index];
					uint32 Value = 16;

					if (Digit >= TEXT('0') && Digit <= TEXT('9'))
					{
						Value = Digit - TEXT('0');
					}
					else if (bIsHex && Digit >= TEXT('a') && Digit <= TEXT('f'))
					{
						Value = Digit - TEXT('a') + 10;
					}
					else if (bIsHex && Digit >= TEXT('A') && Digit <= TEXT('F'))
					{
						Value = Digit - TEXT('A') + 10;
					}

					if (Value > 15)
					{
						return false;
					}

					Code = FMath::Min(Code * (bIsHex ? 16U : 10U) + Value, MostCode + 1);
				}

				if (First == Name.Len() || Code > MostCode)
				{
					return false;
				}

				if (Code > 0xFFFF)
				{
					// Two halves stand for one that is too large for the text's characters.
					Into.AppendChar(static_cast<TCHAR>(0xD800 + ((Code - 0x10000) >> 10)));
					Into.AppendChar(static_cast<TCHAR>(0xDC00 + ((Code - 0x10000) & 0x3FF)));

					return true;
				}

				const bool bIsHalf = Code >= 0xD800 && Code < 0xE000;

				if (bIsHalf || !IsAllowed(static_cast<TCHAR>(Code)))
				{
					return false;
				}

				Into.AppendChar(static_cast<TCHAR>(Code));

				return true;
			}

			/**
			 * Reads a name, empty where none stands here.
			 */
			FString ReadName()
			{
				const int32 First = Next;

				if (Next < Text.Len() && IsNameStart(Text[Next]))
				{
					while (Next < Text.Len() && IsName(Text[Next]))
					{
						++Next;
					}
				}

				return FString(Text.Mid(First, Next - First));
			}

			/**
			 * Reads the tag an element ends with.
			 */
			bool ReadEnd()
			{
				Skip(2);
				const FString Name = ReadName();
				SkipSpace();

				if (Next >= Text.Len() || Text[Next] != TEXT('>'))
				{
					return Refuse(TEXT("the tag that ends an element is cut off."));
				}

				if (Open.IsEmpty() || !Nodes[Open.Last()].Name.Equals(Name))
				{
					return Refuse(FSvgReason(TEXT("</")) + Name + TEXT("> ends another element than the one that is open."));
				}

				Skip(1);
				Open.Pop();

				return true;
			}

			/**
			 * Reads the tag an element begins with.
			 */
			bool ReadElement()
			{
				FSvgNode Node{.Parent = Open.IsEmpty() ? -1 : Open.Last(), .Line = Line};
				Skip(1);
				Node.Name = ReadName();

				if (Node.Name.IsEmpty())
				{
					return Refuse(TEXT("a < begins no element; write it as &lt;."));
				}

				if (Nodes.Num() >= SvgLimits::Elements)
				{
					return Refuse(Node, TEXT("the drawing has more than 512 elements; merge its paths."));
				}

				if (Open.Num() >= SvgLimits::Depth)
				{
					return Refuse(Node, TEXT("elements stand in each other more than 32 deep; ungroup the drawing."));
				}

				if (Node.Parent < 0 && !Nodes.IsEmpty())
				{
					return Refuse(Node, TEXT("a second drawing follows the first; send one."));
				}

				if (!ReadAttributes(Node))
				{
					return false;
				}

				const bool bIsWhole = Text[Next] == TEXT('/');
				Skip(bIsWhole ? 2 : 1);
				Nodes.Add(MoveTemp(Node));

				if (!bIsWhole)
				{
					Open.Add(Nodes.Num() - 1);
				}

				return true;
			}

			/**
			 * Reads an element's attributes up to the end of its tag.
			 */
			bool ReadAttributes(FSvgNode& Node)
			{
				while (true)
				{
					const int32 First = Next;
					SkipSpace();

					if (Next >= Text.Len())
					{
						return Refuse(Node, TEXT("its tag is cut off."));
					}

					if (Text[Next] == TEXT('>') || StartsWith(TEXT("/>")))
					{
						return true;
					}

					const bool bIsApart = Next > First;
					FSvgAttribute Attribute{.Name = ReadName()};

					if (Attribute.Name.IsEmpty() || !bIsApart)
					{
						return Refuse(Node, TEXT("its tag holds something that is no attribute."));
					}

					if (Node.Find(*Attribute.Name))
					{
						return Refuse(Node, FSvgReason(TEXT("it has two attributes named ")) + Attribute.Name + TEXT("."));
					}

					if (Node.Attributes.Num() >= SvgLimits::Attributes)
					{
						return Refuse(Node, TEXT("it has more than 64 attributes."));
					}

					if (!ReadValue(Node, Attribute))
					{
						return false;
					}

					Node.Attributes.Add(MoveTemp(Attribute));
				}
			}

			/**
			 * Reads the value of an attribute whose name has been read.
			 */
			bool ReadValue(const FSvgNode& Node, FSvgAttribute& Attribute)
			{
				SkipSpace();
				const bool bIsGiven = Next < Text.Len() && Text[Next] == TEXT('=');

				if (bIsGiven)
				{
					Skip(1);
					SkipSpace();
				}

				if (!bIsGiven || Next >= Text.Len() || (Text[Next] != TEXT('"') && Text[Next] != TEXT('\'')))
				{
					return Refuse(Node, FSvgReason(TEXT("its attribute ")) + Attribute.Name + TEXT(" has no value in quotes."));
				}

				const TCHAR Quote = Text[Next];
				Skip(1);

				while (Next < Text.Len() && Text[Next] != Quote)
				{
					if (Text[Next] == TEXT('<'))
					{
						return Refuse(Node, FSvgReason(TEXT("its attribute ")) + Attribute.Name + TEXT(" holds a <; a quote is missing before it, or it is written as &lt;."));
					}

					if (!ReadCharacter(Attribute.Value))
					{
						Refusal = Node.Refused(MoveTemp(Refusal.Reason));

						return false;
					}
				}

				if (Next >= Text.Len())
				{
					return Refuse(Node, FSvgReason(TEXT("its attribute ")) + Attribute.Name + TEXT(" has no closing quote; the text is cut off."));
				}

				Skip(1);

				return true;
			}

			/**
			 * The text.
			 */
			FStringView Text;

			/**
			 * The character that is read next.
			 */
			int32 Next = 0;

			/**
			 * Its line, counted from 1.
			 */
			int32 Line = 1;

			/**
			 * The elements so far.
			 */
			TArray<FSvgNode> Nodes;

			/**
			 * Those that have not ended, by their places, the outermost first.
			 */
			TArray<int32> Open;

			/**
			 * Why the text is refused, once it is.
			 */
			FSvgRefusal Refusal;
		};
	}

	TValueOrError<TArray<FSvgNode>, FSvgRefusal> NodesOf(const FStringView Text)
	{
		return FReader(Text).Read();
	}
}
