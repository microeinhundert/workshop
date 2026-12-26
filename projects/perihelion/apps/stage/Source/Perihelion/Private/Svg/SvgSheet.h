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
		 * What picks them: 0 an element's name, 1 its class, 2 its `id`. Of two rules for one element the higher
		 * counts.
		 */
		int32 Rank = 0;

		/**
		 * That name, class or `id`; `*` for every element.
		 */
		FString Name;

		/**
		 * What they get.
		 */
		TArray<FSvgDeclaration> Declarations;
	};

	namespace SvgSheet
	{
		/**
		 * The declarations of a `style` attribute, or what is wrong with it.
		 */
		TValueOrError<TArray<FSvgDeclaration>, FString> DeclarationsOf(FStringView Text);

		/**
		 * The rules of a `style` element, or what is wrong with them: only those that pick elements by a name, a class
		 * or an `id` alone are taken.
		 */
		TValueOrError<TArray<FSvgRule>, FString> RulesOf(FStringView Text);

		/**
		 * Whether a rule is for an element.
		 */
		bool IsFor(const FSvgRule& Rule, const FSvgNode& Node);
	}
}
