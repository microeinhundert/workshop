#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/**
	 * A name or a value out of a drawing's text as an answer quotes it: of a long one its beginning alone.
	 */
	inline FString QuotedOf(const FStringView Text)
	{
		constexpr int32 Most = 64;

		if (Text.Len() <= Most)
		{
			return FString(Text);
		}

		// The first half of a character is none by itself.
		const bool bIsParted = Text[Most - 1] >= 0xD800 && Text[Most - 1] < 0xDC00;

		return FString(Text.Left(Most - (bIsParted ? 1 : 0))) + TEXT("...");
	}

	/**
	 * What is wrong with a drawing's text and what to do about it, a sentence. It is put together of the stage's own
	 * words, which it takes whole, and of what the text says, which it quotes: no way leads a long text into an answer.
	 */
	class FSvgReason
	{
	public:
		/**
		 * One that says nothing yet.
		 */
		FSvgReason() = default;

		/**
		 * One in the stage's own words.
		 */
		// NOLINTNEXTLINE(misc-explicit-constructor): the stage's own words are a reason as they stand; what the text says never becomes one unquoted, since it is no such pointer.
		FSvgReason(const TCHAR* const Own) : Text(Own)
		{
		}

		/**
		 * It with more of the stage's own words.
		 */
		FSvgReason operator+(const TCHAR* const Own) const
		{
			FSvgReason Longer = *this;
			Longer.Text += Own;

			return Longer;
		}

		/**
		 * It with something the drawing's text says.
		 */
		FSvgReason operator+(const FStringView Said) const
		{
			FSvgReason Longer = *this;
			Longer.Text += QuotedOf(Said);

			return Longer;
		}

		/**
		 * All of it.
		 */
		const FString& Sentence() const
		{
			return Text;
		}

	private:
		/**
		 * The sentence.
		 */
		FString Text;
	};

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
		 * What is wrong and what to do about it.
		 */
		FSvgReason Reason;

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
				Text += QuotedOf(Element);
				Text += TEXT(">");
			}

			if (!Id.IsEmpty())
			{
				Text += TEXT(" \"");
				Text += QuotedOf(Id);
				Text += TEXT("\"");
			}

			Text += TEXT(": ");
			Text += Reason.Sentence();

			return Text;
		}
	};
}
