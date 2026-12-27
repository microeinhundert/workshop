#include "Misc/AutomationTest.h"

#include "Score/Eclipse.h"
#include "Screens/WallNames.h"
#include "Svg/SvgDrawing.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The name on the LED wall in the opening: that any name fits the ring of the eclipse with every letter of it, in the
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
 * Checks that a name's drawing has so many letters and lies in its box, and answers with it.
 */
Perihelion::FSvgDrawing TestName(const FString& Artist, int32 Letters);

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

	return BoxOf(Segments);
}

Perihelion::FSvgDrawing FWallNamesSpec::TestName(const FString& Artist, const int32 Letters)
{
	using namespace Perihelion;

	const TSharedPtr<const FSvgDrawing> Drawing = WallNames::DrawingOf(Artist);

	if (!TestTrue(FString::Printf(TEXT("\"%s\" is drawn"), *Artist), Drawing.IsValid() && !Drawing->Segments.IsEmpty()))
	{
		return {};
	}

	const FBox2D Box = BoxOf(Drawing->Segments);
	TestEqual(FString::Printf(TEXT("\"%s\": letters"), *Artist), Drawing->Names.Num(), Letters);
	const double Ring = WallNames::RingRound(*Drawing);
	TestTrue(FString::Printf(TEXT("The ring round \"%s\", %.3f, has its sides on the wall"), *Artist, Ring), Ring >= Eclipse::RingRadius && Ring <= WallNames::WidestRing + 0.001);
	double Farthest = 0.0;

	for (const ScreenText::FStageDrawingSegment& Segment : Drawing->Segments)
	{
		Farthest = FMath::Max(Farthest, FVector2D(Segment.From.x, Segment.From.y).Size());
	}

	TestTrue(FString::Printf(TEXT("\"%s\" stands inside its ring, as far out as %.3f"), *Artist, Farthest), Farthest < 0.92 * Ring);
	// Seen from the floor, the performer's head and his decks reach this far up the wall.
	constexpr double BoothTop = -0.7;
	const double Foot = Eclipse::Star.Y + Box.Min.Y;
	TestTrue(FString::Printf(TEXT("\"%s\" stands clear of the booth, its foot at %.3f"), *Artist, Foot), Foot > BoothTop + 0.1);
	TestEqual(FString::Printf(TEXT("\"%s\" stands in the middle across"), *Artist), Box.GetCenter().X, 0.0, 0.005);

	return *Drawing;
}

void FWallNamesSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("sets a name as it is written, a letter each from left to right"), [this]() {
		const FSvgDrawing Drawing = TestName(TEXT("Ada Lovelace"), 11);

		for (int32 Letter = 1; Letter < Drawing.Names.Num() && Letter < 3; ++Letter)
		{
			TestTrue(FString::Printf(TEXT("Letter %d stands right of the one before"), Letter), LetterOf(Drawing, Letter).GetCenter().X > LetterOf(Drawing, Letter - 1).GetCenter().X);
		}

		// A small letter is not set as a capital.
		const FSvgDrawing Capitals = TestName(TEXT("ADA LOVELACE"), 11);
		TestNotEqual(TEXT("Its lines beside those of the same name in capitals"), Drawing.Segments.Num(), Capitals.Segments.Num());
	});

	It(TEXT("shows the stage's own name where there is none, or nothing but white space, or no letter it can set"), [this]() {
		const FSvgDrawing Own = TestName(WallNames::StagesOwn, 10);

		AddExpectedMessagePlain(TEXT("no typeface"), ELogVerbosity::Warning, EAutomationExpectedMessageFlags::Contains, 1);

		for (const TCHAR* const None : {TEXT(""), TEXT(" \t\n "), TEXT("\U0001F680\U0001F525")})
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

		const double Start = FPlatformTime::Seconds();
		TestName(FString::ChrN(WallNames::Longest, TEXT('\u9b31')), WallNames::Longest);
		const double Took = FPlatformTime::Seconds() - Start;
		TestTrue(FString::Printf(TEXT("The heaviest takes %.3f s, which the dark at the opening's start hides"), Took), Took < 0.5);
	});
}

#endif
