#include "Svg/SvgFill.h"

#include "Svg/SvgWinding.h"

namespace Perihelion::SvgFill
{
	namespace
	{
		/**
		 * How close two points are for one, as a share of how far they are
		 * from the drawing's middle: the shaders' numbers are no finer.
		 */
		constexpr double Close = 5e-7;

		/**
		 * A place at which an edge is cut.
		 */
		struct FCut
		{
			/**
			 * How far along the edge, 0 to 1.
			 */
			double Share = 0.0;

			/**
			 * The point both edges get.
			 */
			FVector2D Place = FVector2D(0.0, 0.0);
		};

		/**
		 * An edge of a path.
		 */
		struct FEdge
		{
			/**
			 * Where it begins.
			 */
			FVector2D From = FVector2D(0.0, 0.0);

			/**
			 * Where it ends.
			 */
			FVector2D To = FVector2D(0.0, 0.0);

			/**
			 * How far along its path it begins, 0 to 1.
			 */
			double RunFrom = 0.0;

			/**
			 * How far along it ends.
			 */
			double RunTo = 0.0;

			/**
			 * Its path.
			 */
			int32 Contour = 0;

			/**
			 * Where others cut it.
			 */
			TArray<FCut> Cuts;
		};

		/**
		 * A point as the shaders have it, whose numbers are floats.
		 */
		FVector2D Rounded(const FVector2D& Point)
		{
			return FVector2D(FVector2f(Point));
		}

		/**
		 * How close two points near these are for one.
		 */
		double CloseAt(const FVector2D& First, const FVector2D& Second)
		{
			const double Away = FMath::Max(FMath::Max(FMath::Abs(First.X), FMath::Abs(First.Y)), FMath::Max(FMath::Abs(Second.X), FMath::Abs(Second.Y)));

			return Close * FMath::Max(Away, 2.0);
		}

		/**
		 * The edges of closed paths.
		 */
		TArray<FEdge> EdgesOf(const TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix)
		{
			TArray<FEdge> Edges;

			for (int32 Contour = 0; Contour < Lines.Num(); ++Contour)
			{
				const TArray<FSvgLinePoint>& Points = Lines[Contour].Points;

				if (Points.Num() < 3)
				{
					continue;
				}

				const int32 First = Edges.Num();
				double Run = 0.0;

				for (int32 Index = 0; Index < Points.Num(); ++Index)
				{
					const FVector2D From = Rounded(Matrix.Placed(Points[Index].Place));
					const FVector2D To = Rounded(Matrix.Placed(Points[(Index + 1) % Points.Num()].Place));

					if (From == To)
					{
						continue;
					}

					const double Length = (To - From).Size();
					Edges.Add({.From = From, .To = To, .RunFrom = Run, .RunTo = Run + Length, .Contour = Contour});
					Run += Length;
				}

				for (int32 Index = First; Index < Edges.Num(); ++Index)
				{
					Edges[Index].RunFrom /= Run;
					Edges[Index].RunTo /= Run;
				}
			}

			return Edges;
		}

		/**
		 * Cuts an edge at a point that lies on it, unless that is one of its ends.
		 */
		bool CutAt(FEdge& Edge, const FVector2D& Point, const double Near)
		{
			const FVector2D Way = Edge.To - Edge.From;
			const double Share = FVector2D::DotProduct(Point - Edge.From, Way) / Way.SizeSquared();

			if (Share <= 0.0 || Share >= 1.0 || (Edge.From + Share * Way - Point).Size() > Near || Point == Edge.From || Point == Edge.To)
			{
				return false;
			}

			Edge.Cuts.Add({.Share = Share, .Place = Point});

			return true;
		}

