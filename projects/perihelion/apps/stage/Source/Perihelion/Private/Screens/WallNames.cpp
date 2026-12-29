#include "Screens/WallNames.h"

#include "Algo/Reverse.h"
#include "Internationalization/BreakIterator.h"
#include "Internationalization/IBreakIterator.h"
#include "Internationalization/Text.h"
#include "Logging/StructuredLog.h"

#include "Score/Eclipse.h"
#include "Screens/LetterOutlines.h"
#include "Screens/WrittenText.h"
#include "Stage/StageLog.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgDrawing.h"
#include "Typefaces.h"

namespace Perihelion::WallNames
{
	namespace
	{
		/**
		 * From one line's foot to the next one's, ems, as the lines are chosen: capitals and the gap between two lines.
		 */
		constexpr double LineHeight = 1.05;

		/**
		 * The gap between the letters of one line and those of the next where they come closest, ems.
		 */
		constexpr double LineGap = 0.18;

		/**
		 * The height of one line's letters, ems, as the lines are chosen.
		 */
		constexpr double LetterHeight = 0.9;

		/**
		 * The most lines a name is broken into.
		 */
		constexpr int32 MostLines = 8;

		/**
		 * How much larger a name must come out for one more line.
		 */
		constexpr double WorthALine = 1.1;

		/**
		 * The smallest em, in half the wall's height, at which a name keeps its words whole. One that would come out
		 * smaller is broken wherever its script may, and failing that inside its words.
		 */
		constexpr double SmallestEm = 0.2;

		/**
		 * The em a name is set in at least while a wider ring gives it the room.
		 */
		constexpr double GoodEm = 0.36;

		/**
		 * The steps a curve is measured in.
		 */
		constexpr int32 MeasuredSteps = 16;

		/**
		 * How far apart the points of its letters stand, ems, each time a name is drawn coarser.
		 */
		constexpr double CoarserSteps[] = {0.0, 0.02, 0.04, 0.08};

		/**
		 * Where a name may be broken, the first the best.
		 */
		enum class EBreaks : uint8
		{
			/**
			 * Between words that stand apart.
			 */
			Words,

			/**
			 * Wherever its script lets a line end.
			 */
			Script,

			/**
			 * Between any two letters.
			 */
			Letters
		};

		/**
		 * A character of the name as its reader counts it, its marks included.
		 */
		struct FLetter
		{
			/**
			 * Where in the text it begins.
			 */
			int32 Index = 0;

			/**
			 * How many characters it is written with.
			 */
			int32 Length = 0;

			/**
			 * The typeface that sets it, a place in `Typefaces::All`.
			 */
			int32 Typeface = 0;

			/**
			 * Its script, of a letter that goes with any the one before it.
			 */
			uint32 Script = 0;
		};

		/**
		 * A stretch of the text that stays on one line.
		 */
		struct FPiece
		{
			/**
			 * Where in the text it begins.
			 */
			int32 Start = 0;

			/**
			 * Where it ends, the white space after it left out.
			 */
			int32 End = 0;

			/**
			 * How wide it is, ems.
			 */
			double Width = 0.0;

			/**
			 * How much white space stands before it where it does not begin a line, ems.
			 */
			double Before = 0.0;
		};

		/**
		 * Some lines of a name, each from its first piece's start to its last one's end, and the em they come out at.
		 */
		struct FLines
		{
			/**
			 * The lines.
			 */
			TArray<FPiece> Lines;

			/**
			 * The em, in half the wall's height.
			 */
			double Em = 0.0;
		};

		/**
		 * The letters of a text, one after another.
		 */
		TArray<FStringView> LettersOf(const FString& Text)
		{
			TArray<FStringView> Letters;
			const TSharedRef<IBreakIterator> Bounds = FBreakIterator::CreateCharacterBoundaryIterator();
			Bounds->SetString(FString(Text));
			int32 From = Bounds->ResetToBeginning();

			for (int32 To = Bounds->MoveToNext(); To != INDEX_NONE; To = Bounds->MoveToNext())
			{
				Letters.Add(FStringView(Text).Mid(From, To - From));
				From = To;
			}

			return Letters;
		}

