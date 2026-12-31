#pragma once

#include "Containers/ArrayView.h"
#include "Dom/JsonObject.h"
#include "Templates/SharedPointer.h"
#include "Templates/ValueOrError.h"

#include "Documents/KnownClips.h"
#include "Stage/Refusal.h"

/**
 * The text of the two documents of a Track, held to the rules of
 * `projects/perihelion/packages/score/READING.md#the-text-of-a-file`. The engine's own reader
 * of JSON is laxer: it takes the later of two values under one key without a word, goes as
 * deep as a text is nested, and reads what is no JSON. A document comes from outside, so it
 * has a reader that takes a text whole or says what is wrong with it, whatever the text is.
 */
namespace Perihelion::StrictJson
{
	/**
	 * How deep arrays and objects may be nested.
	 */
	inline constexpr int32 Deepest = 32;

	/**
	 * What of a Score is known already, and what the next one is to know of it.
	 */
	struct FMemory
	{
		/**
		 * The Score that was read before; null where none was.
		 */
		const FKnownClips* Last = nullptr;

		/**
		 * The one that is read, to which its Clips are added; null for a document nobody asks for again.
		 */
		FKnownClips* This = nullptr;
	};

	/**
	 * What a document holds, or why it is refused: it has more bytes than it may, or its text breaks a
	 * rule. The keys keep their capitals, though the engine's objects compare them without regard to those.
	 * A Clip that is written as in the Score before is the very object that was read then.
	 */
	TValueOrError<TSharedRef<FJsonObject>, FRefusal> Read(TConstArrayView<uint8> Bytes, int32 MostBytes, const FMemory& Memory = {});
}
