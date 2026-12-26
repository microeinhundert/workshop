#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * Why the text of a drawing is not taken, for the person who sent it.
	 */
	struct FSvgRefusal
	{
		/**
		 * The element it lies at, empty where it lies at none.
		 */
		FString Element;

		/**
		 * That element's `id`, empty where it has none.
		 */
		FString Id;

		/**
		 * The line of the text, counted from 1.
		 */
		int32 Line = 1;

		/**
		 * What is wrong and what to do about it, a sentence.
		 */
		FString Reason;

		/**
		 * All of it in one line.
		 */
		FString Message() const
		{
			FString Text = TEXT("line ");
			Text += FString::FromInt(Line);

			if (!Element.IsEmpty())
			{
				Text += TEXT(", <");
				Text += Element;
				Text += TEXT(">");
			}

			if (!Id.IsEmpty())
			{
				Text += TEXT(" \"");
				Text += Id;
				Text += TEXT("\"");
			}

			Text += TEXT(": ");
			Text += Reason;

			return Text;
		}
	};
}