		/**
		 * The box round the letters' own ink.
		 */
		FBox2D InkOf(const TConstArrayView<FLetterOutline> Letters)
		{
			FBox2D Ink(ForceInit);

			for (const FLetterOutline& Letter : Letters)
			{
				for (const FSvgContour& Contour : Letter.Contours)
				{
					FVector2D From = Contour.Start;
					Ink += From;

					for (const FSvgCurve& Curve : Contour.Curves)
					{
						for (int32 Step = 1; Step <= (Curve.bIsStraight ? 1 : MeasuredSteps); ++Step)
						{
							const double Along = Curve.bIsStraight ? 1.0 : static_cast<double>(Step) / MeasuredSteps;
							const double Left = 1.0 - Along;
							Ink += Left * Left * Left * From + 3.0 * Left * Left * Along * Curve.First + 3.0 * Left * Along * Along * Curve.Second + Along * Along * Along * Curve.End;
						}

						From = Curve.End;
					}
				}
			}

			return Ink;
		}

		/**
		 * The em of a name that reaches so far from its middle and is half so high, both in ems: as large as the
		 * eclipse's own ring takes, up to `LargestEm`, and where that is small, as a wider ring does.
		 */
		double EmOf(const double Reach, const double HalfHeight)
		{
			const double InOwnRing = InsideRing * Eclipse::RingRadius / Reach;
			const double InWidestRing = WidestReach / Reach;

			return FMath::Min3(FMath::Clamp(GoodEm, InOwnRing, FMath::Max(InOwnRing, InWidestRing)), MostHalfHeight / HalfHeight, LargestEm);
		}

		/**
		 * The setting of a name: which typeface has which letter, and how wide and where each stands.
		 */
		class FSetting
		{
		public:
			/**
			 * A setting in some typefaces, which must outlive it.
			 */
			explicit FSetting(const FNameTypefaces& InTypefaces) : Typefaces(InTypefaces)
			{
			}

			/**
			 * The name in its composed form, with one space for each stretch of white
			 * space, and without the letters no typeface has, which the log counts.
			 */
			FString Settable(const FStringView Name) const
			{
				const FString Written = WrittenText::Composed(Name);
				FString Kept;
				TArray<FString> Missing;

				for (const FStringView Letter : LettersOf(Written))
				{
					if (WrittenText::IsGap(CodeOf(Letter)))
					{
						Kept += TEXT(" ");
					}
					else if (Typefaces.Of(Letter))
					{
						Kept += Letter;
					}
					else
					{
						Missing.Add(FString::Printf(TEXT("U+%04X"), CodeOf(Letter)));
					}
				}

				if (!Missing.IsEmpty())
				{
					UE_LOGFMT(LogPerihelionStage, Warning, "The name on the wall leaves out {Count} letters that no typeface has: {Letters}.", Missing.Num(), FString::Join(Missing, TEXT(", ")));
				}

				TArray<FString> Words;
				Kept.ParseIntoArrayWS(Words);

				return FString::Join(Words, TEXT(" "));
			}

			/**
			 * The outlines of the letters of a text that `Settable` gave, each
			 * where it stands, in ems from the middle of the first line's foot.
			 */
			TArray<FLetterOutline> Set(const FString& Given)
			{
				Read(Given);
				FLines Best = Broken(EBreaks::Words);

				for (const EBreaks Breaks : {EBreaks::Script, EBreaks::Letters})
				{
					if (Best.Em >= SmallestEm)
					{
						break;
					}

					if (FLines Other = Broken(Breaks); Other.Em > Best.Em * WorthALine)
					{
						Best = MoveTemp(Other);
					}
				}

				TArray<TArray<FLetterOutline>> Lines;
				double Pitch = 0.0;
				double Foot = 0.0;

				for (const FPiece& Line : Best.Lines)
				{
					TArray<FLetterOutline>& Placed = Lines.AddDefaulted_GetRef();
					const double Width = Lay(Placed, Line.Start, Line.End);
					const FBox2D Ink = InkOf(Placed);

					if (Lines.Num() > 1)
					{
						// As close as the two lines that come closest allow, and every line as far from the next.
						Pitch = FMath::Max(Pitch, LineGap - Foot + Ink.Max.Y);
					}

					Foot = Ink.Min.Y;

					for (FLetterOutline& Outline : Placed)
					{
						Move(Outline, FVector2D(-0.5 * Width, 0.0));
					}
				}

				TArray<FLetterOutline> Laid;

				for (int32 Line = 0; Line < Lines.Num(); ++Line)
				{
					for (FLetterOutline& Outline : Lines[Line])
					{
						Move(Outline, FVector2D(0.0, -Pitch * Line));
						Laid.Add(MoveTemp(Outline));
					}
				}

				return Laid;
			}

		private:
			/**
			 * The number of a letter's first character.
			 */
			static uint32 CodeOf(const FStringView Letter)
			{
				const uint32 First = Letter[0];

				return First >= 0xD800 && First < 0xDC00 && Letter.Len() > 1 ? 0x10000 + ((First - 0xD800) << 10) + (static_cast<uint32>(Letter[1]) - 0xDC00) : First;
			}

