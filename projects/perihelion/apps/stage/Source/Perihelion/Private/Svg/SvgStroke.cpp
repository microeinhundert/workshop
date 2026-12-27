#include "Svg/SvgStroke.h"

namespace Perihelion::SvgStroke
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * The turn past which two steps of one curve meet in a cusp, radians: the pen's join shows there too.
		 */
		constexpr double Cusp = 0.5;

		/**
		 * How two steps of a line meet.
		 */
		struct FJoint
		{
			/**
			 * One of `StageDrawingJoint…`.
			 */
			int32 Kind = StageDrawingJointButt;

			/**
			 * The way through it, at unit length, 0 where the line ends.
			 */
			FVector2D Through = FVector2D(0.0, 0.0);

			/**
			 * How far it reaches, in halves of the line's width.
			 */
			double Reach = 1.0;
		};

		/**
		 * The end of a line.
		 */
		FJoint EndOf(const FSvgPen& Pen)
		{
			return {.Kind = JointOf(Pen.Cap), .Reach = Pen.Cap == ESvgCap::Square ? UE_DOUBLE_SQRT_2 : 1.0};
		}

		/**
		 * How two steps that run in two ways meet.
		 */
		FJoint TurnOf(const FVector2D& First, const FVector2D& Second, const bool bIsCorner, const FSvgPen& Pen)
		{
			const double Left = LeftOf(First, Second);
			const double Forward = FVector2D::DotProduct(First, Second);
			// The cosine of half the turn, whose inverse is how many times the width a point reaches.
			const double Half = FMath::Sqrt(FMath::Max(0.5 + 0.5 * Forward, 0.0));
			const bool bIsBend = !bIsCorner && Forward > FMath::Cos(Cusp);

			if (Half < 1e-4)
			{
				// The line runs back the way it came.
				return {.Kind = Pen.Join == ESvgJoin::Round ? StageDrawingJointRound : StageDrawingJointButt};
			}

			const FVector2D Sum = First + Second;
			const FVector2D Through = 1.0 / Sum.Size() * Sum;

			if (!bIsBend && Pen.Join == ESvgJoin::Round)
			{
				return {.Kind = StageDrawingJointRound, .Through = Through};
			}

			if (bIsBend || (Pen.Join == ESvgJoin::Miter && 1.0 <= Pen.MiterLimit * Half))
			{
				return {.Kind = StageDrawingJointMiter, .Through = Through, .Reach = 1.0 / Half};
			}

			return {.Kind = Left > 0.0 ? StageDrawingJointBevelLeft : StageDrawingJointBevelRight, .Through = Through};
		}

		/**
		 * One step of a line.
		 */
		struct FStep
		{
			/**
			 * Where it begins, in the pen's space.
			 */
			FVector2D From = FVector2D(0.0, 0.0);

			/**
			 * Where it ends.
			 */
			FVector2D To = FVector2D(0.0, 0.0);

			/**
			 * How far along the line it begins.
			 */
			double Run = 0.0;

			/**
			 * Its length.
			 */
			double Length = 0.0;

			/**
			 * How it begins.
			 */
			FJoint Start;

			/**
			 * How it ends.
			 */
			FJoint End;
		};

		/**
		 * The steps of a line, each with how it meets its neighbours.
		 */
		TArray<FStep> StepsOf(const FSvgLine& Line, const FSvgPen& Pen)
		{
			const TArray<FSvgLinePoint>& Points = Line.Points;
			const bool bIsClosed = Line.bIsClosed && Points.Num() > 1;
			const int32 Count = bIsClosed ? Points.Num() : Points.Num() - 1;
			TArray<FStep> Steps;

			if (Points.Num() == 1)
			{
				// A path without a length is a dot where its ends reach past it.
				if (Pen.Cap != ESvgCap::Butt)
				{
					Steps.Add({.From = Points[0].Place, .To = Points[0].Place, .Start = EndOf(Pen), .End = EndOf(Pen)});
				}

				return Steps;
			}

			Steps.Reserve(Count);
			double Run = 0.0;

			for (int32 Index = 0; Index < Count; ++Index)
			{
				const FVector2D From = Points[Index].Place;
				const FVector2D To = Points[(Index + 1) % Points.Num()].Place;
				const double Length = (To - From).Size();
				Steps.Add({.From = From, .To = To, .Run = Run, .Length = Length, .Start = EndOf(Pen), .End = EndOf(Pen)});
				Run += Length;
			}

			for (int32 Index = bIsClosed ? 0 : 1; Index < Count; ++Index)
			{
				FStep& Before = Steps[(Index + Count - 1) % Count];
				FStep& After = Steps[Index];

				if (Before.Length > 0.0 && After.Length > 0.0)
				{
					const FJoint Joint = TurnOf(1.0 / Before.Length * (Before.To - Before.From), 1.0 / After.Length * (After.To - After.From), Points[Index].bIsCorner, Pen);
					Before.End = Joint;
					After.Start = Joint;
				}
			}

			return Steps;
		}

		/**
		 * How far into its dashes a pen is.
		 */
		struct FDash
		{
			/**
			 * The dash or gap it is in: even for a dash, counted through the pattern twice, since that may have an odd
			 * number of them.
			 */
			int32 Index = 0;

			/**
			 * What is left of it.
			 */
			double Left = 0.0;

			/**
			 * Whether it begins here.
			 */
			bool bIsFresh = true;
		};

		/**
		 * The dash a pen begins a line in.
		 */
		FDash FirstDashOf(const FSvgPen& Pen)
		{
			double Round = 0.0;

			for (const double Dash : Pen.Dashes)
			{
				Round += 2.0 * Dash;
			}

			double Into = FMath::Fmod(Pen.DashOffset, Round);
			Into += Into < 0.0 ? Round : 0.0;
			int32 Index = 0;

			// A dash without a length that the line begins at is a dot there.
			while (Index < 2 * Pen.Dashes.Num() - 1 && Into > 0.0 && Into >= Pen.Dashes[Index % Pen.Dashes.Num()])
			{
				Into -= Pen.Dashes[Index % Pen.Dashes.Num()];
				++Index;
			}

			return {.Index = Index, .Left = FMath::Max(Pen.Dashes[Index % Pen.Dashes.Num()] - Into, 0.0)};
		}

		/**
		 * The part of a step between two lengths along it, with the pen's ends where a dash begins or ends there.
		 */
		FStep PartOf(const FStep& Step, const double From, const double To, const bool bIsStart, const bool bIsEnd, const FSvgPen& Pen)
		{
			const FVector2D Way = 1.0 / Step.Length * (Step.To - Step.From);
			FStep Part = Step;
			Part.From = Step.From + From * Way;
			// A dash without a length is a dot, which still has to know which way it runs.
			Part.To = Step.From + FMath::Max(To, From + 0.001 * Pen.Width) * Way;
			Part.Run = Step.Run + From;
			Part.Length = To - From;

			if (bIsStart)
			{
				Part.Start = EndOf(Pen);
			}

			if (bIsEnd)
			{
				Part.End = EndOf(Pen);
			}

			return Part;
		}

		/**
		 * Ends a dash that a closed line comes back to its start in: it runs on into the dash the line began with, or
		 * stops where that began with a gap or a dot.
		 */
		void Close(TArray<FStep>& Parts, const FStep& First, const FSvgPen& Pen)
		{
			if (Parts[0].Run <= 0.0 && Parts[0].Length > 0.0)
			{
				Parts[0].Start = First.Start;
			}
			else
			{
				Parts.Last().End = EndOf(Pen);
			}
		}

		/**
		 * Whether a pen's dashes leave nothing of any line: each has no length, and it ends where it begins.
		 */
		bool IsNeverDown(const FSvgPen& Pen)
		{
			bool bHasLength = Pen.Dashes.IsEmpty() || Pen.Cap != ESvgCap::Butt;

			for (int32 Index = 0; Index < 2 * Pen.Dashes.Num(); Index += 2)
			{
				bHasLength = bHasLength || Pen.Dashes[Index % Pen.Dashes.Num()] > 0.0;
			}

			return !bHasLength;
		}

		/**
		 * The parts of steps that lie in a pen's dashes. Unset where they are more than `Most`, or the pen lifts more
		 * often than is left to the drawing's.
		 */
		TOptional<TArray<FStep>> DashedOf(const TArray<FStep>& Steps, const FSvgPen& Pen, const bool bIsClosed, const int32 Most, FSvgLineBudget& Left)
		{
			TArray<FStep> Parts;
			FDash Dash = FirstDashOf(Pen);

			for (const FStep& Step : Steps)
			{
				double Done = 0.0;

				while (Done < Step.Length)
				{
					const bool bIsEnd = Done + Dash.Left <= Step.Length;
					const double Next = bIsEnd ? Done + Dash.Left : Step.Length;

					if (Dash.Index % 2 == 0 && (Next > Done || Pen.Cap != ESvgCap::Butt))
					{
						Parts.Add(PartOf(Step, Done, Next, Dash.bIsFresh, bIsEnd, Pen));
					}

					Dash.Left -= Next - Done;
					Dash.bIsFresh = bIsEnd;
					Done = Next;

					if (bIsEnd)
					{
						Dash.Index = (Dash.Index + 1) % (2 * Pen.Dashes.Num());
						Dash.Left = Pen.Dashes[Dash.Index % Pen.Dashes.Num()];
						--Left.Lifts;
					}

					Left.Work.Take(1);

					if (Left.IsSpent() || Parts.Num() > Most)
					{
						return {};
					}
				}
			}

			if (bIsClosed && Dash.Index % 2 == 0 && !Dash.bIsFresh)
			{
				Close(Parts, Steps[0], Pen);
			}

			return Parts;
		}

		/**
		 * A pen with its dashes as long as they are on lines that count as another length than they have.
		 */
		FSvgPen MeasuredOf(const TConstArrayView<FSvgLine> Lines, const FSvgPen& Pen)
		{
			FSvgPen Measured = Pen;

			if (Pen.Dashes.IsEmpty() || !Pen.PathLength.IsSet())
			{
				return Measured;
			}

			double Whole = 0.0;

			for (const FSvgLine& Line : Lines)
			{
				for (int32 Index = Line.bIsClosed ? 0 : 1; Index < Line.Points.Num(); ++Index)
				{
					Whole += (Line.Points[Index].Place - Line.Points[(Index + Line.Points.Num() - 1) % Line.Points.Num()].Place).Size();
				}
			}

			const double Counted = Pen.PathLength.GetValue();
			double Sum = 0.0;

			for (double& Dash : Measured.Dashes)
			{
				// Beside no length at all every dash and gap is without end, but for one that has none itself.
				const double Endless = Dash > 0.0 ? 2.0 * Whole : 0.0;
				Dash = Counted > 0.0 ? Whole / Counted * Dash : Endless;
				Sum += Dash;
			}

			Measured.DashOffset = Counted > 0.0 ? Whole / Counted * Pen.DashOffset : 0.0;

			// Dashes too short or too long to be numbers leave the line whole.
			if (!(Sum > 0.0) || !FMath::IsFinite(Sum) || !FMath::IsFinite(Measured.DashOffset))
			{
				Measured.Dashes.Reset();
			}

			return Measured;
		}
	}

	int32 JointOf(const ESvgCap Cap)
	{
		switch (Cap)
		{
			case ESvgCap::Butt:
				return StageDrawingJointButt;
			case ESvgCap::Round:
				return StageDrawingJointRound;
			case ESvgCap::Square:
				return StageDrawingJointSquare;
		}

		checkNoEntry();

		return StageDrawingJointButt;
	}

	TOptional<TArray<FSvgPiece>> PiecesOf(const TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix, const FSvgPen& Given, const int32 Most, FSvgLineBudget& Left)
	{
		TArray<FSvgPiece> Pieces;
		const FSvgPen Pen = MeasuredOf(Lines, Given);
		const double Wide = 0.5 * Pen.Width * Matrix.Most();

		if (IsNeverDown(Pen))
		{
			return Pieces;
		}

		for (int32 Contour = 0; Contour < Lines.Num(); ++Contour)
		{
			TArray<FStep> Steps = StepsOf(Lines[Contour], Pen);
			Left.Work.Take(Steps.Num());

			if (Steps.IsEmpty())
			{
				continue;
			}

			const double Whole = FMath::Max(Steps.Last().Run + Steps.Last().Length, 1e-12);
			const bool bIsClosed = Lines[Contour].bIsClosed && Steps.Num() > 1;

			if (!Pen.Dashes.IsEmpty() && Steps.Last().Length > 0.0)
			{
				TOptional<TArray<FStep>> Dashed = DashedOf(Steps, Pen, bIsClosed, Most, Left);

				if (!Dashed.IsSet())
				{
					return {};
				}

				Steps = MoveTemp(Dashed.GetValue());
			}

			if (Pieces.Num() + Steps.Num() > Most)
			{
				return {};
			}

			for (const FStep& Step : Steps)
			{
				const bool bIsFirst = bIsClosed && Step.Run <= 0.0;
				const bool bIsLast = bIsClosed && Step.Run + Step.Length >= Whole;
				FSvgPiece Piece;
				Piece.Contour = Contour;
				Piece.Reach = Wide * FMath::Max(Step.Start.Reach, Step.End.Reach);
				Piece.Segment = {.From = TextOf(Matrix.Placed(Step.From)),
					.To = TextOf(Matrix.Placed(Step.To)),
					.StartWay = TextOf(Step.Start.Through),
					.EndWay = TextOf(Step.End.Through),
					.StartJoint = Step.Start.Kind,
					.EndJoint = Step.End.Kind,
					.RunFrom = static_cast<float>(Step.Run / Whole),
					.RunTo = static_cast<float>((Step.Run + Step.Length) / Whole),
					.Closing = (bIsFirst ? 1 : 0) + (bIsLast ? 2 : 0)};
				Pieces.Add(Piece);
			}
		}

		return Pieces;
	}
}
