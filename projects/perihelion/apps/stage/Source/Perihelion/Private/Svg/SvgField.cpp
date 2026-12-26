#include "Svg/SvgField.h"

#include "Svg/SvgWinding.h"

namespace Perihelion::SvgField
{
	namespace
	{
		using namespace ScreenText;

		/**
		 * The shaders' text that gives a part's own colour at a place.
		 */
		struct FGradientText
		{
			/**
			 * The colours of the drawing's gradients.
			 */
			TConstArrayView<FStageDrawingStop> StageDrawingStops;

#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#include "StageDrawingGradient.ush"
#pragma clang diagnostic pop
		};

		/**
		 * How far past the view box the field reaches, where the glow has gone.
		 */
		constexpr double Margin = 0.42;

		/**
		 * How many texels it has over its height.
		 */
		constexpr int32 TexelsUp = 128;

		/**
		 * The most it has: a drawing far wider than high gets coarser ones.
		 */
		constexpr int32 MostTexels = 64 * 1024;

		/**
		 * One bell of the glow's two: the light beside a long line is their sum.
		 */
		struct FBell
		{
			/**
			 * How strong it is at the line.
			 */
			double Strength = 0.0;

			/**
			 * How far from the line it has fallen to 0.61 of that, in the drawing's own measure.
			 */
			double Width = 0.0;
		};

		/**
		 * The bright one close by the line, and the faint one that goes on.
		 */
		constexpr FBell Bells[] = {{.Strength = 0.17, .Width = 0.045}, {.Strength = 0.15, .Width = 0.138}};

		/**
		 * How many of its widths a bell reaches, where it has run out.
		 */
		constexpr double Reach = 3.0;

		/**
		 * A rectangle of the field's texels with a value each.
		 */
		struct FPatch
		{
			/**
			 * The field's column that its first is.
			 */
			int32 Left = 0;

			/**
			 * The field's row that its first is.
			 */
			int32 Low = 0;

			/**
			 * How many columns it has.
			 */
			int32 Across = 0;

			/**
			 * How many rows.
			 */
			int32 Up = 0;

			/**
			 * The values, row by row.
			 */
			TArray<float> Values;
		};

		/**
		 * How a part lights a texel.
		 */
		struct FLit
		{
			/**
			 * The part, -1 for none.
			 */
			int32 Part = -1;

			/**
			 * How strongly.
			 */
			float Strength = 0.0f;

			/**
			 * The part's own colour where the light comes from, as the field has it.
			 */
			int32 Colour = 0;

			/**
			 * How much of the light an eye sees.
			 */
			float Rank = 0.0f;
		};

		/**
		 * The parts that light a texel most, the brightest first, and one more.
		 */
		struct FTexel
		{
			/**
			 * The parts.
			 */
			FLit Lit[StageDrawingGlowParts + 1];

			/**
			 * The squares of every part's rank, summed.
			 */
			float Squares = 0.0f;
		};

		/**
		 * The texels over and round a view box.
		 */
		FSvgRaster RasterOf(const double HalfWidth)
		{
			const double High = 2.0 * (1.0 + Margin);
			const double Wide = 2.0 * (HalfWidth + Margin);
			FSvgRaster Raster{.Size = FMath::Max(High / TexelsUp, FMath::Sqrt(High * Wide / MostTexels))};
			Raster.Across = FMath::CeilToInt32(Wide / Raster.Size);
			Raster.Up = FMath::CeilToInt32(High / Raster.Size);
			Raster.Corner = FVector2D(-0.5 * Raster.Across * Raster.Size, -0.5 * Raster.Up * Raster.Size);

			return Raster;
		}

		/**
		 * How high a bell is so many of its widths from its middle, where it is 1.
		 */
		double HeightAt(const double Away)
		{
			const double Rest = FMath::Exp(-0.5 * Reach * Reach);

			return FMath::Max((FMath::Exp(-0.5 * Away * Away) - Rest) / (1.0 - Rest), 0.0);
		}

		/**
		 * The light beside a long line, so far from it.
		 */
		double LightBeside(const double Away)
		{
			double Light = 0.0;

			for (const FBell& Bell : Bells)
			{
				Light += Bell.Strength * HeightAt(Away / Bell.Width);
			}

			return Light;
		}

		/**
		 * The shares of a bell that the texels beside its middle one take, the middle one's first. Together both sides'
		 * sum to 1.
		 */
		TArray<float> SharesOf(const FBell& Bell, const double TexelSize)
		{
			const double Width = Bell.Width / TexelSize;
			TArray<double> Heights;
			double Whole = 0.0;

			for (int32 Away = 0; Away <= FMath::CeilToInt32(Reach * Width); ++Away)
			{
				Heights.Add(HeightAt(Away / Width));
				Whole += (Away == 0 ? 1.0 : 2.0) * Heights.Last();
			}

			TArray<float> Shares;

			for (const double Height : Heights)
			{
				Shares.Add(static_cast<float>(Height / Whole));
			}

			return Shares;
		}

