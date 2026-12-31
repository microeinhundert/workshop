#pragma once

#include "Containers/Array.h"
#include "Containers/ArrayView.h"
#include "Containers/Map.h"
#include "Dom/JsonValue.h"
#include "Templates/SharedPointer.h"

namespace Perihelion
{
	/**
	 * The text of a Score that was read and what its Clips hold, so that the next Score takes
	 * over those that are written the same, byte for byte, instead of reading them again.
	 * What an object holds never changes once it is read, so two documents may share it.
	 */
	class FKnownClips
	{
	public:
		/**
		 * Nothing yet of a Score with this text.
		 */
		explicit FKnownClips(TConstArrayView<uint8> InText);

		/**
		 * Where the object ends whose bracket is the first byte of a text; the text's length where it does not. It only
		 * counts brackets: whether the text is right is for who reads it to say.
		 */
		static int32 EndOf(TConstArrayView<uint8> Text);

		/**
		 * What a Clip with this text holds; null where the Score had none.
		 */
		TSharedPtr<FJsonValue> Find(TConstArrayView<uint8> Clip) const;

		/**
		 * Keeps what the Clip holds that stands from one byte of the text to another.
		 */
		void Add(int32 Start, int32 End, const TSharedPtr<FJsonValue>& Clip);

		/**
		 * Keeps where the value of a field of the whole Score stands.
		 */
		void AddField(const FString& Name, int32 Start, int32 End);

		/**
		 * The text of the value of a field of the whole Score; empty where it is left out.
		 */
		TConstArrayView<uint8> TextOf(const FString& Name) const;

	private:
		/**
		 * A stretch of the text, and what it holds.
		 */
		struct FKnown
		{
			/**
			 * Its first byte.
			 */
			int32 Start = 0;

			/**
			 * The byte after its last.
			 */
			int32 End = 0;

			/**
			 * What it holds, where it is a Clip.
			 */
			TSharedPtr<FJsonValue> Clip;
		};

		/**
		 * The bytes of a stretch.
		 */
		TConstArrayView<uint8> TextOf(const FKnown& Known) const;

		/**
		 * The text of the Score.
		 */
		TArray<uint8> Text;

		/**
		 * The Clips by the hash of their text.
		 */
		TMultiMap<uint64, FKnown> Clips;

		/**
		 * The fields of the whole, by name.
		 */
		TMap<FString, FKnown> Fields;
	};
}
