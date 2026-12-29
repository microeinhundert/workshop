#pragma once

#include "Templates/ValueOrError.h"

#include "Svg/SvgMarkup.h"

namespace Perihelion
{
	/**
	 * A property with its value, as a style sheet or an attribute gives it.
	 */
	struct FSvgDeclaration
	{
		/**
		 * The property, in small letters.
		 */
		FString Property;

		/**
		 * Its value, without the white space round it.
		 */
		FString Value;
	};

	/**
	 * What a style sheet says of some elements.
	 */
	struct FSvgRule
	{
		/**
		 * What picks them: 0 nothing, it is for every element, 1 an element's name,
		 * 2 its class, 3 its `id`. Of two rules for one element the higher counts.
		 */
		int32 Rank = 0;

		/**
		 * That name, class or `id`.
		 */
		FString Name;

		/**
		 * What they get, by its place among the sheets' blocks.
		 */
		int32 Block = 0;
	};

	/**
	 * What all style sheets of a drawing say.
	 */
	struct FSvgSheets
	{
		/**
		 * The rules.
		 */
		TArray<FSvgRule> Rules;

		/**
		 * The declarations between the braces, each block of them once however many rules it is for.
		 */
		TArray<TArray<FSvgDeclaration>> Blocks;
	};

	namespace SvgSheet
	{
		/**
		 * The declarations of a `style` attribute, or what is wrong with it.
		 */
		TValueOrError<TArray<FSvgDeclaration>, FSvgReason> DeclarationsOf(FStringView Text);

		/**
		 * Adds the rules of a `style` element to those of the drawing. Gives what is wrong with them: only those that
		 * pick elements by a name, a class or an `id` alone are taken, and only so many in a drawing.
		 */
		TOptional<FSvgReason> Add(FSvgSheets& Sheets, FStringView Text);

		/**
		 * The classes of an element.
		 */
		TArray<FStringView> ClassesOf(const FSvgNode& Node);

		/**
		 * Whether a rule is for an element with its classes.
		 */
		bool IsFor(const FSvgRule& Rule, const FSvgNode& Node, TConstArrayView<FStringView> Classes);
	}
}
