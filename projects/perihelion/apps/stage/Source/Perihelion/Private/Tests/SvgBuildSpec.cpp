#include "Misc/AutomationTest.h"

#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How an SVG's drawing is made, and what the dearest texts take.
 */
BEGIN_DEFINE_SPEC(FSvgBuildSpec, "Perihelion.SvgBuild", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A text made to take as long as one can.
 */
struct FDear
{
	/**
	 * What is dear about it.
	 */
	const TCHAR* Which;

	/**
	 * The text.
	 */
	FString Text;
};

/**
 * Some text so many times over.
 */
static FString Repeated(const FString& Text, const int32 Count)
{
	FString Whole;

	for (int32 Index = 0; Index < Count; ++Index)
	{
		Whole += Text;
	}

	return Whole;
}

/**
 * A gradient across a view box 320 wide, of as many colours as one may have.
 */
static FString Rainbow()
{
	return FString::Printf(TEXT("<linearGradient id=\"g\" gradientUnits=\"userSpaceOnUse\" x2=\"320\"><stop stop-color=\"red\"/>%s<stop offset=\"1\" stop-color=\"blue\"/></linearGradient>"), *Repeated(TEXT("<stop offset=\".5\" stop-color=\"lime\"/>"), 14));
}

/**
 * A path of so many edges that all lie over each other's columns, below the view box, a step apart.
 */
static FString Ladder(const int32 Edges, const double Width)
{
	FString Path = TEXT("M0 12");

	for (int32 Edge = 1; Edge <= Edges; ++Edge)
	{
		Path += FString::Printf(TEXT("L%g %.2f"), Edge % 2 == 1 ? Width : 0.0, 12.0 + 0.5 * Edge);
	}

	return Path;
}

/**
 * Lines to and fro over the whole of a view box 64 by 64.
 */
static FString Hatch(const int32 Lines)
{
	FString Path = TEXT("M0 0");

	for (int32 Line = 0; Line < Lines; ++Line)
	{
		Path += FString::Printf(TEXT("H%dV%.3f"), Line % 2 == 0 ? 64 : 0, 64.0 * (Line + 1) / Lines);
	}

	return Path;
}

/**
 * The texts, each dear in another way.
 */
static TArray<FDear> DearTexts()
{
	const FString Wide = TEXT("<svg viewBox=\"0 0 320 10\" fill=\"none\" stroke-width=\".1\">");
	const FString Long = FString::Printf(TEXT("<path stroke=\"url(#g)\" d=\"M-20000 12%s\"/>"), *Repeated(TEXT("H20000H-20000"), 8000));
	const FString Tangle = Repeated(TEXT("<path stroke=\"red\" d=\"M4 5L160 5L160.1 6L160.2 5L300 5\"/>"), 40);
	const FString Specks = Repeated(TEXT("<path fill=\"red\" d=\"M1 1h.1v.1z\"/>"), 100) + Repeated(TEXT("<path fill=\"red\" d=\"M301 1h.1v.1z\"/>"), 100);
	const FString Curve = TEXT("<path fill=\"red\" d=\"M9 9c3 1 0 1 1 0z\"/>");

	return {
		{TEXT("dashes without a length"), FString::Printf(TEXT("<svg viewBox=\"0 0 100 100\"><path fill=\"none\" stroke=\"red\" stroke-dasharray=\"0 .0031\" d=\"%s\"/></svg>"), *Repeated(TEXT("M0 0H49"), 8190))},
		{TEXT("dashes of which hardly any is drawn"), FString::Printf(TEXT("<svg viewBox=\"0 0 100 100\"><path fill=\"none\" stroke=\"red\" stroke-dasharray=\"0 .0031 0 .0031 .0001 90\" d=\"%s\"/></svg>"), *Repeated(TEXT("M0 0H49"), 8190))},
		{TEXT("long lines beside a wide view box"), Wide + Rainbow() + Long + TEXT("</svg>")},
		{TEXT("edges on each other, refused"), FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\"><path d=\"M1 1%s\"/></svg>"), *Repeated(TEXT("H9H1"), 8000))},
		{TEXT("edges on each other and a curve, refused"), FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\">%s<path d=\"M1 1%s\"/></svg>"), *Curve, *Repeated(TEXT("H9H1"), 8000))},
		{TEXT("edges beside each other"), FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\"><path d=\"%s\"/></svg>"), *Ladder(3200, 10.0))},
		{TEXT("many gradients round a wide view box"), Wide + Rainbow() + Repeated(TEXT("<path stroke=\"url(#g)\" d=\"M0-1H320M0 11H320\"/>"), 256) + TEXT("</svg>")},
		{TEXT("many specks and a tangle, refused"), Wide + Specks + Tangle + TEXT("</svg>")},
		{TEXT("many specks, a curve and a tangle, refused"), Wide + Specks + Curve + Tangle + TEXT("</svg>")},
		{TEXT("a hatch"), FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\"><path fill=\"none\" stroke=\"red\" stroke-width=\".02\" d=\"%s\"/></svg>"), *Hatch(400))},
		{TEXT("a filled hatch"), FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\"><path d=\"%s\"/></svg>"), *Hatch(400))},
		{TEXT("a hatch too close, refused"), FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\"><path fill=\"none\" stroke=\"red\" stroke-width=\".02\" d=\"%s\"/></svg>"), *Hatch(3000))},
		{TEXT("curves without end, refused"), FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\"><path fill=\"none\" stroke=\"red\" stroke-width=\"900\" d=\"M1 1%s\"/></svg>"), *Repeated(TEXT("c3 9 6-9 0 0"), 2000))},
		{TEXT("edges beside each other and long lines"),
			Wide + Rainbow() + FString::Printf(TEXT("<path fill=\"red\" d=\"%s\"/>"), *Ladder(3000, 320.0)) + FString::Printf(TEXT("<path stroke=\"url(#g)\" d=\"M-20000 12%s\"/>"), *Repeated(TEXT("H20000H-20000"), 5000)) + TEXT("</svg>")},
	};
}