			/**
			 * Moves a letter, ems.
			 */
			static void Move(FLetterOutline& Outline, const FVector2D& By)
			{
				for (FSvgContour& Contour : Outline.Contours)
				{
					Contour.Start += By;

					for (FSvgCurve& Curve : Contour.Curves)
					{
						Curve.First += By;
						Curve.Second += By;
						Curve.End += By;
					}
				}
			}

			/**
			 * Takes up a text: its letters with their typefaces and scripts.
			 */
			void Read(const FString& Given)
			{
				Text = Given;
				Letters.Reset();
				uint32 Script = 0;

				for (const FStringView Letter : LettersOf(Text))
				{
					const uint32 Own = FLetterOutlines::ScriptOf(Letter);
					Script = Own != 0 ? Own : Script;
					Letters.Add({.Index = static_cast<int32>(Letter.GetData() - *Text), .Length = Letter.Len(), .Typeface = Typefaces.Of(Letter).Get(0), .Script = Script});
				}

				Base = TextBiDi::ComputeBaseDirection(Text);
			}

			/**
			 * Lays a stretch of the text out from 0, ems, in the order it is seen, and gives its width.
			 */
			double Lay(TArray<FLetterOutline>& Placed, const int32 Start, const int32 End) const
			{
				TArray<TextBiDi::FTextDirectionInfo> Directions;
				TextBiDi::ComputeTextDirection(*Text, Start, End - Start, Base, Directions);
				double Place = 0.0;

				for (const TextBiDi::FTextDirectionInfo& Direction : Directions)
				{
					const bool bIsRightToLeft = Direction.TextDirection == TextBiDi::ETextDirection::RightToLeft;
					TArray<FLetterRun> Runs;
					const FLetter* Before = nullptr;

					for (const FLetter& Letter : Letters)
					{
						if (Letter.Index < Direction.StartIndex || Letter.Index >= Direction.StartIndex + Direction.Length)
						{
							continue;
						}

						if (!Before || Before->Typeface != Letter.Typeface || Before->Script != Letter.Script)
						{
							Runs.Add({.Index = Letter.Index, .bIsRightToLeft = bIsRightToLeft});
						}

						Runs.Last().Length += Letter.Length;
						Before = &Letter;
					}

					if (bIsRightToLeft)
					{
						Algo::Reverse(Runs);
					}

					for (const FLetterRun& Run : Runs)
					{
						const FLetter* const First = Letters.FindByPredicate([&Run](const FLetter& Letter) {
							return Letter.Index == Run.Index;
						});
						Place = Typefaces.At(First->Typeface).Append(Placed, Text, Run, Place);
					}
				}

				return Place;
			}

			/**
			 * How wide a stretch of the text is, ems.
			 */
			double WidthOf(const int32 Start, const int32 End) const
			{
				TArray<FLetterOutline> Placed;

				return End > Start ? Lay(Placed, Start, End) : 0.0;
			}

			/**
			 * The pieces the text falls into where it may be broken so.
			 */
			TArray<FPiece> PiecesOf(const EBreaks Breaks) const
			{
				TSet<int32> Bounds;

				if (Breaks == EBreaks::Script)
				{
					const TSharedRef<IBreakIterator> Ends = FBreakIterator::CreateLineBreakIterator();
					Ends->SetString(FString(Text));
					Ends->ResetToBeginning();

					for (int32 At = Ends->MoveToNext(); At != INDEX_NONE; At = Ends->MoveToNext())
					{
						Bounds.Add(At);
					}
				}

				TArray<FPiece> Pieces;
				bool bIsAfterSpace = true;

				for (const FLetter& Letter : Letters)
				{
					if (FChar::IsWhitespace(Text[Letter.Index]))
					{
						bIsAfterSpace = true;
						continue;
					}

					if (bIsAfterSpace || Breaks == EBreaks::Letters || Bounds.Contains(Letter.Index))
					{
						const double Space = bIsAfterSpace && !Pieces.IsEmpty() ? WidthOf(Pieces.Last().End, Letter.Index) : 0.0;
						Pieces.Add({.Start = Letter.Index, .Before = Space});
						bIsAfterSpace = false;
					}

					Pieces.Last().End = Letter.Index + Letter.Length;
				}

				for (FPiece& Piece : Pieces)
				{
					Piece.Width = WidthOf(Piece.Start, Piece.End);
				}

				return Pieces;
			}

