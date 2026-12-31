#include "Documents/KnownClips.h"

#include "Hash/xxhash.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The hash of a text.
		 */
		uint64 HashOf(const TConstArrayView<uint8> Text)
		{
			return FXxHash64::HashBuffer(Text.GetData(), Text.Num()).Hash;
		}

		/**
		 * Whether two texts are the same.
		 */
		bool AreSame(const TConstArrayView<uint8> First, const TConstArrayView<uint8> Second)
		{
			return First.Num() == Second.Num() && FMemory::Memcmp(First.GetData(), Second.GetData(), First.Num()) == 0;
		}
	}

	FKnownClips::FKnownClips(const TConstArrayView<uint8> InText) : Text(InText)
	{
	}

	int32 FKnownClips::EndOf(const TConstArrayView<uint8> Text)
	{
		int32 Open = 0;
		bool bIsInString = false;

		for (int32 At = 0; At < Text.Num(); ++At)
		{
			const uint8 Byte = Text[At];

			if (bIsInString)
			{
				At += Byte == '\\' ? 1 : 0;
				bIsInString = Byte != '"';
				continue;
			}

			bIsInString = Byte == '"';
			Open += Byte == '{' ? 1 : 0;
			Open -= Byte == '}' ? 1 : 0;

			if (Open == 0)
			{
				return At + 1;
			}
		}

		return Text.Num();
	}

	TSharedPtr<FJsonValue> FKnownClips::Find(const TConstArrayView<uint8> Clip) const
	{
		for (auto Known = Clips.CreateConstKeyIterator(HashOf(Clip)); Known; ++Known)
		{
			if (AreSame(TextOf(Known.Value()), Clip))
			{
				return Known.Value().Clip;
			}
		}

		return nullptr;
	}

	void FKnownClips::Add(const int32 Start, const int32 End, const TSharedPtr<FJsonValue>& Clip)
	{
		const FKnown Known{.Start = Start, .End = End, .Clip = Clip};
		Clips.Add(HashOf(TextOf(Known)), Known);
	}

	void FKnownClips::AddField(const FString& Name, const int32 Start, const int32 End)
	{
		Fields.Add(Name, {.Start = Start, .End = End});
	}

	TConstArrayView<uint8> FKnownClips::TextOf(const FString& Name) const
	{
		const FKnown* const Known = Fields.Find(Name);

		return Known ? TextOf(*Known) : TConstArrayView<uint8>();
	}

	TConstArrayView<uint8> FKnownClips::TextOf(const FKnown& Known) const
	{
		return TConstArrayView<uint8>(Text).Slice(Known.Start, Known.End - Known.Start);
	}
}
