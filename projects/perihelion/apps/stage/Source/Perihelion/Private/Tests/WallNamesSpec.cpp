#include "Misc/AutomationTest.h"

#include "Backdrop.h"
#include "Score.h"
#include "Score/Eclipse.h"
#include "Score/Opening.h"
#include "ScreenAtlas.h"
#include "Screens/LetterOutlines.h"
#include "Screens/WallNames.h"
#include "Stage/OpeningNames.h"
#include "Svg/SvgDrawing.h"
#include "Tests/HeardLog.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The name on the LED wall in the opening: that any name fits the LED wall with every letter of it, in the
 * order it is read, and that the stage's own stands there where there is none.
 */
BEGIN_DEFINE_SPEC(FWallNamesSpec, "Perihelion.WallNames", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

private:
/**
 * The box round some segments of a drawing.
 */
static FBox2D BoxOf(TConstArrayView<Perihelion::ScreenText::FStageDrawingSegment> Segments);

/**
 * The box round one letter of a drawing.
 */
static FBox2D LetterOf(const Perihelion::FSvgDrawing& Drawing, int32 Letter);

/**
 * The lines of one letter of a drawing.
 */
static TArray<Perihelion::ScreenText::FStageDrawingSegment> LinesOf(const Perihelion::FSvgDrawing& Drawing, int32 Letter);

/**
 * The distance between two letters of a drawing where they come closest, pixels of the LED wall.
 */
static double Between(const Perihelion::FSvgDrawing& Drawing, int32 One, int32 Other);

/**
 * The name that was asked for, once a worker has drawn it: `FOpeningNames::Wait` would draw it on this thread.
 */
static TSharedPtr<const Perihelion::FWallName> Drawn(Perihelion::FOpeningNames& Names);

/**
 * Checks that a name's drawing has so many letters and lies in its box, and answers with it.
 */
Perihelion::FSvgDrawing TestName(const FString& Artist, int32 Letters);

/**
 * Checks that two drawings of a name have the same lines in the same box.
 */
void TestAlike(const FString& What, const Perihelion::FSvgDrawing& One, const Perihelion::FSvgDrawing& Other);

END_DEFINE_SPEC(FWallNamesSpec)

FBox2D FWallNamesSpec::BoxOf(const TConstArrayView<Perihelion::ScreenText::FStageDrawingSegment> Segments)
{
	FBox2D Box(ForceInit);

	for (const Perihelion::ScreenText::FStageDrawingSegment& Segment : Segments)
	{
		Box += FVector2D(Segment.From.x, Segment.From.y);
		Box += FVector2D(Segment.To.x, Segment.To.y);
	}

	return Box;
}

FBox2D FWallNamesSpec::LetterOf(const Perihelion::FSvgDrawing& Drawing, const int32 Letter)
{
	return BoxOf(LinesOf(Drawing, Letter));
}

double FWallNamesSpec::Between(const Perihelion::FSvgDrawing& Drawing, const int32 One, const int32 Other)
{
	using namespace Perihelion::ScreenText;

	const double Pixel = 2.0 / (Perihelion::Backdrop::WallHeight * Perihelion::ScreenAtlasLayout::ScreenAtlasTexelsPerMetre);
	double Least = TNumericLimits<double>::Max();

	for (const FStageDrawingSegment& Left : LinesOf(Drawing, One))
	{
		for (const FStageDrawingSegment& Right : LinesOf(Drawing, Other))
		{
			FVector OnLeft;
			FVector OnRight;
			FMath::SegmentDistToSegmentSafe(FVector(Left.From.x, Left.From.y, 0.0), FVector(Left.To.x, Left.To.y, 0.0), FVector(Right.From.x, Right.From.y, 0.0), FVector(Right.To.x, Right.To.y, 0.0), OnLeft, OnRight);
			Least = FMath::Min(Least, FVector::Distance(OnLeft, OnRight));
		}
	}

	return Least / Pixel;
}

TArray<Perihelion::ScreenText::FStageDrawingSegment> FWallNamesSpec::LinesOf(const Perihelion::FSvgDrawing& Drawing, const int32 Letter)
{
	using namespace Perihelion::ScreenText;

	const int32 Part = Drawing.Names[Letter].First;
	TSet<int32> Places;

	for (const FStageDrawingEntry& Entry : Drawing.Entries)
	{
		if (Entry.Part == Part)
		{
			Places.Append(MakeArrayView(Drawing.CellSegments).Mid(Entry.FirstSegment, Entry.NearCount));
		}
	}

	TArray<FStageDrawingSegment> Segments;

	for (const int32 Place : Places)
	{
		Segments.Add(Drawing.Segments[Place]);
	}

	return Segments;
}

TSharedPtr<const Perihelion::FWallName> FWallNamesSpec::Drawn(Perihelion::FOpeningNames& Names)
{
	TSharedPtr<const Perihelion::FWallName> Name = Names.Take();

	for (int32 Look = 0; Look < 2000 && !Name && Names.IsAwaited(); ++Look)
	{
		FPlatformProcess::Sleep(0.005f);
		Name = Names.Take();
	}

	return Name;
}

void FWallNamesSpec::TestAlike(const FString& What, const Perihelion::FSvgDrawing& One, const Perihelion::FSvgDrawing& Other)
{
	if (TestEqual(What + TEXT(": lines"), One.Segments.Num(), Other.Segments.Num()))
	{
		const FBox2D Box = BoxOf(One.Segments);
		const FBox2D Beside = BoxOf(Other.Segments);
		TestTrue(What + TEXT(": the same box"), Box.Min.Equals(Beside.Min, 1e-4) && Box.Max.Equals(Beside.Max, 1e-4));
	}
}

Perihelion::FSvgDrawing FWallNamesSpec::TestName(const FString& Artist, const int32 Letters)
{
	using namespace Perihelion;

	FOpeningNames Names;
	Names.Draw(Artist);
	Names.Wait();
	const TSharedPtr<const FWallName> Name = Names.Take();

	if (!TestTrue(FString::Printf(TEXT("\"%s\" is drawn"), *Artist), Name && Name->Drawing && !Name->Drawing->Segments.IsEmpty()))
	{
		return {};
	}

	const TSharedPtr<const FSvgDrawing>& Drawing = Name->Drawing;
	const FBox2D Box = BoxOf(Drawing->Segments);
	TestEqual(FString::Printf(TEXT("\"%s\": letters"), *Artist), Drawing->Names.Num(), Letters);
	TestTrue(FString::Printf(TEXT("\"%s\" is half %.4f wide, no wider than the wall takes"), *Artist, Name->Half.X), Name->Half.X <= WallNames::WidestShare * WallNames::WallHalfWidth + 1e-3);
	TestTrue(FString::Printf(TEXT("\"%s\" says how large it is"), *Artist), (0.5 * Box.GetSize()).Equals(Name->Half, 0.005));
	// Seen from the floor, the performer's head and his decks reach this far up the wall.
	constexpr double BoothTop = -0.7;
	TestTrue(FString::Printf(TEXT("\"%s\" stands clear of the booth, its foot at %.3f"), *Artist, Box.Min.Y), Box.Min.Y > BoothTop + 0.1);
	TestEqual(FString::Printf(TEXT("\"%s\" stands in the middle across"), *Artist), Box.GetCenter().X, 0.0, 0.005);

	return *Drawing;
}

void FWallNamesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("sets a name in capitals, a letter each from left to right"), [this]() {
		const FSvgDrawing Drawing = TestName(TEXT("Ada Lovelace"), 11);

		for (int32 Letter = 1; Letter < Drawing.Names.Num() && Letter < 3; ++Letter)
		{
			TestTrue(FString::Printf(TEXT("Letter %d stands right of the one before"), Letter), LetterOf(Drawing, Letter).GetCenter().X > LetterOf(Drawing, Letter - 1).GetCenter().X);
		}

		TestAlike(TEXT("Beside the name in capitals"), Drawing, TestName(TEXT("ADA LOVELACE"), 11));
		TestAlike(TEXT("With umlauts"), TestName(TEXT("Jürgen Größe"), 12), TestName(TEXT("JÜRGEN GRÖSSE"), 12));
		TestAlike(TEXT("In Cyrillic"), TestName(TEXT("Бьянка"), 6), TestName(TEXT("БЬЯНКА"), 6));
	});

	It(TEXT("shows the stage's own name where there is none, or nothing but white space, or no letter it can set"), [this]() {
		const FSvgDrawing Own = TestName(WallNames::StagesOwn, 10);

		AddExpectedMessagePlain(TEXT("no typeface"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);

		for (const TCHAR* const None : {TEXT(""), TEXT(" \t\n "), TEXT("\u200d\u3164"), TEXT("\U0001F680\U0001F525")})
		{
			TestEqual(FString::Printf(TEXT("\"%s\": lines"), None), TestName(None, 10).Segments.Num(), Own.Segments.Num());
		}
	});

	It(TEXT("sets a name in another script, as it reads"), [this]() {
		TestName(TEXT("Бьянка"), 6);
		TestName(TEXT("Σωκράτης"), 8);
		TestName(TEXT("初音ミク"), 4);
		TestName(TEXT("방탄소년단"), 5);
		TestName(TEXT("เพลง"), 4);

		const FSvgDrawing Arabic = TestName(TEXT("فيروز"), 5);

		if (Arabic.Names.Num() == 5)
		{
			TestTrue(TEXT("The first letter read stands at the right"), LetterOf(Arabic, 0).GetCenter().X > LetterOf(Arabic, 4).GetCenter().X);
		}
	});

	It(TEXT("sets a name of several scripts, and leaves out what it has no letter for"), [this]() {
		TestName(TEXT("DJ 初音 & Σωκράτης"), 13);

		AddExpectedMessagePlain(TEXT("no typeface"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);
		TestName(TEXT("Rocket \U0001F680 Man"), 9);
	});

	It(TEXT("keeps a letter and its marks together"), [this]() {
		TestName(TEXT("Bjo\u0308rk"), 5);
	});

	It(TEXT("sets a name whose letters are written in pieces as the same name in whole letters"), [this]() {
		/**
		 * Checks that a name in pieces, as a file's name on the Mac is copied, comes out as the one that is typed.
		 */
		const auto TestPieces = [this](const TCHAR* const Pieces, const TCHAR* const Whole, const int32 Letters) {
			TestAlike(FString::Printf(TEXT("\"%s\""), Whole), TestName(Pieces, Letters), TestName(Whole, Letters));
		};

		TestPieces(TEXT("Beyonce\u0301"), TEXT("Beyonc\u00e9"), 7);
		TestPieces(TEXT("Bjo\u0308rk"), TEXT("Bj\u00f6rk"), 5);
		// Latin with a mark on a mark, a cedilla, an ogonek and a horn, Greek, Cyrillic and kana.
		TestPieces(TEXT("Thie\u0302\u0301u"), TEXT("Thi\u1ebfu"), 5);
		TestPieces(TEXT("c\u0327a\u0328o\u031b"), TEXT("\u00e7\u0105\u01a1"), 3);
		TestPieces(TEXT("\u03b1\u0301\u03b9\u0308\u0301"), TEXT("\u03ac\u0390"), 2);
		TestPieces(TEXT("\u0438\u0306\u0456\u0308"), TEXT("\u0439\u0457"), 2);
		TestPieces(TEXT("\u304b\u3099\u30cf\u309a"), TEXT("\u304c\u30d1"), 2);
		// Two syllables as their consonants and vowels.
		TestPieces(TEXT("\u1107\u1161\u11bc\u1110\u1161\u11ab"), TEXT("\ubc29\ud0c4"), 2);
	});

	It(TEXT("keeps a letter whose choice of a variant, joiner or mark of direction its typeface does not serve"), [this]() {
		const FSvgDrawing Kanji = TestName(TEXT("\u8fbb\u9326"), 2);

		// The selectors of a kanji's form, of a sign's and of a Mongolian letter's, a joiner, a mark of direction, a
		// soft hyphen, a Hangul filler and a tag: a family of Unicode's each.
		for (const UTF32CHAR Nothing : {U'\U000e0100', U'\U000e01ef', U'\ufe00', U'\ufe0f', U'\u180b', U'\u180d', U'\u200d', U'\u200e', U'\u2066', U'\u00ad', U'\u034f', U'\u3164', U'\U000e0041'})
		{
			const FUTF32ToTCHAR Written(&Nothing, 1);
			TestAlike(FString::Printf(TEXT("With U+%04X"), static_cast<uint32>(Nothing)), TestName(TEXT("\u8fbb") + FString(Written.Length(), Written.Get()) + TEXT("\u9326"), 2), Kanji);
		}
	});

	It(TEXT("sets a letter, however few there are, no larger than in a name of one short word"), [this]() {
		const FSvgDrawing Reference = TestName(TEXT("Kai"), 3);
		const FSvgDrawing Letter = TestName(TEXT("K"), 1);

		if (Reference.Names.Num() == 3 && Letter.Names.Num() == 1)
		{
			const double Height = LetterOf(Reference, 0).GetSize().Y;
			TestEqual(TEXT("A K alone as high as the reference's"), LetterOf(Letter, 0).GetSize().Y, Height, 0.01);

			for (const TCHAR* const Sign : {TEXT("."), TEXT("-")})
			{
				const FVector2D Size = BoxOf(TestName(Sign, 1).Segments).GetSize();
				TestTrue(FString::Printf(TEXT("\"%s\" is %.3f by %.3f beside a K of %.3f"), Sign, Size.X, Size.Y, Height), Size.X < 0.6 * Height && Size.Y < 0.3 * Height);
			}
		}
	});

	It(TEXT("sets a name of one or two words on one line, right across the wall"), [this]() {
		for (const TCHAR* const Name : {TEXT("Vyrmathrax"), TEXT("Nova Kestrel"), WallNames::StagesOwn})
		{
			const FSvgDrawing Drawing = TestName(Name, FString(Name).Replace(TEXT(" "), TEXT("")).Len());
			const FVector2D Size = BoxOf(Drawing.Segments).GetSize();
			TestEqual(FString::Printf(TEXT("\"%s\": half its width"), Name), 0.5 * Size.X, WallNames::WidestShare * WallNames::WallHalfWidth, 0.005);
			TestTrue(FString::Printf(TEXT("\"%s\" is %.3f high"), Name, Size.Y), Size.Y < 0.5);
		}
	});

	It(TEXT("keeps two pixels of the wall clear between any two letters, and over one in the longest names"), [this]() {
		const FString Longest = FString(TEXT("Travatar Yvyra Lyra Xaxa Ataraxia Avatara Vyrmathrax Altavyra Tyra Kakava Rax Atlatl Wawa Vaya Taxa Yaya Avarax Lava")).Left(WallNames::Longest);

		for (const FString& Artist : {FString(TEXT("Vyrmathrax")), FString(TEXT("Altavyra")), FString(TEXT("Ävä Tyra")), FString(TEXT("Atlatl Taxa")), FString(TEXT("Аута Тара")), FString(TEXT("Ѵѵѡ Ѧѧ")), Longest})
		{
			const FSvgDrawing Drawing = TestName(Artist, FString(Artist).Replace(TEXT(" "), TEXT("")).Len());
			const double Clear = Artist == Longest ? 1.2 : 2.0;

			for (int32 Letter = 1; Letter < Drawing.Names.Num(); ++Letter)
			{
				const double Pixels = Between(Drawing, Letter - 1, Letter);

				if (Pixels < Clear)
				{
					AddError(FString::Printf(TEXT("\"%s\": letters %d and %d stand %.2f pixels apart"), *Artist, Letter - 1, Letter, Pixels));
				}
			}
		}
	});

	It(TEXT("fits the longest names there may be, over several lines or of one word"), [this]() {
		const FString Words = FString(TEXT("The Extraordinarily Long Travelling Orchestra of Upper Bavaria and Its Many Friends from the Mountains of the North Sea")).Left(WallNames::Longest);
		int32 Letters = 0;

		for (const TCHAR Character : Words)
		{
			Letters += FChar::IsWhitespace(Character) ? 0 : 1;
		}

		TestName(Words, Letters);
		const FSvgDrawing Word = TestName(FString::ChrN(WallNames::Longest, TEXT('W')), WallNames::Longest);

		if (!Word.Names.IsEmpty())
		{
			TestTrue(TEXT("A letter of the longest word is no speck"), LetterOf(Word, 0).GetSize().X > 0.09);
		}

		const FString Densest = FString::ChrN(WallNames::Longest, TEXT('\u9b31'));
		TestName(Densest, WallNames::Longest);

		const WallNames::FNameTypefaces Typefaces;
		const std::atomic<bool> bIsGivenUp = false;

		for (const FString& Name : {Densest, Words})
		{
			const double Start = FPlatformTime::Seconds();
			WallNames::NameOf(Name, Typefaces, bIsGivenUp);
			const double Took = FPlatformTime::Seconds() - Start;
			AddInfo(FString::Printf(TEXT("\"%s\" took %.3f s"), *Name.Left(12), Took));
			TestTrue(FString::Printf(TEXT("\"%s\" takes %.3f s, long before it is due"), *Name.Left(12), Took), Took < 0.2 * Opening::NameBeat * 60.0 / Score::Tempo);
		}
	});

	It(TEXT("has the stage's own name at once, and draws an artist's on a worker's thread and hands it out once"), [this]() {
		const FHeardLog Log;
		FOpeningNames Names;
		TestTrue(TEXT("The stage's own, of ten letters"), Names.Own() && Names.Own()->Drawing->Names.Num() == 10);
		TestFalse(TEXT("One is awaited at first"), Names.IsAwaited());

		Names.Draw(TEXT("Ada"));
		TestTrue(TEXT("One is awaited"), Names.IsAwaited());
		const TSharedPtr<const FWallName> Ada = Drawn(Names);
		TestTrue(TEXT("Ada, of three letters"), Ada && Ada->Drawing->Names.Num() == 3);
		const TArray<uint32> Threads = Log.ThreadsOf(TEXT("of 3 letters"));
		TestTrue(TEXT("Drawn once, and not by the game's thread"), Threads.Num() == 1 && Threads[0] != GGameThreadId);
		TestFalse(TEXT("One is awaited still"), Names.IsAwaited());
		TestFalse(TEXT("It is there again"), Names.Take().IsValid());

		Names.Draw({});
		TestTrue(TEXT("The stage's own where there is no artist"), Drawn(Names) == Names.Own());
	});

	It(TEXT("leaves off drawing a name that is given up, or that another takes the place of"), [this]() {
		const FHeardLog Log;
		const FString Dense = FString::ChrN(WallNames::Longest, TEXT('\u9b31'));
		FOpeningNames Names;
		Names.Draw(Dense);
		TestTrue(TEXT("A dense name, of 120 letters"), Drawn(Names).IsValid() && Log.ThreadsOf(TEXT("of 120 letters")).Num() == 1);

		Names.Draw(Dense);
		Names.GiveUp();
		TestFalse(TEXT("One is awaited that was given up"), Names.IsAwaited());
		Names.Draw(Dense);
		Names.Draw(TEXT("Ada"));
		const TSharedPtr<const FWallName> Ada = Drawn(Names);
		TestTrue(TEXT("The last one asked for, of three letters"), Ada && Ada->Drawing->Names.Num() == 3);
		TestEqual(TEXT("Dense names drawn to their end"), Log.ThreadsOf(TEXT("of 120 letters")).Num(), 1);
	});
}

#endif
