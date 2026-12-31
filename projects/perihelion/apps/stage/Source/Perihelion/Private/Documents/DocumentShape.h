#pragma once

#include "Containers/Array.h"
#include "Containers/UnrealString.h"
#include "Dom/JsonObject.h"
#include "Misc/Optional.h"
#include "Misc/TVariant.h"
#include "Templates/SharedPointer.h"

#include "Stage/Refusal.h"

class UScriptStruct;

namespace Perihelion::CommandFields
{
	struct FTerms;
}

/**
 * What a value of the two documents of a Track may be, each by itself: its type, its range, the fields of an object and
 * which of them may be left out. `DocumentShapes.cpp` says it for the whole format in one table, which a test of
 * `projects/perihelion/packages/score` holds to the Schemas, so a field that one of the two has alone is found without
 * the engine. How the fields of a document fit together is `ScoreReader`'s and `MusicReader`'s to check.
 */
namespace Perihelion::DocumentShape
{
	struct FShape;

	/**
	 * A shape, which nothing changes and several fields share.
	 */
	using FHeld = TSharedRef<const FShape>;

	/**
	 * A number in a range, both ends included.
	 */
	struct FNumber
	{
		/**
		 * The lowest it may be.
		 */
		double Lowest = 0.0;

		/**
		 * The highest it may be.
		 */
		double Highest = 0.0;

		/**
		 * Whether it has no fraction.
		 */
		bool bIsWhole = false;
	};

	/**
	 * `true` or `false`.
	 */
	struct FSwitch
	{
	};

	/**
	 * One of a few words, in the capitals they are given in.
	 */
	struct FWords
	{
		/**
		 * The words.
		 */
		TArray<const TCHAR*> Taken;
	};

	/**
	 * What the text of a field is.
	 */
	enum class ETextForm : uint8
	{
		/**
		 * What an Act, a Lane or a Clip is known by: 1 to 64 small letters, digits and `-`.
		 */
		Id,

		/**
		 * The ID of a file: 64 small hexadecimal digits.
		 */
		Digest,

		/**
		 * A name as the desk's presets have one (`Names::IsWellFormed`).
		 */
		Name,

		/**
		 * Words for people: 255 characters at most, once their accents are composed.
		 */
		Words,
	};

	/**
	 * A text.
	 */
	struct FWriting
	{
		/**
		 * What it is.
		 */
		ETextForm Form = ETextForm::Id;
	};

	/**
	 * A list of values of one shape.
	 */
	struct FList
	{
		/**
		 * What each of them is.
		 */
		FHeld Element;

		/**
		 * How many it has at least.
		 */
		int32 Least = 0;

		/**
		 * How many it has at most.
		 */
		int32 Most = 0;
	};

	/**
	 * Whether a field may be left out.
	 */
	enum class EPresence : uint8
	{
		/**
		 * It has to be there.
		 */
		Required,

		/**
		 * It may be left out.
		 */
		Optional,
	};

	/**
	 * A field of an object.
	 */
	struct FField
	{
		/**
		 * Its name, in its capitals.
		 */
		const TCHAR* Name = nullptr;

		/**
		 * What it holds.
		 */
		FHeld Shape;

		/**
		 * Whether it may be left out.
		 */
		EPresence Presence = EPresence::Required;
	};

	/**
	 * An object with these fields and no others.
	 */
	struct FObject
	{
		/**
		 * The fields.
		 */
		TArray<FField> Fields;
	};

	/**
	 * One of the forms of an object that says itself which one it is.
	 */
	struct FForm
	{
		/**
		 * The word its `Kind` has.
		 */
		const TCHAR* Kind = nullptr;

		/**
		 * Its other fields.
		 */
		TArray<FField> Fields;
	};

	/**
	 * An object in one of several forms.
	 */
	struct FForms
	{
		/**
		 * The forms.
		 */
		TArray<FForm> Taken;
	};

	/**
	 * What an entry, a preset or a drawing is that is written as the stage's commands take it.
	 */
	struct FCommandPart
	{
		/**
		 * The pattern of its path, by which `CommandRanges` declares its fields: `SetFixtures.Command.Fixtures[]`.
		 */
		const TCHAR* Pattern = nullptr;

		/**
		 * The struct it stands for.
		 */
		UScriptStruct* (*Struct)() = nullptr;
	};

	/**
	 * An entry of heads, which either sends them to a stored position or says what they do as a command does.
	 */
	struct FHeadEntry
	{
		/**
		 * An object with these fields, where it has one of this name.
		 */
		FHeld Position;

		/**
		 * A part of a command, where it has none.
		 */
		FHeld Command;
	};

	/**
	 * What a value of a document may be.
	 */
	struct FShape
	{
		/**
		 * One of the kinds of values there are.
		 */
		TVariant<FNumber, FSwitch, FWords, FWriting, FList, FObject, FForms, FCommandPart, FHeadEntry> Held;
	};

	/**
	 * Why a value of a document is not of a shape, by the path of the field that is wrong; none
	 * where it is. What a part of a command names is looked up among the presets of the terms.
	 */
	TOptional<FRefusal> RefusalOf(const FHeld& Shape, const FJsonValue& Value, const FString& Path, const CommandFields::FTerms& Terms);

	/**
	 * Why a few of the fields of a document are not of its shape, in the order the
	 * shape has them: one is missing or not of its own. This way the presets are
	 * read before what names them. The whole is `RefusalOf`'s to check all the same.
	 */
	TOptional<FRefusal> RefusalOfFields(const FHeld& Shape, const FJsonObject& Object, TConstArrayView<const TCHAR*> Names, const CommandFields::FTerms& Terms);
}