			/**
			 * The pieces on as many lines as they fill, none wider than so many ems unless one piece is.
			 */
			static TArray<FPiece> Filled(const TConstArrayView<FPiece> Pieces, const double Widest)
			{
				TArray<FPiece> Lines;

				for (const FPiece& Piece : Pieces)
				{
					if (Lines.IsEmpty() || Lines.Last().Width + Piece.Before + Piece.Width > Widest)
					{
						Lines.Add(Piece);
						continue;
					}

					Lines.Last().End = Piece.End;
					Lines.Last().Width += Piece.Before + Piece.Width;
				}

				return Lines;
			}

			/**
			 * The text on the number of lines it comes out largest on,
			 * each as wide as the others as near as its pieces allow.
			 */
			FLines Broken(const EBreaks Breaks) const
			{
				const TArray<FPiece> Pieces = PiecesOf(Breaks);
				double Widest = 0.0;
				double Whole = 0.0;

				for (const FPiece& Piece : Pieces)
				{
					Widest = FMath::Max(Widest, Piece.Width);
					Whole += Piece.Before + Piece.Width;
				}

				FLines Best;

				for (int32 Count = 1; Count <= FMath::Min(MostLines, Pieces.Num()); ++Count)
				{
					double Low = Widest;
					double High = Whole + UE_KINDA_SMALL_NUMBER;

					// Halving finds the narrowest measure that still takes no more lines.
					for (int32 Round = 0; Round < 24; ++Round)
					{
						const double Middle = 0.5 * (Low + High);
						const bool bIsEnough = Filled(Pieces, Middle).Num() <= Count;
						High = bIsEnough ? Middle : High;
						Low = bIsEnough ? Low : Middle;
					}

					TArray<FPiece> Lines = Filled(Pieces, High);
					double Width = 0.0;

					for (const FPiece& Line : Lines)
					{
						Width = FMath::Max(Width, Line.Width);
					}

					const double HalfHeight = 0.5 * (LineHeight * (Lines.Num() - 1) + LetterHeight);

					if (const double Em = EmOf(FVector2D(0.5 * Width, HalfHeight).Size(), HalfHeight); Em > Best.Em * (Best.Lines.IsEmpty() ? 1.0 : WorthALine))
					{
						Best = {.Lines = MoveTemp(Lines), .Em = Em};
					}
				}

				return Best;
			}

			/**
			 * The typefaces it sets the name in.
			 */
			const FNameTypefaces& Typefaces;

			/**
			 * The text being set.
			 */
			FString Text;

			/**
			 * Its letters.
			 */
			TArray<FLetter> Letters;

			/**
			 * The way its first letter with one is read, which the lines run.
			 */
			TextBiDi::ETextDirection Base = TextBiDi::ETextDirection::LeftToRight;
		};

		/**
		 * A path as straight lines between those of its points that stand at least so far apart, ems.
		 */
		FSvgContour Coarse(const FSvgContour& Contour, const double Apart)
		{
			FSvgContour Lines{.Start = Contour.Start, .bIsClosed = true};
			FVector2D From = Contour.Start;

			for (const FSvgCurve& Curve : Contour.Curves)
			{
				if (FVector2D::Distance(From, Curve.End) >= Apart)
				{
					Lines.Curves.Add({.First = From, .Second = Curve.End, .End = Curve.End, .bIsStraight = true});
					From = Curve.End;
				}
			}

			return Lines;
		}

