#include "Misc/AutomationTest.h"

#include "Svg/SvgBuild.h"
#include "Svg/SvgLimits.h"
#include "Svg/SvgLine.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * What of an SVG's text is taken, and what is refused in which words.
 */
BEGIN_DEFINE_SPEC(FSvgReaderSpec, "Perihelion.SvgReader", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * A drawing ten by ten that holds some elements.
 */
static FString Around(const FString& Elements)
{
	return FString::Printf(TEXT("<svg viewBox=\"0 0 10 10\">%s</svg>"), *Elements);
}

/**
 * Some text so many times over.
 */
static FString Repeated(const TCHAR* const Text, const int32 Count)
{
	FString Whole;

	for (int32 Index = 0; Index < Count; ++Index)
	{
		Whole += Text;
	}

	return Whole;
}

/**
 * What the sender is told of a text, empty where it is taken.
 */
static FString AnswerTo(const FString& Text)
{
	const auto Picture = Perihelion::SvgReader::PictureOf(Text);

	if (Picture.HasError())
	{
		return Picture.GetError().Message();
	}

	const auto Drawing = Perihelion::SvgBuild::DrawingOf(Picture.GetValue());

	return Drawing.HasError() ? Drawing.GetError().Message() : FString();
}

/**
 * Fails where a text is not refused with words that begin so.
 */
void TestRefused(const FString& Text, const FString& Beginning)
{
	const FString Answer = AnswerTo(Text);

	if (!Answer.StartsWith(Beginning, ESearchCase::CaseSensitive))
	{
		AddError(FString::Printf(TEXT("%s is answered with \"%s\", not with \"%s\""), *Text.Left(120), *Answer, *Beginning));
	}
}

/**
 * Fails where a text is refused.
 */
void TestTaken(const FString& Text)
{
	TestEqual(Text.Left(120), AnswerTo(Text), FString());
}

END_DEFINE_SPEC(FSvgReaderSpec)

void FSvgReaderSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("refuses each element it cannot show by name, with its id, its line and what to do"), [this]() {
		TestRefused(TEXT("<svg viewBox=\"0 0 10 10\">\n<use id=\"u\" href=\"#a\"/></svg>"), TEXT("line 2, <use> \"u\": use is not taken; put a copy of the shape in its place."));
		TestRefused(TEXT("<svg viewBox=\"0 0 10 10\">\n<!-- a\n\n -->\n<text id=\"t\">a</text></svg>"), TEXT("line 5, <text> \"t\": text is not taken, since the stage has no fonts; convert the lettering to outlines."));

		for (const TCHAR* const Name : {TEXT("clipPath"), TEXT("mask"), TEXT("filter"), TEXT("image"), TEXT("script"), TEXT("animate"), TEXT("foreignObject")})
		{
			TestRefused(Around(FString::Printf(TEXT("<%s id=\"a\"/>"), Name)), FString::Printf(TEXT("line 1, <%s> \"a\": "), Name));
		}
	});

	It(TEXT("refuses what leads out of the drawing or runs in it"), [this]() {
		TestRefused(Around(TEXT("<rect width=\"1\" height=\"1\" fill=\"url(https://example.com/a#b)\"/>")), TEXT("line 1, <rect>: its fill is"));
		TestRefused(Around(TEXT("<rect width=\"1\" height=\"1\" fill=\"url(#b)\"/>")), TEXT("line 1, <rect>: it is painted with #b, which is no gradient of the drawing."));
		TestRefused(Around(TEXT("<rect width=\"1\" height=\"1\" onclick=\"a()\"/>")), TEXT("line 1, <rect>: a script is not taken"));
		TestRefused(Around(TEXT("<style>@import \"a.css\";</style>")), TEXT("line 1, <style>: rules that begin with @"));
		TestRefused(TEXT("<!DOCTYPE svg [<!ENTITY a \"b\">]>\n<svg viewBox=\"0 0 1 1\"/>"), TEXT("line 1: a DOCTYPE and its entities are not taken"));
		TestRefused(Around(TEXT("<title>&a;</title>")), TEXT("line 1, <title>: an entity of the text's own is not taken"));
	});

	It(TEXT("holds a text to its bounds"), [this]() {
		const FString Shape = TEXT("<rect width=\"9\" height=\"9\"/>");
		TestRefused(Around(FString::Printf(TEXT("<!--%s-->"), *Repeated(TEXT(" "), SvgLimits::Characters))), TEXT("line 1: the text is longer than 256 KB"));
		TestRefused(Around(Repeated(TEXT("<g>"), SvgLimits::Depth) + Repeated(TEXT("</g>"), SvgLimits::Depth)), TEXT("line 1, <g>: elements stand in each other more than 32 deep"));
		TestRefused(Around(Repeated(TEXT("<g/>"), SvgLimits::Elements)), TEXT("line 1, <g>: the drawing has more than 512 elements"));
		TestRefused(Around(Repeated(*Shape, 32)), TEXT("line 1, <rect>: too many edges or surfaces lie over each other here"));
		TestTaken(Around(Repeated(*Shape, 16)));
		TestRefused(TEXT("<svg viewBox=\"0 0 1000 10\"/>"), TEXT("line 1, <svg>: its viewBox is more than 32 times as long one way as the other"));
	});

	It(TEXT("holds each kind of thing in a text to as many as it may ask for"), [this]() {
		const FString Shape = TEXT("<rect width=\"1\" height=\"1\"/>");
		FString Attributes;
		FString Chain = TEXT("<linearGradient id=\"g0\"><stop/></linearGradient>");

		for (int32 Index = 0; Index < SvgLimits::Attributes; ++Index)
		{
			Attributes += FString::Printf(TEXT(" data-%d=\"\""), Index);
			Chain += FString::Printf(TEXT("<linearGradient id=\"g%d\" href=\"#g%d\"/>"), Index + 1, Index);
		}

		TestTaken(Around(FString::Printf(TEXT("<g%s/>"), *Attributes) + Shape));
		TestRefused(Around(FString::Printf(TEXT("<g%s more=\"\"/>"), *Attributes) + Shape), TEXT("line 1, <g>: it has more than 64 attributes"));
		TestRefused(Around(Chain + FString::Printf(TEXT("<rect width=\"1\" height=\"1\" fill=\"url(#g%d)\"/>"), SvgLimits::Attributes)), TEXT("line 1, <linearGradient> \"g"));
		TestTaken(Around(FString::Printf(TEXT("<linearGradient id=\"g\">%s</linearGradient><rect width=\"1\" height=\"1\" fill=\"url(#g)\"/>"), *Repeated(TEXT("<stop/>"), 16))));
		TestRefused(Around(FString::Printf(TEXT("<linearGradient id=\"g\">%s</linearGradient><rect width=\"1\" height=\"1\" fill=\"url(#g)\"/>"), *Repeated(TEXT("<stop/>"), 17))), TEXT("line 1, <stop>: its gradient has more than 16 stops"));
		TestRefused(Around(FString::Printf(TEXT("<rect width=\"1\" height=\"1\" style=\"%s\"/>"), *Repeated(TEXT("-:;"), 65))), TEXT("line 1, <rect>: its style gives more than 64 properties"));
		TestRefused(Around(Repeated(*Shape, SvgLimits::Shapes + 1)), TEXT("line 1, <rect>: the drawing has more than 256 painted shapes"));
		TestTaken(Around(Repeated(TEXT("<g opacity=\".5\"><path d=\"M8 8h1v1z\"/>"), 4) + Shape + Repeated(TEXT("</g>"), 4)));
		TestRefused(Around(Repeated(TEXT("<g opacity=\".5\"><path d=\"M8 8h1v1z\"/>"), 5) + Shape + Repeated(TEXT("</g>"), 5)), TEXT("line 1, <g>: groups with an opacity stand in each other more than 4 deep"));
		TestRefused(Around(TEXT("<path d=\"M1 1H9\" stroke=\"red\" stroke-dasharray=\".0001\"/>")), TEXT("line 1, <path>: its line has too many points or dashes"));
		TestRefused(Around(TEXT("<path d=\"M1 1H9V1e9z\"/>")), TEXT("line 1, <path>: a point of it lies far outside the view box"));
	});

	It(TEXT("answers a text whatever has become of its characters"), [this]() {
		const FString Whole[] = {
			TEXT("<svg viewBox=\"0 0 64 64\"><style>.a{fill:red;opacity:.5}#b{stroke:#0af}</style><g id=\"b\" transform=\"rotate(3 4 5) scale(1.5)\"><path class=\"a\" d=\"M1 1h30a2 3 10 1 0 4 4c3 9 6-9 0 0z\"/></g></svg>"),
			TEXT("<svg viewBox=\"0 0 64 64\"><linearGradient id=\"g\" x2=\".4\" spreadMethod=\"reflect\"><stop stop-color=\"rgb(10% 20% 30%)\"/><stop offset=\"1\"/></linearGradient><ellipse fill=\"url(#g)\" cx=\"32\" cy=\"32\" rx=\"27\" ry=\"19\"/></svg>"),
			TEXT("<svg viewBox=\"0 0 64 64\"><path fill=\"none\" stroke=\"#fff\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-dasharray=\"31 9\" pathLength=\"200\" d=\"M14 11L53 19Q41 54 9 9T3 4z\"/></svg>"),
		};
		// What a text is made of, so that a change often leaves it one that is read on.
		const FString Put = TEXT("<>/\"'=#.%&;:(){}*,- 0159eEMmLlHhVvCcSsQqTtAaZz\n");
		const FRandomStream Chance(9);

		for (int32 Try = 0; Try < 3000; ++Try)
		{
			FString Text = Whole[Try % UE_ARRAY_COUNT(Whole)];

			for (int32 Change = Chance.RandRange(1, 4); Change > 0; --Change)
			{
				const int32 At = Chance.RandRange(0, Text.Len() - 1);
				const int32 Length = FMath::Min(Chance.RandRange(1, 12), Text.Len() - At);

				switch (Chance.RandRange(0, 3))
				{
					case 0:
						Text[At] = Put[Chance.RandRange(0, Put.Len() - 1)];
						break;
					case 1:
						Text.InsertAt(At, Put[Chance.RandRange(0, Put.Len() - 1)]);
						break;
					case 2:
						Text.RemoveAt(At, FMath::Min(Length, Text.Len() - 1));
						break;
					default:
						Text.InsertAt(At, Repeated(*Text.Mid(At, Length), Chance.RandRange(1, 40)));
						break;
				}
			}

			int32 Lines = 1;

			for (const TCHAR Character : Text)
			{
				Lines += Character == TEXT('\n') ? 1 : 0;
			}

			const FString Answer = AnswerTo(Text);

			if (!Answer.IsEmpty() && !FMath::IsWithinInclusive(FCString::Atoi(*Answer.RightChop(FString(TEXT("line ")).Len())), 1, Lines))
			{
				AddError(FString::Printf(TEXT("%s is answered with \"%s\""), *Text, *Answer));
			}
		}
	});

	It(TEXT("bounds what style sheets ask for over the whole drawing"), [this]() {
		const FString Shape = TEXT("<rect width=\"1\" height=\"1\"/>");
		const FString Many = Repeated(TEXT("-:;"), 64);
		const FString Rules = FString::Printf(TEXT("<style>%s</style>"), *Repeated(TEXT("g{fill:red}"), 200));
		TestTaken(Around(Rules + Shape));
		TestRefused(Around(Rules + Rules + Shape), TEXT("line 1, <style>: the drawing has more than 256 rules"));
		TestRefused(Around(FString::Printf(TEXT("<style>*%s{%s}</style>"), *Repeated(TEXT(",*"), 255), *Many) + Repeated(TEXT("<g/>"), 400) + Shape), TEXT("line 1, <g>: the drawing's styles take too long to work out"));
		TestTaken(Around(TEXT("<style>.a{fill:red;stroke:none;opacity:1;fill-rule:evenodd;stroke-width:2}</style>") + Repeated(TEXT("<g class=\"a\"/>"), 500) + Shape));
	});

	It(TEXT("works out the colours of a gradient once, however many shapes it paints"), [this]() {
		FString Shapes;

		for (int32 Index = 0; Index < 200; ++Index)
		{
			const int32 Row = Index / 16;
			Shapes += FString::Printf(TEXT("<rect x=\"%g\" y=\"%g\" width=\".1\" height=\".1\" fill=\"url(#g)\"/>"), 0.6 * (Index % 16), 0.6 * Row);
		}

		TestTaken(Around(FString::Printf(TEXT("<style>stop%s{%s}</style><linearGradient id=\"g\">%s</linearGradient>"), *Repeated(TEXT(",stop"), 15), *Repeated(TEXT("-:;"), 64), *Repeated(TEXT("<stop/>"), 16)) + Shapes));
	});

	It(TEXT("stops cutting curves at the first step too many"), [this]() {
		const FString Curves = Repeated(TEXT("c3 9 6-9 0 0"), 2000);
		TestRefused(Around(FString::Printf(TEXT("<path id=\"p\" fill=\"none\" stroke=\"red\" stroke-width=\"900\" d=\"M1 1%s\"/>"), *Curves)), TEXT("line 1, <path> \"p\": the drawing has too many curves and points up to here"));
		FSvgContour Contour{.Start = FVector2D(0.0, 0.0)};
		Contour.Curves.Init({.First = FVector2D(0.0, 1.0), .Second = FVector2D(1.0, 1.0), .End = FVector2D(1.0, 0.0), .bIsStraight = false}, 2000);
		FSvgWork Work;
		FSvgLineBudget Left{.Work = Work};
		TestFalse(TEXT("a path of 2,000 curves is cut whole"), LineOf(Contour, FSvgMatrix(), {.Tolerance = 1e-9, .MostTurn = 1.0}, {.Tolerance = 1e-3, .MostTurn = 1.0}, Left).IsSet());
		TestTrue(TEXT("a coarser cut would take fewer steps"), Left.Spare > 0);
		TestEqual(TEXT("points past the limit"), Left.Points, -1);
	});

	It(TEXT("stops holding edges against each other where a path lies on itself again and again"), [this]() {
		TestRefused(Around(FString::Printf(TEXT("<path id=\"p\" d=\"M1 1%s\"/>"), *Repeated(TEXT("H9H1"), 8000))), TEXT("line 1, <path> \"p\": its paths have too many points or cross each other too often"));
	});

	It(TEXT("refuses by name what it would show otherwise than a browser"), [this]() {
		const FString Shape = TEXT("<rect width=\"9\" height=\"9\"/>");
		TestRefused(Around(TEXT("<style media=\"print\">rect{fill:red}</style>") + Shape), TEXT("line 1, <style>: it is for the media \"print\""));
		TestRefused(Around(TEXT("<style type=\"text/less\">rect{fill:red}</style>") + Shape), TEXT("line 1, <style>: its type is \"text/less\""));

		for (const TCHAR* const Attributes : {TEXT("media=\"all\""), TEXT("media=\"\""), TEXT("media=\"Screen\" type=\"text/css\"")})
		{
			TestTaken(Around(FString::Printf(TEXT("<style %s>rect{fill:red}</style>"), Attributes) + Shape));
		}

		TestRefused(TEXT("<svg viewBox=\"0 0 9 9\" width=\"20\" height=\"10px\" preserveAspectRatio=\"none\">") + Shape + TEXT("</svg>"), TEXT("line 1, <svg>: its preserveAspectRatio"));
		TestTaken(TEXT("<svg viewBox=\"0 0 9 9\" width=\"20\" height=\"20\" preserveAspectRatio=\"none\">") + Shape + TEXT("</svg>"));
		TestTaken(TEXT("<svg viewBox=\"0 0 9 9\" width=\"20\" height=\"10\" preserveAspectRatio=\"xMidYMid meet\">") + Shape + TEXT("</svg>"));
		TestTaken(TEXT("<svg viewBox=\"0 0 9 9\" width=\"100%\" height=\"10\" preserveAspectRatio=\"none\">") + Shape + TEXT("</svg>"));
		TestRefused(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-webkit-mask:url(#a)\"/>")), TEXT("line 1, <rect>: mask is not taken"));
		TestRefused(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-webkit-clip-path:circle(1px)\"/>")), TEXT("line 1, <rect>: clip-path is not taken"));
		TestTaken(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-webkit-mask:none;-inkscape-stroke:none\"/>")));
	});

	It(TEXT("refuses a transform of the whole drawing, whose middle a browser puts elsewhere"), [this]() {
		const FString Shape = TEXT("<rect width=\"9\" height=\"9\"/></svg>");
		TestRefused(TEXT("<svg viewBox=\"0 0 9 9\" transform=\"rotate(90)\">") + Shape, TEXT("line 1, <svg>: transform is not taken on the outermost svg; put the shapes into a g and give it the transform."));
		TestRefused(TEXT("<svg viewBox=\"0 0 9 9\" style=\"transform:rotate(90deg)\">") + Shape, TEXT("line 1, <svg>: transform is taken as an attribute alone; move it out of the style and onto a g."));
	});

	It(TEXT("takes a comment in a style as the space it is"), [this]() {
		const auto Picture = SvgReader::PictureOf(Around(TEXT("<path d=\"M1 1H9\" style=\"fill:none;stroke:red;stroke-dasharray:3/**/2/* \n */1\"/>")));

		if (TestTrue(TEXT("it is taken"), Picture.HasValue() && Picture.GetValue().Shapes.Num() == 1))
		{
			TestEqual(TEXT("dashes"), Picture.GetValue().Shapes[0].Pen.Dashes, TArray<double>{3.0, 2.0, 1.0});
		}

		TestRefused(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"fill:#f/**/00\"/>")), TEXT("line 1, <rect>: its fill is \"#f 00\""));
	});

	It(TEXT("reads every character that a number stands for"), [this]() {
		const auto Picture = SvgReader::PictureOf(Around(TEXT("<g id=\"&#x1F3A4;&#127908;&#x10FFFF;&#65;\"><rect width=\"9\" height=\"9\"/></g>")));

		if (TestTrue(TEXT("it is taken"), Picture.HasValue() && Picture.GetValue().Names.Num() == 1))
		{
			TestEqual(TEXT("the id"), Picture.GetValue().Names[0].Id, FString(TEXT("\xD83C\xDFA4\xD83C\xDFA4\xDBFF\xDFFF")) + TEXT("A"));
		}

		for (const TCHAR* const None : {TEXT("&#x110000;"), TEXT("&#xD83C;"), TEXT("&#0;"), TEXT("&#xFFFE;"), TEXT("&#;"), TEXT("&#x;"), TEXT("&#9a;")})
		{
			TestRefused(Around(FString::Printf(TEXT("<g id=\"%s\"/>"), None)), TEXT("line 1, <g>: the number of a reference stands for no character; write the character itself."));
		}
	});

	It(TEXT("keeps its answers short, whatever the text calls its things"), [this]() {
		const FString Name = Repeated(TEXT("abcdefghij"), 5000);
		const FString Texts[] = {
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><%s/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><text id=\"%s\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"></%s></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g %s=\"\" %s=\"\"/></svg>"), *Name, *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g %s/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g %s=\"<\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g %s=\""), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g %s=\"\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g style=\"%s:1\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><g style=\"fill:%s\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><style media=\"%s\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><style type=\"%s\"/></svg>"), *Name),
			FString::Printf(TEXT("<svg viewBox=\"0 0 9 9\"><rect width=\"1\" height=\"1\" fill=\"url(#%s)\"/></svg>"), *Name.Left(200)),
		};

		for (const FString& Text : Texts)
		{
			const FString Answer = AnswerTo(Text);
			TestTrue(FString::Printf(TEXT("%s is answered in %d characters: %s"), *Text.Left(50), Answer.Len(), *Answer.Left(300)), Answer.StartsWith(TEXT("line 1")) && Answer.Len() < 260);
		}

		// The advice after the name is still there.
		TestTrue(TEXT("the way out"), AnswerTo(Texts[7]).EndsWith(TEXT("which is not known here; remove it.")));
	});

	It(TEXT("says where the drawing stands that paints nothing"), [this]() {
		TestRefused(TEXT("<?xml version=\"1.0\"?>\n\n<svg id=\"logo\" viewBox=\"0 0 9 9\"><g/></svg>"), TEXT("line 3, <svg> \"logo\": nothing in it is painted"));
	});

	It(TEXT("refuses a browser's own form of a property that is taken in its plain one"), [this]() {
		TestRefused(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-webkit-opacity:.5\"/>")), TEXT("line 1, <rect>: its style has the property -webkit-opacity, which one browser alone reads; write it without its -webkit-."));
		TestRefused(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-khtml-opacity:.5\"/>")), TEXT("line 1, <rect>: its style has the property -khtml-opacity"));
		TestTaken(Around(TEXT("<rect width=\"9\" height=\"9\" style=\"-webkit-font-kerning:none;-webkit-print-color-adjust:exact\"/>")));
	});

	It(TEXT("takes a line wider than the view box, not one without end, and stops at the first cell too many of its dashes lie over"), [this]() {
		TestTaken(Around(TEXT("<path d=\"M1 1H9\" stroke=\"red\" stroke-width=\"1000\"/>")));
		TestRefused(Around(TEXT("<path d=\"M1 1H9\" stroke=\"red\" stroke-width=\"1e12\"/>")), TEXT("line 1, <path>: its line is far wider than the view box"));
		TestRefused(Around(TEXT("<path d=\"M1 1H9\" stroke=\"red\" stroke-width=\"1000\" stroke-dasharray=\".001\"/>")), TEXT("line 1, <path>: too many edges or surfaces lie over each other here"));
	});

	It(TEXT("refuses a text that is broken"), [this]() {
		TestRefused(TEXT(""), TEXT("line 1: "));
		TestRefused(TEXT("hello"), TEXT("line 1: there is text outside <svg>"));
		TestRefused(TEXT("<g/>"), TEXT("line 1, <g>: the text is not an SVG"));
		TestRefused(TEXT("</a>"), TEXT("line 1: </a> ends another element"));
		TestRefused(TEXT("<svg viewBox=\"0 0 1 1\"><g>"), TEXT("line 1, <g>: it has no end; the text is cut off."));
		TestRefused(Around(TEXT("<g></a>")), TEXT("line 1, <g>: </a> ends another element"));
		TestRefused(Around(TEXT("<path d=\"M0 0L1e999 3\"/>")), TEXT("line 1, <path>: its d is not a path"));
		TestRefused(Around(TEXT("<path d=\"M0 0L nan 3\"/>")), TEXT("line 1, <path>: its d is not a path"));
		TestRefused(Around(TEXT("<rect width=\"1\" width=\"2\" height=\"1\"/>")), TEXT("line 1, <rect>: it has two attributes named width."));
		TestRefused(Around(TEXT("<g id=\"a\"/><g id=\"a\"/>")), TEXT("line 1, <g> \"a\": another element has the same id"));
	});

	It(TEXT("answers every beginning of a text"), [this]() {
		const FString Whole = TEXT("<?xml version=\"1.0\"?><svg viewBox=\"0 0 9 9\"><!-- c --><style>.a{fill:red}</style><g id='b' transform='rotate(3)'><path class=\"a\" d=\"M1 1h3a2 3 10 1 0 4 4z\"/></g><title>&lt;<![CDATA[x]]></title></svg>");
		TestTaken(Whole);

		for (int32 Length = 0; Length < Whole.Len(); ++Length)
		{
			TestFalse(FString::Printf(TEXT("the first %d characters are taken"), Length), AnswerTo(Whole.Left(Length)).IsEmpty());
		}
	});

	It(TEXT("comes to an end on what other readers of SVG do not"), [this]() {
		TestTaken(Around(TEXT("<!-- a comment that names <defs --><rect width=\"1\" height=\"1\"/>")));
		TestTaken(Around(FString::Printf(TEXT("<rect width=\"1\" height=\"1\" fill=\"rgb(1%s2 3)\"/>"), *Repeated(TEXT(" "), 4000))));
		TestRefused(Around(TEXT("<linearGradient id=\"g\" href=\"#h\"/><linearGradient id=\"h\" href=\"#g\"/><rect width=\"1\" height=\"1\" fill=\"url(#g)\"/>")), TEXT("line 1, <linearGradient>"));
	});

	It(TEXT("reads colours in every notation, from attributes, styles and rules by their rank"), [this]() {
		/**
		 * What the first shape is filled with.
		 */
		const auto ColorOf = [this](const FString& Elements) {
			const auto Picture = SvgReader::PictureOf(Around(Elements));

			if (Picture.HasError() || Picture.GetValue().Shapes.IsEmpty())
			{
				AddError(FString::Printf(TEXT("%s has no shape"), *Elements));

				return FLinearColor::Transparent;
			}

			const FSvgColor& Color = Picture.GetValue().Shapes[0].Fill.Color;

			return FLinearColor(static_cast<float>(Color.Red), static_cast<float>(Color.Green), static_cast<float>(Color.Blue), static_cast<float>(Color.Opacity));
		};
		const FString Red = TEXT("<rect width=\"1\" height=\"1\" fill=\"red\"/>");

		for (const TCHAR* const Color : {TEXT("#f00"), TEXT("#ff0000"), TEXT("#F00F"), TEXT("rgb(255, 0, 0)"), TEXT("rgb(100% 0% 0%)"), TEXT("hsl(0, 100%, 50%)"), TEXT("hsl(360deg 100% 50%)")})
		{
			TestEqual(Color, ColorOf(FString::Printf(TEXT("<rect width=\"1\" height=\"1\" fill=\"%s\"/>"), Color)), ColorOf(Red));
		}

		TestEqual(TEXT("a rule over an attribute"), ColorOf(TEXT("<style>.a{fill:red}</style><rect class=\"a\" width=\"1\" height=\"1\" fill=\"blue\"/>")), ColorOf(Red));
		TestEqual(TEXT("a style over a rule"), ColorOf(TEXT("<style>#a{fill:blue}</style><rect id=\"a\" width=\"1\" height=\"1\" style=\"fill:red\"/>")), ColorOf(Red));
		TestEqual(TEXT("an id over a class"), ColorOf(TEXT("<style>#a{fill:red}.b{fill:blue}</style><rect id=\"a\" class=\"b\" width=\"1\" height=\"1\"/>")), ColorOf(Red));
		TestEqual(TEXT("a name over every element"), ColorOf(TEXT("<style>rect{fill:red}*{fill:blue}</style><rect width=\"1\" height=\"1\"/>")), ColorOf(Red));
		TestEqual(TEXT("from the group"), ColorOf(TEXT("<g fill=\"red\"><rect width=\"1\" height=\"1\"/></g>")), ColorOf(Red));
	});

	It(TEXT("counts windings from places whose column no end of an edge lies on, so that no rounding turns a texel inside out"), [this]() {
		FString Elements;

		for (int32 Index = 0; Index < 64; ++Index)
		{
			// Their points stand on the very columns the places are chosen from.
			Elements += FString::Printf(TEXT("<path d=\"M%d %dl2.8 2.8l-2.8 2.8l-2.8-2.8z\"/>"), 5 + 8 * (Index % 8 % 7), 5 + 8 * (Index / 8 % 7));
		}

		const auto Picture = SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));
		const auto Drawing = SvgBuild::DrawingOf(Picture.GetValue());
		double Nearest = UE_DOUBLE_BIG_NUMBER;

		for (const ScreenText::FStageDrawingEntry& Entry : Drawing.GetValue().Entries)
		{
			for (int32 Index = 0; Index < Entry.NearCount; ++Index)
			{
				const ScreenText::FStageDrawingSegment& Segment = Drawing.GetValue().Segments[Drawing.GetValue().CellSegments[Entry.FirstSegment + Index]];
				Nearest = FMath::Min3(Nearest, FMath::Abs(static_cast<double>(Segment.From.x) - Entry.Reference.x), FMath::Abs(static_cast<double>(Segment.To.x) - Entry.Reference.x));
			}
		}

		TestTrue(FString::Printf(TEXT("the nearest end is %g away"), Nearest), Nearest > 1e-5 && Nearest < 1.0);
	});
}

#endif