		/**
		 * Spreads the values of a patch over its columns or its rows, by a bell's shares.
		 */
		TArray<float> SpreadOver(const FPatch& Patch, const TConstArrayView<float> Values, const TConstArrayView<float> Shares, const bool bIsUp)
		{
			TArray<float> Spread;
			Spread.SetNumZeroed(Values.Num());

			for (int32 Row = 0; Row < Patch.Up; ++Row)
			{
				for (int32 Away = 1 - Shares.Num(); Away < Shares.Num(); ++Away)
				{
					const int32 From = bIsUp ? Row + Away : Row;

					if (From < 0 || From >= Patch.Up)
					{
						continue;
					}

					const float Share = Shares[FMath::Abs(Away)];
					const int32 First = bIsUp ? 0 : FMath::Max(-Away, 0);
					const int32 Last = bIsUp ? Patch.Across : FMath::Min(Patch.Across - Away, Patch.Across);
					const int32 Aside = bIsUp ? 0 : Away;
					const float* const Given = Values.GetData() + From * Patch.Across;
					float* const Taken = Spread.GetData() + Row * Patch.Across;

					for (int32 Column = First; Column < Last; ++Column)
					{
						Taken[Column] += Share * Given[Column + Aside];
					}
				}
			}

			return Spread;
		}

		/**
		 * What a part's lines lay on the field.
		 */
		struct FLaid
		{
			/**
			 * How much of a line runs through each texel, in texels' lengths.
			 */
			FPatch Lines;

			/**
			 * That times each channel of the part's colour there; empty for a part of one colour.
			 */
			TArray<float> Colours[4];
		};

		/**
		 * Lays a bit of a line on the four texels round it.
		 */
		void Lay(FLaid& Laid, const FVector2D& Texel, const float Length, const float4& Colour)
		{
			const double Column = FMath::FloorToDouble(Texel.X - 0.5);
			const double Row = FMath::FloorToDouble(Texel.Y - 0.5);

			for (int32 Corner = 0; Corner < 4; ++Corner)
			{
				const int32 Above = Corner / 2;
				const double Share = (1.0 - FMath::Abs(Texel.X - 0.5 - Column - Corner % 2)) * (1.0 - FMath::Abs(Texel.Y - 0.5 - Row - Above));
				const double Right = Column + Corner % 2 - Laid.Lines.Left;
				const double Up = Row + Above - Laid.Lines.Low;

				if (Right < 0.0 || Up < 0.0 || Right >= Laid.Lines.Across || Up >= Laid.Lines.Up)
				{
					continue;
				}

				const int32 Place = static_cast<int32>(Up) * Laid.Lines.Across + static_cast<int32>(Right);
				Laid.Lines.Values[Place] += static_cast<float>(Share) * Length;

				if (!Laid.Colours[0].IsEmpty())
				{
					Laid.Colours[0][Place] += static_cast<float>(Share) * Length * Colour.x;
					Laid.Colours[1][Place] += static_cast<float>(Share) * Length * Colour.y;
					Laid.Colours[2][Place] += static_cast<float>(Share) * Length * Colour.z;
					Laid.Colours[3][Place] += static_cast<float>(Share) * Length * Colour.w;
				}
			}
		}

		/**
		 * The part of the field that a part's light reaches, with nothing laid on it yet.
		 */
		FLaid RoomFor(const FSvgPart& Part, const FSvgRaster& Raster)
		{
			FVector2D Low(UE_DOUBLE_BIG_NUMBER, UE_DOUBLE_BIG_NUMBER);
			FVector2D High(-UE_DOUBLE_BIG_NUMBER, -UE_DOUBLE_BIG_NUMBER);

			for (const FSvgPiece& Piece : Part.Pieces)
			{
				for (const float2& End : {Piece.Segment.From, Piece.Segment.To})
				{
					Low = FVector2D(FMath::Min(Low.X, static_cast<double>(End.x)), FMath::Min(Low.Y, static_cast<double>(End.y)));
					High = FVector2D(FMath::Max(High.X, static_cast<double>(End.x)), FMath::Max(High.Y, static_cast<double>(End.y)));
				}
			}

			const double Room = Part.Wide + Reach * Bells[1].Width + Raster.Size;
			/**
			 * The column a place lies in.
			 */
			const auto Column = [&Raster](const double At) {
				return FMath::FloorToInt32(FMath::Clamp((At - Raster.Corner.X) / Raster.Size, 0.0, static_cast<double>(Raster.Across)));
			};
			/**
			 * The row it lies in.
			 */
			const auto Row = [&Raster](const double At) {
				return FMath::FloorToInt32(FMath::Clamp((At - Raster.Corner.Y) / Raster.Size, 0.0, static_cast<double>(Raster.Up)));
			};
			FLaid Laid;
			Laid.Lines.Left = Column(Low.X - Room);
			Laid.Lines.Low = Row(Low.Y - Room);
			Laid.Lines.Across = FMath::Min(Column(High.X + Room) + 1, Raster.Across) - Laid.Lines.Left;
			Laid.Lines.Up = FMath::Min(Row(High.Y + Room) + 1, Raster.Up) - Laid.Lines.Low;
			Laid.Lines.Values.SetNumZeroed(FMath::Max(Laid.Lines.Across, 0) * FMath::Max(Laid.Lines.Up, 0));

			if (Part.Part.Paint != StageDrawingPaintFlat)
			{
				for (TArray<float>& Colour : Laid.Colours)
				{
					Colour.SetNumZeroed(Laid.Lines.Values.Num());
				}
			}

			return Laid;
		}