		/**
		 * A drawing of letters about its middle, as large as the ring takes, a named element for each in the order they
		 * are read. Letters of more curves than a drawing holds, as a name of a hundred dense ones has, are drawn
		 * coarser until they fit: so many are so small that a point moves by an LED or two.
		 */
		TSharedPtr<const FSvgDrawing> DrawingOf(TArray<FLetterOutline> Letters, const std::atomic<bool>& bIsGivenUp)
		{
			/**
			 * Makes what is drawn of the letters as they are now, each time with the whole of what a drawing may take.
			 */
			const auto Build = [&bIsGivenUp](const FSvgPicture& Picture) {
				FSvgWork Work(&bIsGivenUp);

				return SvgBuild::DrawingOf(Picture, Work);
			};

			Letters.RemoveAll([](const FLetterOutline& Letter) {
				return Letter.Contours.IsEmpty();
			});
			Letters.StableSort([](const FLetterOutline& One, const FLetterOutline& Other) {
				return One.Index < Other.Index;
			});

			if (Letters.IsEmpty())
			{
				return nullptr;
			}

			const FBox2D Ink = InkOf(Letters);
			double Reach = 0.0;

			for (const FLetterOutline& Letter : Letters)
			{
				const FBox2D Own = InkOf({Letter}).ShiftBy(-Ink.GetCenter());
				Reach = FMath::Max(Reach, FVector2D::Max(Own.Min.GetAbs(), Own.Max.GetAbs()).Size());
			}

			const double Em = EmOf(Reach, 0.5 * Ink.GetSize().Y);
			const FSvgMatrix Matrix{.Across = FVector2D(Em, 0.0), .Along = FVector2D(0.0, Em), .Origin = -Em * Ink.GetCenter()};
			FSvgPicture Picture{.HalfWidth = WallHalfWidth};

			for (FLetterOutline& Letter : Letters)
			{
				Picture.Names.Add({.Id = FString::FromInt(Letter.Index), .First = Picture.Shapes.Num(), .Count = 1});
				FSvgShape& Shape = Picture.Shapes.AddDefaulted_GetRef();
				Shape.Contours = MoveTemp(Letter.Contours);
				Shape.Matrix = Matrix;
				Shape.Fill.Kind = ESvgPaint::Flat;
			}

			TValueOrError<FSvgDrawing, FSvgRefusal> Drawing = Build(Picture);

			for (const double Apart : CoarserSteps)
			{
				if (!Drawing.HasError() || bIsGivenUp)
				{
					break;
				}

				for (FSvgShape& Shape : Picture.Shapes)
				{
					for (FSvgContour& Contour : Shape.Contours)
					{
						Contour = Coarse(Contour, Apart);
					}
				}

				Drawing = Build(Picture);
			}

			if (bIsGivenUp)
			{
				return nullptr;
			}

			if (Drawing.HasError())
			{
				UE_LOGFMT(LogPerihelionStage, Warning, "The name on the wall cannot be drawn: {Reason}", Drawing.GetError().Message());

				return nullptr;
			}

			return MakeShared<FSvgDrawing>(Drawing.StealValue());
		}

		/**
		 * The radius of the ring that stands round a name's drawing (`FWallName::Ring`), by how far its letters reach.
		 */
		double RingRound(const FSvgDrawing& Name)
		{
			double Reach = 0.0;

			for (const ScreenText::FStageDrawingSegment& Segment : Name.Segments)
			{
				Reach = FMath::Max3(Reach, FVector2D(Segment.From.x, Segment.From.y).Size(), FVector2D(Segment.To.x, Segment.To.y).Size());
			}

			return FMath::GetMappedRangeValueClamped(FVector2D(InsideRing * Eclipse::RingRadius, WidestReach), FVector2D(Eclipse::RingRadius, WidestRing), Reach);
		}
	}

	TOptional<FString> WhyNoName(const FStringView Text)
	{
		const FString Name = WrittenText::Composed(Text);

		if (Name.IsEmpty() || Name.Len() > Longest)
		{
			return FString::Printf(TEXT(" holds %d characters; it takes 1 to %d."), Name.Len(), Longest);
		}

		if (WrittenText::IsBlank(Name))
		{
			return FString(TEXT(" holds nothing to see, only white space or characters that show nothing by themselves."));
		}

		return {};
	}

	FNameTypefaces::FNameTypefaces()
	{
		for (const Typefaces::FTypeface& Typeface : Typefaces::All)
		{
			Outlines.Add(MakeUnique<FLetterOutlines>(Typeface.Name));
		}
	}

	FNameTypefaces::~FNameTypefaces() = default;

	TOptional<int32> FNameTypefaces::Of(const FStringView Letter) const
	{
		const int32 Place = Outlines.IndexOfByPredicate([Letter](const TUniquePtr<FLetterOutlines>& Typeface) {
			return Typeface->Has(Letter);
		});

		return Place != INDEX_NONE ? Place : TOptional<int32>();
	}

	const FLetterOutlines& FNameTypefaces::At(const int32 Place) const
	{
		return *Outlines[Place];
	}

	TSharedPtr<const FWallName> NameOf(const FStringView Artist, const FNameTypefaces& Typefaces, const std::atomic<bool>& bIsGivenUp)
	{
		FSetting Setting(Typefaces);
		const FString Name = Setting.Settable(Artist);

		if (Name.IsEmpty() || bIsGivenUp)
		{
			return nullptr;
		}

		const TSharedPtr<const FSvgDrawing> Drawing = DrawingOf(Setting.Set(Name), bIsGivenUp);

		return Drawing ? MakeShared<FWallName>(FWallName{.Drawing = Drawing, .Ring = RingRound(*Drawing)}) : TSharedPtr<const FWallName>();
	}
}