		/**
		 * Cuts two edges where they meet: at an end of one that lies on the other, or where they cross.
		 */
		void Cross(FEdge& First, FEdge& Second)
		{
			const double Near = FMath::Max(CloseAt(First.From, First.To), CloseAt(Second.From, Second.To));
			// Each end is tried, whatever the other did.
			const bool bCutsFirstAtFrom = CutAt(First, Second.From, Near);
			const bool bCutsFirstAtTo = CutAt(First, Second.To, Near);
			const bool bCutsSecondAtFrom = CutAt(Second, First.From, Near);
			const bool bCutsSecondAtTo = CutAt(Second, First.To, Near);
			const bool bFirstIsCut = bCutsFirstAtFrom || bCutsFirstAtTo;
			const bool bSecondIsCut = bCutsSecondAtFrom || bCutsSecondAtTo;
			const FVector2D Way = First.To - First.From;
			const FVector2D Other = Second.To - Second.From;
			const double Slant = LeftOf(Way, Other);

			if (bFirstIsCut || bSecondIsCut || Slant == 0.0)
			{
				return;
			}

			const FVector2D Between = Second.From - First.From;
			const double Share = LeftOf(Between, Other) / Slant;
			const double OtherShare = LeftOf(Between, Way) / Slant;

			if (Share <= 0.0 || Share >= 1.0 || OtherShare <= 0.0 || OtherShare >= 1.0)
			{
				return;
			}

			const FVector2D Place = Rounded(First.From + Share * Way);

			if (Place != First.From && Place != First.To)
			{
				First.Cuts.Add({.Share = Share, .Place = Place});
			}

			if (Place != Second.From && Place != Second.To)
			{
				Second.Cuts.Add({.Share = OtherShare, .Place = Place});
			}
		}

		/**
		 * The rounds of the drawing's work it takes to find where two edges close to each other meet.
		 */
		constexpr int32 RoundsACrossing = 5;

		/**
		 * Cuts every edge where it meets another. False where more than `Most`
		 * pieces come of it, or more pairs have to be looked at than are left.
		 */
		bool CrossAll(TArray<FEdge>& Edges, const int32 Most, FSvgLineBudget& Left)
		{
			Edges.Sort([](const FEdge& First, const FEdge& Second) {
				return FMath::Min(First.From.X, First.To.X) < FMath::Min(Second.From.X, Second.To.X);
			});
			int32 Pieces = Edges.Num();

			for (int32 Index = 0; Index < Edges.Num(); ++Index)
			{
				FEdge& Edge = Edges[Index];
				const double Near = CloseAt(Edge.From, Edge.To);
				const double Right = FMath::Max(Edge.From.X, Edge.To.X) + Near;
				const double Low = FMath::Min(Edge.From.Y, Edge.To.Y) - Near;
				const double High = FMath::Max(Edge.From.Y, Edge.To.Y) + Near;

				for (int32 Later = Index + 1; Later < Edges.Num() && FMath::Min(Edges[Later].From.X, Edges[Later].To.X) <= Right; ++Later)
				{
					FEdge& Other = Edges[Later];
					--Left.Pairs;
					Left.Work.Take(1);

					if (Left.IsSpent())
					{
						return false;
					}

					if (FMath::Min(Other.From.Y, Other.To.Y) > High || FMath::Max(Other.From.Y, Other.To.Y) < Low)
					{
						continue;
					}

					const int32 Before = Edge.Cuts.Num() + Other.Cuts.Num();
					Left.Work.Take(RoundsACrossing);
					Cross(Edge, Other);
					Pieces += Edge.Cuts.Num() + Other.Cuts.Num() - Before;

					if (Pieces > Most)
					{
						return false;
					}
				}
			}

			return true;
		}

		/**
		 * The pieces the cuts leave.
		 */
		TArray<FEdge> PartedAt(TArray<FEdge>& Edges)
		{
			TArray<FEdge> Pieces;

			for (FEdge& Edge : Edges)
			{
				Edge.Cuts.Sort([](const FCut& First, const FCut& Second) {
					return First.Share < Second.Share;
				});
				Edge.Cuts.Add({.Share = 1.0, .Place = Edge.To});
				FVector2D From = Edge.From;
				double Run = Edge.RunFrom;

				for (const FCut& Cut : Edge.Cuts)
				{
					if (Cut.Place == From)
					{
						continue;
					}

					const double RunTo = FMath::Lerp(Edge.RunFrom, Edge.RunTo, Cut.Share);
					Pieces.Add({.From = From, .To = Cut.Place, .RunFrom = Run, .RunTo = RunTo, .Contour = Edge.Contour});
					From = Cut.Place;
					Run = RunTo;
				}
			}

			return Pieces;
		}