		/**
		 * How much of a line's light each edge of a part gives. The two sides of a thin line lie on each other, and are
		 * to give the light of one.
		 */
		double WeightOf(const FSvgPart& Part)
		{
			return Part.Part.Kind == StageDrawingStroke ? LightBeside(0.0) / (LightBeside(0.0) + LightBeside(2.0 * Part.Wide)) : 1.0;
		}

		/**
		 * Lays a part's edges on the field: a surface's edge as a line, a line as its two sides.
		 */
		FLaid LaidOf(const FSvgPart& Part, const FSvgRaster& Raster, FGradientText& Gradient)
		{
			FLaid Laid = RoomFor(Part, Raster);
			const bool bIsStroke = Part.Part.Kind == StageDrawingStroke;
			const double Weight = WeightOf(Part);

			for (const FSvgPiece& Piece : Part.Pieces)
			{
				// Nobody sees the edge between two halves of a surface.
				if (!bIsStroke && Piece.Segment.Side == 0)
				{
					continue;
				}

				const FVector2D From = PointOf(Piece.Segment.From);
				const FVector2D Way = PointOf(Piece.Segment.To) - From;
				const double Long = Way.Size();
				// A dot is as bright as the round of its rim.
				const bool bIsDot = Long < 1e-6;
				const double Length = (bIsDot ? UE_DOUBLE_PI * Part.Wide : Long) / Raster.Size;
				const FVector2D Aside = bIsDot || !bIsStroke ? FVector2D(0.0, 0.0) : Part.Wide / Long * FVector2D(-Way.Y, Way.X);
				const int32 Steps = FMath::Clamp(FMath::CeilToInt32(2.0 * Long / Raster.Size), 1, 4 * (Raster.Across + Raster.Up));

				for (int32 Step = 0; Step < Steps; ++Step)
				{
					const FVector2D At = From + (Step + 0.5) / Steps * Way;
					const float4 Colour = Laid.Colours[0].IsEmpty() ? Part.Part.Colour : Gradient.StageDrawingColourAt(Part.Part, TextOf(At));

					for (int32 Side = 0; Side < (bIsStroke ? 2 : 1); ++Side)
					{
						const FVector2D Edge = At + (Side == 0 ? 1.0 : -1.0) * Aside - Raster.Corner;
						Lay(Laid, FVector2D(Edge.X / Raster.Size, Edge.Y / Raster.Size), static_cast<float>(Weight * Length / Steps), Colour);
					}
				}
			}

			return Laid;
		}

		/**
		 * Gives a texel a part's light, where that is among its brightest.
		 */
		void Offer(FTexel& Texel, const FLit& Lit)
		{
			Texel.Squares += FMath::Square(Lit.Rank);
			FLit Kept = Lit;

			for (FLit& Theirs : Texel.Lit)
			{
				if (Kept.Rank > Theirs.Rank)
				{
					Swap(Kept, Theirs);
				}
			}
		}

		/**
		 * One of a colour's channels as the field has it, 0 to 255.
		 */
		int32 StepsOf(const float Channel)
		{
			return FMath::Clamp(FMath::RoundToInt32(255.0f * Channel), 0, 255);
		}

		/**
		 * What a part's light at a texel is.
		 */
		FLit LitBy(const int32 Part, const float Strength, const float4& Colour)
		{
			const uint32 Packed = static_cast<uint32>(StepsOf(Colour.x) | StepsOf(Colour.y) << 8 | StepsOf(Colour.z) << 16) | static_cast<uint32>(StepsOf(Colour.w)) << 24;
			// A dark part is not to take a bright one's place, but a layer may give it another colour.
			const float Brightness = 0.02f + Colour.w * FMath::Max3(Colour.x, Colour.y, Colour.z);

			return {.Part = Part, .Strength = Strength, .Colour = static_cast<int32>(Packed), .Rank = Strength * Brightness};
		}

