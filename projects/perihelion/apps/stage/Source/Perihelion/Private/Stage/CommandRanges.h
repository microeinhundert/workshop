#pragma once

#include "Containers/Array.h"
#include "Containers/StringView.h"
#include "Containers/UnrealString.h"
#include "Misc/TVariant.h"

/**
 * The bounds of every number and name the stage's functions take, in one table: `CommandRules` refuses
 * a command with a value outside its field's bounds, and the desk takes what the rules let through
 * as it is. A field is named by the pattern of its path, the function, its parameter
 * and the fields down to it, an array's entries as `[]`: `SetFixtures.Command.Fixtures[].Parameters.Pan`.
 *
 * The patterns are strings, not metadata on the structs' properties, by decision (#2403): a bound is computed
 * from the stage's own numbers (a head's personality, the Score's counts), which a property's
 * `ClampMin`/`ClampMax` metadata, a literal of the header, cannot name, so metadata would copy each number a
 * second time where nothing checks it. What a string costs, a field renamed under it, the guard's spec catches
 * both ways: every number the functions take, found through reflection, has a pattern here, and every pattern
 * names a field ("declare every number the stage's functions take, and nothing else", `RemoteControlGuardSpec`).
 */
namespace Perihelion::CommandRanges
{
	/**
	 * The lowest and highest value a number may take, both included.
	 */
	struct FRange
	{
		/**
		 * The lowest value.
		 */
		double Lowest = 0.0;

		/**
		 * The highest value.
		 */
		double Highest = 0.0;
	};

	/**
	 * The bound of a field that takes a number in a range, or 0, which turns off what it sets.
	 */
	struct FRangeOrOff
	{
		/**
		 * The range, which leaves 0 out.
		 */
		FRange Range;
	};

	/**
	 * The bound of a field any finite number suits, which the
	 * desk wraps (a moment into the loop, a turn into a circle).
	 */
	struct FWrapped
	{
	};

	/**
	 * The bound of a head's index within the group its entry names: 0 to the group's size less one, which
	 * `CommandRules::RefusalOfPlace` checks beside the entry's group, the one place that knows it.
	 */
	struct FGroupIndex
	{
	};

	/**
	 * The bound of a field a command carries that the stage takes no number for, with the reason a refusal gives.
	 */
	struct FRefused
	{
		/**
		 * Why the field takes no number, after the field's path in the answer: `is a flown batten's: …`.
		 */
		const TCHAR* Reason = TEXT("");
	};

	/**
	 * What a preset holds.
	 */
	enum class EPresetKind : uint8
	{
		/**
		 * A colour.
		 */
		Color,

		/**
		 * A stack of layers for the screens.
		 */
		Screen,

		/**
		 * A drawing for the screens.
		 */
		Drawing,
	};

	/**
	 * What a field that names a preset does with it, which decides the names it takes.
	 */
	enum class EPresetUse : uint8
	{
		/**
		 * What the field stands in follows it: any the desk holds, for a colour the palette's two among them.
		 */
		Follows,

		/**
		 * It is stored: any well-formed name but the palette's two.
		 */
		Stores,

		/**
		 * It is removed: one the Director stored.
		 */
		Removes,
	};

	/**
	 * The bound of a field that names a layer of the screens' content: any well-formed name.
	 */
	struct FLayerName
	{
	};

	/**
	 * The bound of a field that names a preset.
	 */
	struct FPresetName
	{
		/**
		 * What the preset holds.
		 */
		EPresetKind Kind = EPresetKind::Color;

		/**
		 * What the field does with the preset.
		 */
		EPresetUse Use = EPresetUse::Follows;
	};

	/**
	 * The bound of a field that holds a text of the Director's own making, which is
	 * not held to the form of a name: an SVG, or the `id` of one of its elements.
	 */
	struct FFreeText
	{
		/**
		 * The most characters it takes; it takes one at least.
		 */
		int32 Longest = 0;
	};

	/**
	 * The bound of a field that holds a SHA-256 in small hexadecimal digits.
	 */
	struct FDigest
	{
		/**
		 * How many digits it has, no more and no fewer.
		 */
		static constexpr int32 Digits = 64;

		/**
		 * Whether a text is such a digest.
		 */
		static bool IsOne(FStringView Text);
	};

	/**
	 * The bound of a field that holds an artist's name for the LED wall (`WallNames::WhyNoName`).
	 */
	struct FArtistName
	{
	};

	/**
	 * What a field may take.
	 */
	using FBound = TVariant<FRange, FRangeOrOff, FWrapped, FGroupIndex, FRefused, FLayerName, FPresetName, FFreeText, FDigest, FArtistName>;

	/**
	 * What the table declares for a field.
	 */
	struct FDeclared
	{
		/**
		 * The pattern of the field's path.
		 */
		FString Pattern;

		/**
		 * The field's bound.
		 */
		FBound Bound;
	};

	/**
	 * What the table declares for the field of a pattern; none for a
	 * field it does not declare, which `CommandRules` refuses as undeclared.
	 */
	const FDeclared* Find(FStringView Pattern);

	/**
	 * Every declaration, in the order of the functions' commands.
	 */
	TConstArrayView<FDeclared> All();
}
