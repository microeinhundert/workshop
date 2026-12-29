#pragma once

#include "Templates/ValueOrError.h"

#include "Svg/SvgRefusal.h"

namespace Perihelion
{
	/**
	 * An attribute of an element.
	 */
	struct FSvgAttribute
	{
		/**
		 * Its name.
		 */
		FString Name;

		/**
		 * Its value, with the characters its references stand for.
		 */
		FString Value;
	};

	/**
	 * An element of a drawing's text.
	 */
	struct FSvgNode
	{
		/**
		 * Its name.
		 */
		FString Name;

		/**
		 * Its attributes, no two of one name.
		 */
		TArray<FSvgAttribute> Attributes;

		/**
		 * The text within it, only of a `style`.
		 */
		FString Text;

		/**
		 * The element it stands in, by its place among all, -1 for the outermost.
		 */
		int32 Parent = -1;

		/**
		 * Its line, counted from 1.
		 */
		int32 Line = 1;

		/**
		 * The value of one of its attributes, null where it has none of that name.
		 */
		const FString* Find(const TCHAR* Attribute) const;

		/**
		 * Its `id`, null where it has none or an empty one, which names nothing.
		 */
		const FString* Id() const;

		/**
		 * A refusal that names it.
		 */
		FSvgRefusal Refused(FSvgReason Reason) const;
	};

	namespace SvgMarkup
	{
		/**
		 * The elements of a drawing's text, each before those within it: the small part of XML an SVG
		 * is written in. Refused are a text that is cut off, nested too deep, too long or not XML,
		 * and every way out of the text: a document type, an entity, a style sheet beside it. The
		 * work grows with the length of the text alone, and nothing in the text makes it call itself.
		 */
		TValueOrError<TArray<FSvgNode>, FSvgRefusal> NodesOf(FStringView Text);
	}
}