		/**
		 * Where an edge meets the line a ray runs on, counted the ray's way. The ray runs up or to the right, `Fixed`
		 * from the other axis. Unset where the edge does not cross that line.
		 */
		TOptional<double> MeetingOf(const FEdge& Edge, const bool bIsRayUp, const double Fixed)
		{
			// The same edge with its axes swapped serves a ray that runs up.
			const FVector2D From = bIsRayUp ? FVector2D(Edge.From.Y, Edge.From.X) : Edge.From;
			const FVector2D To = bIsRayUp ? FVector2D(Edge.To.Y, Edge.To.X) : Edge.To;

			if ((From.Y <= Fixed) == (To.Y <= Fixed))
			{
				return {};
			}

			return From.X + (Fixed - From.Y) / (To.Y - From.Y) * (To.X - From.X);
		}

		/**
		 * Pieces by where they lie along an axis, so that a ray across it is held only against those it may meet.
		 */
		class FSlabs
		{
		public:
			/**
			 * The slabs along the axis that rays which run up, or to the right, stand on.
			 */
			FSlabs(const TArray<FEdge>& Pieces, const bool bItsRaysAreUp) : bAreRaysUp(bItsRaysAreUp)
			{
				double High = -UE_DOUBLE_BIG_NUMBER;

				for (const FEdge& Piece : Pieces)
				{
					Low = FMath::Min(Low, FMath::Min(AlongOf(Piece.From), AlongOf(Piece.To)));
					High = FMath::Max(High, FMath::Max(AlongOf(Piece.From), AlongOf(Piece.To)));
				}

				Slabs.SetNum(FMath::Clamp(Pieces.Num() / 8, 1, MostSlabs));
				Size = FMath::Max((High - Low) / Slabs.Num(), 1e-9);

				for (int32 Index = 0; Index < Pieces.Num(); ++Index)
				{
					const double From = AlongOf(Pieces[Index].From);
					const double To = AlongOf(Pieces[Index].To);

					for (int32 Slab = SlabAt(FMath::Min(From, To)); Slab <= SlabAt(FMath::Max(From, To)); ++Slab)
					{
						Slabs[Slab].Add(Index);
					}
				}
			}

			/**
			 * The pieces a ray may meet that stands at a point, by their places, the first of them first.
			 */
			const TArray<int32>& At(const FVector2D& Point) const
			{
				return Slabs[SlabAt(AlongOf(Point))];
			}

		private:
			/**
			 * The most slabs.
			 */
			static constexpr int32 MostSlabs = 64;

			/**
			 * Where a point lies along the axis.
			 */
			double AlongOf(const FVector2D& Point) const
			{
				return bAreRaysUp ? Point.X : Point.Y;
			}

			/**
			 * The slab a place along the axis lies in.
			 */
			int32 SlabAt(const double Along) const
			{
				return FMath::Clamp(FMath::FloorToInt32((Along - Low) / Size), 0, Slabs.Num() - 1);
			}

			/**
			 * Whether the rays run up.
			 */
			bool bAreRaysUp;

			/**
			 * Where the first slab begins.
			 */
			double Low = UE_DOUBLE_BIG_NUMBER;

			/**
			 * How wide each is.
			 */
			double Size = 1.0;

			/**
			 * The pieces that reach into each.
			 */
			TArray<TArray<int32>> Slabs;
		};

		/**
		 * Whether the ray from a piece, by which its sides are told, runs up: it
		 * does from one that runs across, and to the right from one that runs up.
		 */
		bool IsRayUp(const FEdge& Piece)
		{
			const FVector2D Way = Piece.To - Piece.From;

			return FMath::Abs(Way.X) >= FMath::Abs(Way.Y);
		}