		/**
		 * Lights the field with a part.
		 */
		void Light(TArray<FTexel>& Texels, const FSvgRaster& Raster, const FSvgPart& Part, const int32 Index, FGradientText& Gradient)
		{
			const FLaid Laid = LaidOf(Part, Raster, Gradient);
			const FPatch& Lines = Laid.Lines;

			// Its light does not reach the field.
			if (Lines.Values.IsEmpty())
			{
				return;
			}

			TArray<float> Strengths;
			Strengths.SetNumZeroed(Lines.Values.Num());
			TArray<float> Widest;
			TArray<float> Colours[4];

			for (const FBell& Bell : Bells)
			{
				const TArray<float> Shares = SharesOf(Bell, Raster.Size);
				Widest = SpreadOver(Lines, SpreadOver(Lines, Lines.Values, Shares, false), Shares, true);
				// So that a long line's light is the bell's strength at the line.
				const float Strength = static_cast<float>(Bell.Strength / Shares[0]);

				for (int32 Place = 0; Place < Strengths.Num(); ++Place)
				{
					Strengths[Place] += Strength * Widest[Place];
				}

				for (int32 Channel = 0; Channel < 4 && !Laid.Colours[0].IsEmpty(); ++Channel)
				{
					Colours[Channel] = SpreadOver(Lines, SpreadOver(Lines, Laid.Colours[Channel], Shares, false), Shares, true);
				}
			}

			for (int32 Place = 0; Place < Strengths.Num(); ++Place)
			{
				if (Strengths[Place] <= 0.0f)
				{
					continue;
				}

				float4 Colour = Part.Part.Colour;

				if (!Colours[0].IsEmpty())
				{
					const float Whole = FMath::Max(Widest[Place], 1e-9f);
					Colour.x = Colours[0][Place] / Whole;
					Colour.y = Colours[1][Place] / Whole;
					Colour.z = Colours[2][Place] / Whole;
					Colour.w = Colours[3][Place] / Whole;
				}

				const int32 Row = Place / Lines.Across;
				Offer(Texels[(Lines.Low + Row) * Raster.Across + Lines.Left + Place % Lines.Across], LitBy(Index, Strengths[Place], Colour));
			}
		}

		/**
		 * Adds a texel to the field, its parts in the order they are painted in. A part leaves its brightest at a
		 * strength of 0, so that none is seen to go, and those that stay give the light of all.
		 */
		void Keep(TArray<FStageDrawingFieldTexel>& Field, const FTexel& Texel)
		{
			const int32 First = Field.Num();
			const float Least = Texel.Lit[StageDrawingGlowParts].Rank;
			float Kept = 0.0f;

			for (int32 Index = 0; Index < StageDrawingGlowParts; ++Index)
			{
				Kept += FMath::Square(Texel.Lit[Index].Rank - Least);
			}

			// Where all are as bright, each has its share.
			const float Share = FMath::Sqrt(Texel.Squares / (Kept > 0.0f ? Kept : StageDrawingGlowParts * FMath::Max(FMath::Square(Least), 1e-12f)));

			for (int32 Index = 0; Index < StageDrawingGlowParts; ++Index)
			{
				const FLit& Lit = Texel.Lit[Index];
				const float Part = Kept > 0.0f ? (Lit.Rank - Least) / FMath::Max(Lit.Rank, 1e-12f) : 1.0f;
				Field.Add({.Part = Lit.Part, .Strength = Share * Part * Lit.Strength, .Colour = Lit.Colour});

				for (int32 Place = Field.Num() - 1; Place > First && Lit.Part >= 0 && Field[Place - 1].Part > Lit.Part; --Place)
				{
					Swap(Field[Place - 1], Field[Place]);
				}
			}
		}
	}

	void Fill(FSvgDrawing& Drawing, const TConstArrayView<FSvgPart> Parts)
	{
		const FSvgRaster Raster = RasterOf(Drawing.Whole.HalfWidth);
		FGradientText Gradient{.StageDrawingStops = Drawing.Stops};
		TArray<FTexel> Texels;
		Texels.SetNum(Raster.Count());

		for (int32 Part = 0; Part < Parts.Num(); ++Part)
		{
			Light(Texels, Raster, Parts[Part], Part, Gradient);
		}

		Drawing.Field.Reset(StageDrawingGlowParts * Raster.Count());

		for (const FTexel& Texel : Texels)
		{
			Keep(Drawing.Field, Texel);
		}

		Drawing.Whole.FieldCorner = TextOf(Raster.Corner);
		Drawing.Whole.FieldAcross = Raster.Across;
		Drawing.Whole.FieldUp = Raster.Up;
		Drawing.Whole.FieldTexel = static_cast<float>(Raster.Size);
	}
}