/**
 * The drawing of a text, or why it is refused.
 */
static TValueOrError<Perihelion::FSvgDrawing, Perihelion::FSvgRefusal> Made(const FString& Text, Perihelion::FSvgWork& Work)
{
	auto Picture = Perihelion::SvgReader::PictureOf(Text);

	return Picture.HasError() ? MakeError(Picture.StealError()) : Perihelion::SvgBuild::DrawingOf(Picture.GetValue(), Work);
}

/**
 * The drawing of some elements in a view box of 100 by 100.
 */
Perihelion::FSvgDrawing Taken(const FString& Elements)
{
	Perihelion::FSvgWork Work;
	auto Drawing = Made(FString::Printf(TEXT("<svg viewBox=\"0 0 100 100\">%s</svg>"), *Elements), Work);

	if (Drawing.HasError())
	{
		AddError(FString::Printf(TEXT("%s is refused: %s"), *Elements, *Drawing.GetError().Message()));

		return {};
	}

	return Drawing.StealValue();
}

/**
 * The ends of a drawing's segments, one after the other.
 */
static FString EndsOf(const Perihelion::FSvgDrawing& Drawing)
{
	FString Ends;

	for (const Perihelion::ScreenText::FStageDrawingSegment& Segment : Drawing.Segments)
	{
		Ends += FString::Printf(TEXT("%.3f %.3f to %.3f %.3f, "), Segment.From.x, Segment.From.y, Segment.To.x, Segment.To.y);
	}

	return Ends;
}

/**
 * The memory a drawing keeps, MB.
 */
static double MegabytesOf(const Perihelion::FSvgDrawing& Drawing)
{
	const SIZE_T Bytes = Drawing.Cells.GetAllocatedSize() + Drawing.Entries.GetAllocatedSize() + Drawing.CellSegments.GetAllocatedSize() + Drawing.Segments.GetAllocatedSize() + Drawing.Parts.GetAllocatedSize() + Drawing.Field.GetAllocatedSize();

	return static_cast<double>(Bytes) / (1024.0 * 1024.0);
}

END_DEFINE_SPEC(FSvgBuildSpec)

void FSvgBuildSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("answers the dearest texts within a bound of work, each by what is wrong with it"), [this]() {
		// Less than the limit of a drawing, which stands behind the bounds of each kind of work.
		constexpr int64 Bound = SvgLimits::Work;

		for (const FDear& Dear : DearTexts())
		{
			FSvgWork Work;
			const double Start = FPlatformTime::Seconds();
			const auto Drawing = Made(Dear.Text, Work);
			const double Milliseconds = (FPlatformTime::Seconds() - Start) * 1000.0;
			const FString Answer = Drawing.HasError() ? Drawing.GetError().Message() : FString(TEXT("taken"));
			AddInfo(FString::Printf(TEXT("%s: %.1f million rounds in %.0f ms: %s"), Dear.Which, static_cast<double>(Work.Count()) / 1e6, Milliseconds, *Answer.Left(110)));
			TestTrue(FString::Printf(TEXT("%s takes %lld rounds, more than %lld"), Dear.Which, Work.Count(), Bound), Work.Count() <= Bound);
			TestFalse(FString::Printf(TEXT("%s is answered with %s"), Dear.Which, *Answer), Answer.Contains(TEXT("takes too long")));
		}
	});

	It(TEXT("refuses a text that is dear in several ways at once as one that takes too long"), [this]() {
		const FString Text = TEXT("<svg viewBox=\"0 0 320 10\" fill=\"none\" stroke-width=\".1\">") + Rainbow() + Repeated(TEXT("<path stroke=\"url(#g)\" d=\"M0-1H320M0 11H320\"/>"), 230) +
							 FString::Printf(TEXT("<path id=\"far\" stroke=\"url(#g)\" d=\"M-20000 12%s\"/></svg>"), *Repeated(TEXT("H20000H-20000"), 7000));
		FSvgWork Work;
		const double Start = FPlatformTime::Seconds();
		const auto Drawing = Made(Text, Work);
		AddInfo(FString::Printf(TEXT("dear in several ways: %.1f million rounds in %.0f ms"), static_cast<double>(Work.Count()) / 1e6, (FPlatformTime::Seconds() - Start) * 1000.0));
		const FString Answer = Drawing.HasError() ? Drawing.GetError().Message() : FString(TEXT("taken"));
		TestTrue(Answer, Answer.StartsWith(TEXT("line 1, <path> \"far\": the drawing takes too long")));
	});

	It(TEXT("keeps no more than 50 MB of a drawing, however its text was thought up"), [this]() {
		double Largest = 0.0;

		for (const int32 Surfaces : {4, 8, 12, 14, 16, 18, 20, 22, 24, 26})
		{
			for (const int32 Case : {320'00, 320'16, 320'24, 320'32, 320'40, 75'00, 75'32, 75'48, 75'64, 75'96})
			{
				const int32 Width = Case / 100;
				const int32 Lines = Case % 100;
				FString Text = FString::Printf(TEXT("<svg viewBox=\"0 0 %d 10\">"), Width) + Repeated(TEXT("<path d=\"M-9-9H329V19H-9z\"/>"), Surfaces);
				Text += TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\".001\" d=\"M9 5v.1");

				// So close to each other that only a finer grid parts them.
				for (int32 Line = 0; Line < Lines; ++Line)
				{
					Text += FString::Printf(TEXT("M%.3f 5v.1"), 30.0 + 0.6 * Line / Lines);
				}

				FSvgWork Work;
				const auto Drawing = Made(Text + TEXT("\"/></svg>"), Work);

				if (Drawing.HasError())
				{
					continue;
				}

				const FSvgDrawing& Made = Drawing.GetValue();
				const double Megabytes = MegabytesOf(Made);
				Largest = FMath::Max(Largest, Megabytes);
				TestTrue(FString::Printf(TEXT("%d surfaces and %d lines in a view box %d wide keep %.1f MB: %d entries in %d cells"), Surfaces, Lines, Width, Megabytes, Made.Entries.Num(), Made.Cells.Num()), Megabytes <= 50.0);
			}
		}

		AddInfo(FString::Printf(TEXT("the largest drawing keeps %.1f MB"), Largest));
		const double Logo = MegabytesOf(Taken(TEXT("<circle cx=\"50\" cy=\"50\" r=\"40\"/><path fill=\"none\" stroke=\"red\" stroke-width=\"5\" d=\"M10 10C40 90 60 90 90 10\"/>")));
		TestTrue(FString::Printf(TEXT("a logo keeps %.1f MB"), Logo), Logo <= 2.0);
	});

	It(TEXT("stops soon after its work is spent or given up, wherever it is"), [this]() {
		const std::atomic<bool> bIsGivenUp = true;

		for (const FDear& Dear : DearTexts())
		{
			FSvgWork Whole;
			Made(Dear.Text, Whole);
			FSvgWork Given(&bIsGivenUp);
			TestTrue(FString::Printf(TEXT("%s is refused once nobody waits"), Dear.Which), Made(Dear.Text, Given).HasError());
			TestTrue(FString::Printf(TEXT("%s takes %lld rounds after nobody waits"), Dear.Which, Given.Count()), Given.Count() < 1'000'000);

			for (int32 Part = 1; Part < 8; ++Part)
			{
				const int64 Most = Whole.Count() * Part / 8;
				FSvgWork Work(nullptr, Most);
				TestTrue(FString::Printf(TEXT("%s is refused at %d eighths"), Dear.Which, Part), Made(Dear.Text, Work).HasError());
				TestTrue(FString::Printf(TEXT("%s goes on for %lld rounds after %lld"), Dear.Which, Work.Count() - Most, Most), Work.Count() - Most < 50'000'000);
			}
		}
	});

	It(TEXT("lights a line evenly however far it runs past the view box"), [this]() {
		const FSvgDrawing Drawing = Taken(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\"2\" d=\"M-100000 50H100000\"/>"));
		const FSvgDrawing Short = Taken(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\"2\" d=\"M-100 50H200\"/>"));

		if (Drawing.Field.IsEmpty() || Short.Field.IsEmpty())
		{
			return;
		}

		const int32 Row = Drawing.Whole.FieldUp / 2;
		float Least = MAX_flt;
		float Most = 0.0f;

		for (int32 Column = 0; Column < Drawing.Whole.FieldAcross; ++Column)
		{
			// Past the view box the field ends, and with it what lights its last texels.
			if (FMath::Abs(Drawing.Whole.FieldCorner.x + (static_cast<float>(Column) + 0.5f) * Drawing.Whole.FieldTexel) > 1.0f)
			{
				continue;
			}

			const float Strength = Drawing.Field[ScreenText::StageDrawingGlowParts * (Row * Drawing.Whole.FieldAcross + Column)].Strength;
			Least = FMath::Min(Least, Strength);
			Most = FMath::Max(Most, Strength);
		}

		const float Expected = Short.Field[ScreenText::StageDrawingGlowParts * (Row * Short.Whole.FieldAcross + Short.Whole.FieldAcross / 2)].Strength;
		TestTrue(FString::Printf(TEXT("the light along it is %.4f to %.4f, beside a shorter one's %.4f"), Least, Most, Expected), Least > 0.97f * Expected && Most < 1.03f * Expected);
	});

	It(TEXT("draws a line whose path counts as having no length without a gap"), [this]() {
		const FString Line = TEXT("<path fill=\"none\" stroke=\"red\" d=\"M10 10H90V90z\" %s/>");
		const FString Whole = EndsOf(Taken(Line.Replace(TEXT("%s"), TEXT(""))));
		TestEqual(TEXT("dashed"), EndsOf(Taken(Line.Replace(TEXT("%s"), TEXT("pathLength=\"0\" stroke-dasharray=\"5\"")))), Whole);
		TestEqual(TEXT("with an offset"), EndsOf(Taken(Line.Replace(TEXT("%s"), TEXT("pathLength=\"0\" stroke-dasharray=\"5 3\" stroke-dashoffset=\"6\"")))), Whole);
		TestEqual(TEXT("one dot, whose gap never ends"), Taken(TEXT("<path fill=\"none\" stroke=\"red\" stroke-linecap=\"round\" d=\"M10 10H90\" pathLength=\"0\" stroke-dasharray=\"0 5\"/>")).Segments.Num(), 1);
	});

	It(TEXT("leaves out a shape without a surface, and refuses one its matrix makes too small or too large"), [this]() {
		const FString Shape = TEXT("<rect width=\"9\" height=\"9\"/>");
		TestEqual(TEXT("one flattened to nothing"), Taken(Shape + TEXT("<rect width=\"9\" height=\"9\" transform=\"scale(1 0)\"/>")).Parts.Num(), 1);
		TestEqual(TEXT("one flattened to a slanted line"), Taken(Shape + TEXT("<rect width=\"9\" height=\"9\" transform=\"rotate(30) matrix(.1 .3 .3 .9 0 0)\"/>")).Parts.Num(), 1);

		for (const TCHAR* const Scale : {TEXT("1e-9"), TEXT("1e12")})
		{
			FSvgWork Work;
			const auto Drawing = Made(FString::Printf(TEXT("<svg viewBox=\"0 0 100 100\">%s\n<rect id=\"r\" width=\"9\" height=\"9\" transform=\"scale(%s)\"/></svg>"), *Shape, Scale), Work);
			const FString Answer = Drawing.HasError() ? Drawing.GetError().Message() : FString(TEXT("taken"));
			TestTrue(FString::Printf(TEXT("%s: %s"), Scale, *Answer), Answer.StartsWith(TEXT("line 2, <rect> \"r\": its transform makes it far too")));
		}

		// Its box alone is so small, in the numbers it is written in.
		TestEqual(TEXT("a gradient in the box of a shape written small"),
			Taken(TEXT("<linearGradient id=\"g\"><stop stop-color=\"red\"/><stop offset=\"1\"/></linearGradient><path fill=\"url(#g)\" transform=\"scale(1e10)\" d=\"M0 0h9e-10v9e-10z\"/>")).Parts.Num(), 1);
	});
}

#endif