		/**
		 * On which side of a piece the surface lies, as `FStageDrawingSegment::Side` has it, by the pieces its ray may
		 * meet. Of pieces that lie on each other the first answers for all.
		 */
		int32 SideOf(const TArray<FEdge>& Pieces, const int32 Index, const TConstArrayView<int32> Met, const bool bIsEvenOdd)
		{
			const FEdge& Piece = Pieces[Index];
			const FVector2D Middle = 0.5 * (Piece.From + Piece.To);
			const FVector2D Way = Piece.To - Piece.From;
			const double Near = 2.0 * CloseAt(Piece.From, Piece.To);
			const bool bIsRayUp = IsRayUp(Piece);
			const double Fixed = bIsRayUp ? Middle.X : Middle.Y;
			const double Start = bIsRayUp ? Middle.Y : Middle.X;
			int32 Beyond = 0;
			int32 Bundle = 0;

			for (const int32 Other : Met)
			{
				const FEdge& Edge = Pieces[Other];
				const TOptional<double> Meeting = MeetingOf(Edge, bIsRayUp, Fixed);

				if (!Meeting.IsSet())
				{
					continue;
				}

				const double Along = Other == Index ? Start : Meeting.GetValue();
				const bool bIsForward = bIsRayUp ? Edge.To.X > Edge.From.X : Edge.To.Y > Edge.From.Y;
				// An edge that runs left above a point, or up to the right of it, has the point on its left.
				const int32 Turn = bIsForward == bIsRayUp ? -1 : 1;

				if (FMath::Abs(Along - Start) <= Near)
				{
					if (Other < Index)
					{
						return 0;
					}

					Bundle += Turn;
				}
				else if (Along > Start)
				{
					Beyond += Turn;
				}
			}

			const bool bIsRaySideInside = IsWithin(Beyond, bIsEvenOdd);
			const bool bIsOtherSideInside = IsWithin(Beyond + Bundle, bIsEvenOdd);
			const bool bIsRaySideLeft = bIsRayUp ? Way.X > 0.0 : Way.Y < 0.0;

			if (bIsRaySideInside == bIsOtherSideInside)
			{
				return 0;
			}

			return bIsRaySideInside == bIsRaySideLeft ? 1 : -1;
		}
	}

	TOptional<TArray<FSvgPiece>> PiecesOf(const TConstArrayView<FSvgLine> Lines, const FSvgMatrix& Matrix, const bool bIsEvenOdd, const int32 Most, FSvgLineBudget& Left)
	{
		TArray<FEdge> Edges = EdgesOf(Lines, Matrix);

		if (Edges.Num() > Most || !CrossAll(Edges, Most, Left))
		{
			return {};
		}

		const TArray<FEdge> Parted = PartedAt(Edges);
		const FSlabs Columns(Parted, true);
		const FSlabs Rows(Parted, false);
		TArray<FSvgPiece> Pieces;
		Pieces.Reserve(Parted.Num());

		for (int32 Index = 0; Index < Parted.Num(); ++Index)
		{
			const FEdge& Edge = Parted[Index];
			const TArray<int32>& Met = (IsRayUp(Edge) ? Columns : Rows).At(0.5 * (Edge.From + Edge.To));
			Left.Pairs -= Met.Num();
			Left.Work.Take(Met.Num());

			if (Left.IsSpent())
			{
				return {};
			}

			FSvgPiece Piece;
			Piece.Contour = Edge.Contour;
			Piece.Segment = {.From = TextOf(Edge.From),
				.To = TextOf(Edge.To),
				.StartJoint = ScreenText::StageDrawingJointRound,
				.EndJoint = ScreenText::StageDrawingJointRound,
				.RunFrom = static_cast<float>(Edge.RunFrom),
				.RunTo = static_cast<float>(Edge.RunTo),
				.Side = SideOf(Parted, Index, Met, bIsEvenOdd),
				.Closing = (Edge.RunFrom == 0.0 ? 1 : 0) + (Edge.RunTo >= 1.0 ? 2 : 0)};
			Pieces.Add(Piece);
		}

		return Pieces;
	}
}
