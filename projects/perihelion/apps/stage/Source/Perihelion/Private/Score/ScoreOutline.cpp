#include "Score/ScoreOutline.h"

namespace Perihelion
{
	namespace
	{
		/**
		 * The span of both of two spans and of what lies between them.
		 */
		FBeatSpan Over(const TOptional<FBeatSpan>& One, const FBeatSpan& Other)
		{
			return One ? FBeatSpan{.Start = FMath::Min(One->Start, Other.Start), .End = FMath::Max(One->End, Other.End)} : Other;
		}

		/**
		 * Widens a span by the Clips of a Lane from one place to before another, and by their two neighbours.
		 */
		void Widen(TOptional<FBeatSpan>& Span, const FScoreLane& Lane, const int32 First, const int32 End)
		{
			for (int32 Clip = FMath::Max(First - 1, 0); Clip < FMath::Min(End + 1, Lane.Clips.Num()); ++Clip)
			{
				Span = Over(Span, Lane.Clips[Clip].Span);
			}
		}

		/**
		 * Widens a span by where one version of a Lane differs from another that plays the same.
		 */
		void WidenByChanges(TOptional<FBeatSpan>& Span, const FScoreLane& Before, const FScoreLane& After)
		{
			const int32 Fewest = FMath::Min(Before.Clips.Num(), After.Clips.Num());
			int32 Alike = 0;
			int32 AlikeAtEnd = 0;

			while (Alike < Fewest && Before.Clips[Alike].Written == After.Clips[Alike].Written)
			{
				++Alike;
			}

			while (AlikeAtEnd < Fewest - Alike && Before.Clips.Last(AlikeAtEnd).Written == After.Clips.Last(AlikeAtEnd).Written)
			{
				++AlikeAtEnd;
			}

			if (Alike < Before.Clips.Num() || Alike < After.Clips.Num())
			{
				Widen(Span, Before, Alike, Before.Clips.Num() - AlikeAtEnd);
				Widen(Span, After, Alike, After.Clips.Num() - AlikeAtEnd);
			}
		}

		/**
		 * The span with every Clip of a Score that plays at a beat of it.
		 */
		FBeatSpan WithThoseBeside(const FBeatSpan& Span, const FScoreOutline& Score)
		{
			FBeatSpan Wide = Span;

			for (const FScoreLane& Lane : Score.Lanes)
			{
				for (const FScoreClip& Clip : Lane.Clips)
				{
					if (Clip.Span.Start <= Span.End && Clip.Span.End >= Span.Start)
					{
						Wide = Over(Wide, Clip.Span);
					}
				}
			}

			return Wide;
		}
	}

	const FScoreClip& FScoreOutline::operator[](const FClipPlace& Place) const
	{
		return Lanes[Place.Lane].Clips[Place.Clip];
	}

	TOptional<FBeatSpan> FScoreOutline::ChangesTo(const FScoreOutline& Next) const
	{
		constexpr FBeatSpan Everywhere{.Start = -UE_DOUBLE_BIG_NUMBER, .End = UE_DOUBLE_BIG_NUMBER};

		if (Around != Next.Around)
		{
			return Everywhere;
		}

		TOptional<FBeatSpan> Changed;

		for (int32 Lane = 0; Lane < FMath::Max(Lanes.Num(), Next.Lanes.Num()); ++Lane)
		{
			if (Lanes.IsValidIndex(Lane) && Next.Lanes.IsValidIndex(Lane) && Lanes[Lane].Plays.Equals(Next.Lanes[Lane].Plays, ESearchCase::CaseSensitive))
			{
				WidenByChanges(Changed, Lanes[Lane], Next.Lanes[Lane]);
				continue;
			}

			for (const FScoreOutline* const Score : {this, &Next})
			{
				if (Score->Lanes.IsValidIndex(Lane))
				{
					Widen(Changed, Score->Lanes[Lane], 0, Score->Lanes[Lane].Clips.Num());
				}
			}
		}

		return Changed ? WithThoseBeside(WithThoseBeside(*Changed, *this), Next) : Changed;
	}
}
