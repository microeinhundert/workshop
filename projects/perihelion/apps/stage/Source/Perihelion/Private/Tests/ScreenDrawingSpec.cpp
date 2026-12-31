#include "Misc/AutomationTest.h"

#include "Algo/Count.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * An SVG on a face, as the shaders' own text draws it. Most pictures are held
 * against the same shape written another way, which the standard says looks alike.
 */
BEGIN_DEFINE_SPEC(FScreenDrawingSpec, "Perihelion.ScreenDrawing", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many texels the face has each way.
 */
static constexpr int32 Texels = 64;

/**
 * A square face that shows the picture from top to bottom.
 */
static Perihelion::ScreenText::FStageFaceMap Face()
{
	Perihelion::ScreenText::FStageFaceMap Face{};
	Face.Right = Perihelion::ScreenText::float2(1.0, 0.0);
	Face.Up = Perihelion::ScreenText::float2(0.0, 1.0);
	Face.Footprint = 2.0f / Texels;
	Face.Aspect = 1.0f;
	Face.PanelCount = 1;

	return Face;
}

/**
 * A layer that shows some elements in a view box of 64 by 64, a texel to each of its units, in their own colours.
 */
Perihelion::FScreenLayer LayerOf(const FString& Elements)
{
	Perihelion::FScreenLayer Layer{.Generator = Perihelion::EScreenGenerator::Drawing, .Palette = {FLinearColor::White}, .Softness = 0.0, .Glow = 0.0};
	Layer.DrawingLook.Paint = Perihelion::EScreenDrawingPaint::Own;
	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	if (Picture.HasError())
	{
		AddError(Picture.GetError().Message());
		Layer.Level = 0.0;

		return Layer;
	}

	auto Drawing = Perihelion::SvgBuild::DrawingOf(Picture.GetValue());

	if (Drawing.HasError())
	{
		AddError(Drawing.GetError().Message());
		Layer.Level = 0.0;

		return Layer;
	}

	Layer.Drawing = MakeShared<const Perihelion::FSvgDrawing>(Drawing.StealValue());

	return Layer;
}

/**
 * The colours a layer gives at a beat, texel by texel from the top left.
 */
static TArray<FLinearColor> PictureOf(const Perihelion::FScreenLayer& Layer, const double Beat = 0.0)
{
	TArray<FLinearColor> Colors;

	if (Layer.Level <= 0.0)
	{
		Colors.Init(FLinearColor::Black, Texels * Texels);

		return Colors;
	}

	const TArray<Perihelion::FScreenLayerDrawing> Drawn = {Perihelion::ScreenMoment::LayerAt(Layer, Beat)};

	for (int32 Texel = 0; Texel < Texels * Texels; ++Texel)
	{
		const int32 Row = Texel / Texels;
		const FVector2D Within(2.0 * (Texel % Texels + 0.5) / Texels - 1.0, 1.0 - 2.0 * (Row + 0.5) / Texels);
		Colors.Add(Perihelion::ScreenLight::ColorAt(Drawn, Face(), Within));
	}

	return Colors;
}

/**
 * The colour of a texel, by the drawing's own units.
 */
static FLinearColor At(const TConstArrayView<FLinearColor> Picture, const int32 Across, const int32 Down)
{
	return Picture[Down * Texels + Across];
}

/**
 * How much two pictures differ where they do most.
 */
static double DifferenceOf(const TConstArrayView<FLinearColor> One, const TConstArrayView<FLinearColor> Other)
{
	double Most = 0.0;

	for (int32 Texel = 0; Texel < One.Num(); ++Texel)
	{
		Most = FMath::Max(Most, static_cast<double>(FMath::Max3(FMath::Abs(One[Texel].R - Other[Texel].R), FMath::Abs(One[Texel].G - Other[Texel].G), FMath::Abs(One[Texel].B - Other[Texel].B))));
	}

	return Most;
}

/**
 * How much green light a picture has, summed over its texels, so a white one's area.
 */
static double AreaOf(const TConstArrayView<FLinearColor> Picture)
{
	double Area = 0.0;

	for (const FLinearColor& Color : Picture)
	{
		Area += Color.G;
	}

	return Area;
}

/**
 * How much a line and a surface of the same shape may differ in a texel: a line's edge is a ramp a texel wide, a
 * surface's the share of a disc round the texel, which reaches a little past it.
 */
static constexpr double LineToSurface = 0.06;

/**
 * Fails where a colour is not another, but for what floats lose.
 */
void TestShows(const TCHAR* const What, const FLinearColor& Color, const FLinearColor& Expected)
{
	if (!Color.Equals(Expected, 0.001f))
	{
		AddError(FString::Printf(TEXT("%s is %s, not %s"), What, *Color.ToString(), *Expected.ToString()));
	}
}

/**
 * Fails where two drawings do not look alike.
 */
void TestAlike(const TCHAR* const What, const TCHAR* const One, const TCHAR* const Other, const double Tolerance = 0.03)
{
	const TArray<FLinearColor> First = PictureOf(LayerOf(One));
	TestTrue(FString::Printf(TEXT("%s gives light"), What), AreaOf(First) > 1.0);
	const double Difference = DifferenceOf(First, PictureOf(LayerOf(Other)));

	if (Difference > Tolerance)
	{
		AddError(FString::Printf(TEXT("%s differs by %.3f"), What, Difference));
	}
}

/**
 * A layer with one effect, so many degrees into its cycle.
 */
static Perihelion::FScreenLayer With(Perihelion::FScreenLayer Layer, Perihelion::FScreenEffect Effect, const double Phase = 180.0)
{
	Effect.Phase = Phase;
	Layer.Effects = {Effect};

	return Layer;
}

/**
 * A generator's picture with hard edges, white on black, that stands still, changes across and up and ends on the face.
 */
static Perihelion::FScreenLayer Shape()
{
	Perihelion::FScreenLayer Layer{.Generator = Perihelion::EScreenGenerator::Polygon, .Palette = {FLinearColor::White}, .Cycle = {.Beats = 0.0}, .Count = 2, .Detail = 5, .Width = 0.8, .Softness = 0.0, .Glow = 0.0};
	Layer.Contrast = 0.1;

	return Layer;
}

/**
 * A drawing of a picture: every run of lit texels in a row is a rectangle of it.
 */
Perihelion::FScreenLayer TracedFrom(const TConstArrayView<FLinearColor> Picture)
{
	FString Path;

	for (int32 Down = 0; Down < Texels; ++Down)
	{
		int32 Start = -1;

		for (int32 Across = 0; Across <= Texels; ++Across)
		{
			const bool bIsLit = Across < Texels && At(Picture, Across, Down).G > 0.5f;

			if (bIsLit && Start < 0)
			{
				Start = Across;
			}
			else if (!bIsLit && Start >= 0)
			{
				Path += FString::Printf(TEXT("M%d %dH%dV%dH%dz"), Start, Down, Across, Down + 1, Start);
				Start = -1;
			}
		}
	}

	return LayerOf(FString::Printf(TEXT("<path fill=\"#fff\" d=\"%s\"/>"), *Path));
}

/**
 * Whether every texel round one is lit in a channel as that one is, so that no edge runs near it.
 */
static bool IsEvenRound(const TConstArrayView<FLinearColor> Picture, const int32 Across, const int32 Down, const int32 Channel)
{
	const bool bIsLit = At(Picture, Across, Down).Component(Channel) > 0.5f;

	for (int32 Near = 0; Near < 9; ++Near)
	{
		const int32 Row = Near / 3;

		if ((At(Picture, Across + Near % 3 - 1, Down + Row - 1).Component(Channel) > 0.5f) != bIsLit)
		{
			return false;
		}
	}

	return true;
}

/**
 * An effect with the first seed whose picture is as a Spec needs it;
 * where none of those tried is, it fails and gives the effect as it is.
 */
Perihelion::FScreenEffect Seeded(const Perihelion::FScreenEffect& Effect, const TCHAR* const Needed, const TFunctionRef<bool(const Perihelion::FScreenEffect& Tried)>& Suits)
{
	constexpr int32 Seeds = 64;
	Perihelion::FScreenEffect Tried = Effect;

	for (Tried.Seed = 0; Tried.Seed < Seeds; ++Tried.Seed)
	{
		if (Suits(Tried))
		{
			return Tried;
		}
	}

	AddError(FString::Printf(TEXT("none of the seeds 0 to %d %s"), Seeds - 1, Needed));

	return Effect;
}

/**
 * An effect with the first seed that throws a part of the generator's picture in view.
 */
Perihelion::FScreenEffect Throwing(const Perihelion::FScreenEffect& Effect)
{
	const TArray<FLinearColor> Plain = PictureOf(Shape());

	return Seeded(Effect, TEXT("throws anything of the generator's picture in view"), [&Plain](const Perihelion::FScreenEffect& Tried) {
		const TArray<FLinearColor> Thrown = PictureOf(With(Shape(), Tried));
		int32 Moved = 0;

		for (int32 Texel = 0; Texel < Plain.Num(); ++Texel)
		{
			Moved += (Plain[Texel].G > 0.5f) != (Thrown[Texel].G > 0.5f) ? 1 : 0;
		}

		return Moved > 2 * Texels;
	});
}

/**
 * Fails where an effect moves a drawing elsewhere than it moves the generator's picture the drawing was traced from.
 */
void TestMovesAlike(const Perihelion::FScreenEffect& Effect)
{
	const Perihelion::FScreenLayer Generator = Shape();
	const TArray<FLinearColor> Plain = PictureOf(Generator);
	const Perihelion::FScreenLayer Drawing = TracedFrom(Plain);
	const TArray<FLinearColor> Expected = PictureOf(With(Generator, Effect));
	const TArray<FLinearColor> Picture = PictureOf(With(Drawing, Effect));
	int32 Moved = 0;
	int32 Held = 0;
	int32 Wrong = 0;

	for (int32 Place = 0; Place < 3 * Texels * Texels; ++Place)
	{
		const int32 Channel = Place % 3;
		const int32 Across = Place / 3 % Texels;
		const int32 Down = Place / 3 / Texels;

		if (FMath::Min(Across, Down) < 1 || FMath::Max(Across, Down) > Texels - 2 || !IsEvenRound(Expected, Across, Down, Channel))
		{
			continue;
		}

		const bool bIsLit = At(Expected, Across, Down).Component(Channel) > 0.5f;
		const float Light = At(Picture, Across, Down).Component(Channel);
		++Held;
		Moved += bIsLit != (At(Plain, Across, Down).Component(Channel) > 0.5f) ? 1 : 0;
		Wrong += FMath::Abs(Light - (bIsLit ? 1.0f : 0.0f)) > 0.02f ? 1 : 0;
	}

	TestTrue(FString::Printf(TEXT("%d of %d places changed with seed %d"), Moved, Held, Effect.Seed), Held > Texels * Texels && Moved > 2 * Texels);
	TestEqual(FString::Printf(TEXT("places lit otherwise than the generator's with seed %d"), Effect.Seed), Wrong, 0);
}

END_DEFINE_SPEC(FScreenDrawingSpec)

void FScreenDrawingSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("fills surfaces under both rules"), [this]() {
		TestAlike(TEXT("a hole wound the other way"), TEXT("<path fill=\"#fff\" d=\"M8 8h48v48h-48zM20 20v24h24v-24z\"/>"), TEXT("<path fill=\"#fff\" fill-rule=\"evenodd\" d=\"M8 8h48v48h-48zM20 20h24v24h-24z\"/>"));
		TestAlike(TEXT("no hole wound the same way"), TEXT("<path fill=\"#fff\" d=\"M8 8h48v48h-48zM20 20h24v24h-24z\"/>"), TEXT("<rect fill=\"#fff\" x=\"8\" y=\"8\" width=\"48\" height=\"48\"/>"));
		const TArray<FLinearColor> Ring = PictureOf(LayerOf(TEXT("<path fill=\"#fff\" fill-rule=\"evenodd\" d=\"M8 8h48v48h-48zM20 20h24v24h-24z\"/>")));
		TestNearlyEqual(TEXT("its area"), AreaOf(Ring), 48.0 * 48.0 - 24.0 * 24.0, 1.0);
		TestEqual(TEXT("within it"), At(Ring, 32, 32).G, 0.0f);
	});

	It(TEXT("covers a texel by as much as the shape does"), [this]() {
		const TArray<FLinearColor> Disc = PictureOf(LayerOf(TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"20.3\"/>")));
		TestNearlyEqual(TEXT("a circle's area"), AreaOf(Disc), UE_DOUBLE_PI * 20.3 * 20.3, 4.0);
		TestNearlyEqual(TEXT("a texel cut at three tenths"), At(PictureOf(LayerOf(TEXT("<rect fill=\"#fff\" x=\"10.3\" y=\"10\" width=\"20\" height=\"20\"/>"))), 10, 20).G, 0.7f, 0.04f);
	});

	It(TEXT("draws lines with their caps, joins and dashes"), [this]() {
		TestAlike(TEXT("a flat end"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" d=\"M16 32h32\"/>"), TEXT("<rect fill=\"#fff\" x=\"16\" y=\"28\" width=\"32\" height=\"8\"/>"), LineToSurface);
		TestAlike(TEXT("a square end"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-linecap=\"square\" d=\"M16 32h32\"/>"), TEXT("<rect fill=\"#fff\" x=\"12\" y=\"28\" width=\"40\" height=\"8\"/>"), LineToSurface);
		TestAlike(TEXT("a round end"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-linecap=\"round\" d=\"M16 32h32\"/>"), TEXT("<rect fill=\"#fff\" x=\"12\" y=\"28\" width=\"40\" height=\"8\" rx=\"4\"/>"), LineToSurface);
		TestAlike(TEXT("a pointed corner"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" d=\"M16 48V16H48\"/>"), TEXT("<path fill=\"#fff\" d=\"M12 48V12H48V20H20V48z\"/>"), LineToSurface);
		TestAlike(TEXT("a cut corner"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" stroke-linejoin=\"bevel\" d=\"M16 48V16H48\"/>"), TEXT("<path fill=\"#fff\" d=\"M12 48V16L16 12H48V20H20V48z\"/>"), LineToSurface);
		TestAlike(TEXT("a corner past the limit"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" stroke-miterlimit=\"1\" d=\"M16 48V16H48\"/>"),
			TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" stroke-linejoin=\"bevel\" d=\"M16 48V16H48\"/>"));
		TestAlike(TEXT("dashes"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-dasharray=\"8 4\" stroke-dashoffset=\"4\" d=\"M8 32h40\"/>"), TEXT("<path fill=\"#fff\" d=\"M8 28h4v8h-4zM16 28h8v8h-8zM28 28h8v8h-8zM40 28h8v8h-8z\"/>"), LineToSurface);
		TestAlike(
			TEXT("dashes by a length of the path's own"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" pathLength=\"5\" stroke-dasharray=\"1\" d=\"M8 32h40\"/>"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-dasharray=\"8\" d=\"M8 32h40\"/>"));
		TestAlike(TEXT("dots"), TEXT("<path stroke=\"#fff\" stroke-width=\"12\" stroke-linecap=\"round\" stroke-dasharray=\"0 20\" d=\"M12 32h40.5\"/>"),
			TEXT("<g fill=\"#fff\"><circle cx=\"12\" cy=\"32\" r=\"6\"/><circle cx=\"32\" cy=\"32\" r=\"6\"/><circle cx=\"52\" cy=\"32\" r=\"6\"/></g>"), LineToSurface);
	});

	It(TEXT("draws a closed line as a browser does, dashed or not"), [this]() {
		TestAlike(TEXT("a dash that runs over the start turns there"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" stroke-dasharray=\"36 8\" d=\"M12 12H52V52H12z\"/>"),
			TEXT("<path fill=\"#fff\" d=\"M8 40V8H48V16H16V40zM48 16h8v36h-8zM8 48h36v8h-36z\"/>"), LineToSurface);
		TestAlike(TEXT("a dash that ends at the start stops there"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"8\" stroke-dasharray=\"60 40\" stroke-dashoffset=\"-40\" d=\"M12 12H52V52H12z\"/>"),
			TEXT("<path fill=\"#fff\" d=\"M48 12H56V56H32V48H48zM8 12h8v20h-8z\"/>"), LineToSurface);
		TestAlike(TEXT("two points have no ends"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-linecap=\"square\" d=\"M16 32H48z\"/>"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" d=\"M16 32H48\"/>"));
		TestAlike(TEXT("but joins"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-linejoin=\"round\" d=\"M16 32H48z\"/>"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" stroke-linecap=\"round\" d=\"M16 32H48\"/>"));
		TestAlike(TEXT("and are as long as the way there and back"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" pathLength=\"8\" stroke-dasharray=\"1\" d=\"M16 32H48z\"/>"), TEXT("<path stroke=\"#fff\" stroke-width=\"8\" d=\"M16 32H48\"/>"));
	});

	It(TEXT("gives the light that Chrome gives"), [this]() {
		/**
		 * The light of a texel, by the drawing's own units.
		 */
		struct FReference
		{
			/**
			 * Its place from the left.
			 */
			int32 Across;

			/**
			 * Its place from the top.
			 */
			int32 Down;

			/**
			 * Its light, linear.
			 */
			FLinearColor Light;
		};

		/**
		 * A drawing and what Chrome 159 makes of it, the mean light of the 8 by 8 pixels it draws for each unit.
		 */
		struct FCase
		{
			/**
			 * What it shows.
			 */
			const TCHAR* What;

			/**
			 * Its elements.
			 */
			const TCHAR* Elements;

			/**
			 * The light of some of its texels, on edges, inside them and beside them.
			 */
			TArray<FReference> References;
		};

		const FCase Cases[] = {
			{TEXT("a closed line with dashes"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"7\" stroke-dasharray=\"31 9\" stroke-dashoffset=\"5\" d=\"M14 11L53 19L41 54z\"/>"),
				{{10, 7, FLinearColor(1.0f, 1.0f, 1.0f)}, {30, 17, FLinearColor(0.922f, 0.922f, 0.922f)}, {46, 27, FLinearColor(0.591f, 0.591f, 0.591f)}, {34, 50, FLinearColor(0.299f, 0.299f, 0.299f)}, {31, 39, FLinearColor(1.0f, 1.0f, 1.0f)},
					{56, 15, FLinearColor(0.0f, 0.0f, 0.0f)}, {50, 39, FLinearColor(0.0f, 0.0f, 0.0f)}}},
			{TEXT("a closed line of two points"), TEXT("<path stroke=\"#fff\" stroke-width=\"9\" stroke-linecap=\"square\" stroke-linejoin=\"bevel\" d=\"M15 21L47 40z\"/>"),
				{{13, 16, FLinearColor(0.0f, 0.0f, 0.0f)}, {20, 20, FLinearColor(1.0f, 1.0f, 1.0f)}, {26, 32, FLinearColor(0.942f, 0.942f, 0.942f)}, {42, 34, FLinearColor(1.0f, 1.0f, 1.0f)}, {50, 37, FLinearColor(0.0f, 0.0f, 0.0f)}}},
			{TEXT("a star under the even-odd rule"), TEXT("<path fill=\"#fff\" fill-rule=\"evenodd\" d=\"M32 5L49 57L5 25H59L15 57z\"/>"),
				{{36, 17, FLinearColor(0.077f, 0.077f, 0.077f)}, {18, 34, FLinearColor(0.774f, 0.774f, 0.774f)}, {41, 51, FLinearColor(0.514f, 0.514f, 0.514f)}, {41, 26, FLinearColor(1.0f, 1.0f, 1.0f)}, {32, 32, FLinearColor(0.0f, 0.0f, 0.0f)}}},
			{TEXT("a line with sharp corners"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"6\" d=\"M9 54L20 12L31 50L44 22L55 53\"/>"),
				{{18, 6, FLinearColor(0.636f, 0.636f, 0.636f)}, {43, 15, FLinearColor(0.271f, 0.271f, 0.271f)}, {9, 41, FLinearColor(0.802f, 0.802f, 0.802f)}, {6, 51, FLinearColor(0.42f, 0.42f, 0.42f)}, {33, 42, FLinearColor(1.0f, 1.0f, 1.0f)},
					{29, 23, FLinearColor(0.0f, 0.0f, 0.0f)}}},
			{TEXT("a gradient that mirrors, after its shape, in the colours round it"),
				TEXT("<g color=\"red\"><rect fill=\"url(#g)\" x=\"7\" y=\"9\" width=\"50\" height=\"46\"/><linearGradient id=\"g\" stop-color=\"#0f0\" x2=\".4\" y2=\".3\" spreadMethod=\"reflect\"><stop stop-color=\"currentColor\"/><stop offset=\"1\" "
					 "stop-color=\"inherit\"/></linearGradient></g>"),
				{{21, 29, FLinearColor(0.001f, 0.978f, 0.0f)}, {37, 13, FLinearColor(0.009f, 0.801f, 0.0f)}, {47, 22, FLinearColor(0.378f, 0.102f, 0.0f)}, {17, 41, FLinearColor(0.028f, 0.632f, 0.0f)}, {27, 50, FLinearColor(0.505f, 0.056f, 0.0f)}}},
			{TEXT("a gradient out from a point beside its middle"),
				TEXT("<radialGradient id=\"r\" cx=\".45\" cy=\".5\" r=\".4\" fx=\".3\" fy=\".35\"><stop stop-color=\"#ff0\"/><stop offset=\".6\" stop-color=\"#08f\"/><stop offset=\"1\" stop-color=\"#103\"/></radialGradient><ellipse "
					 "fill=\"url(#r)\" cx=\"32\" cy=\"32\" rx=\"27\" ry=\"19\" transform=\"rotate(20 32 32)\"/>"),
				{{22, 18, FLinearColor(0.005f, 0.264f, 0.868f)}, {12, 25, FLinearColor(0.002f, 0.098f, 0.473f)}, {43, 30, FLinearColor(0.002f, 0.096f, 0.468f)}, {27, 43, FLinearColor(0.004f, 0.024f, 0.173f)}, {47, 24, FLinearColor(0.006f, 0.0f, 0.033f)}}},
			{TEXT("a group that fades as one"), TEXT("<g opacity=\".6\"><circle fill=\"#f80\" cx=\"24\" cy=\"30\" r=\"17\"/><path fill=\"none\" stroke=\"#0af\" stroke-width=\"8\" d=\"M10 50C24 8 44 60 56 14\"/></g>"),
				{{51, 15, FLinearColor(0.0f, 0.072f, 0.172f)}, {41, 30, FLinearColor(0.0f, 0.074f, 0.178f)}, {28, 22, FLinearColor(0.319f, 0.082f, 0.0f)}, {21, 35, FLinearColor(0.0f, 0.133f, 0.319f)}, {7, 42, FLinearColor(0.0f, 0.0f, 0.0f)}}},
			{TEXT("an arc with round dashes that counts as another length"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"5\" stroke-linecap=\"round\" pathLength=\"11.4\" stroke-dasharray=\"1 1\" d=\"M10 40a22 16 -20 1144-9\"/>"),
				{{32, 20, FLinearColor(0.965f, 0.965f, 0.965f)}, {10, 28, FLinearColor(0.074f, 0.074f, 0.074f)}, {8, 36, FLinearColor(1.0f, 1.0f, 1.0f)}, {52, 28, FLinearColor(1.0f, 1.0f, 1.0f)}, {9, 31, FLinearColor(0.0f, 0.0f, 0.0f)}}},
		};

		for (const FCase& Case : Cases)
		{
			const TArray<FLinearColor> Picture = PictureOf(LayerOf(Case.Elements));

			for (const FReference& Reference : Case.References)
			{
				// Chrome's pixel is a square and a texel's a disc a
				// little larger, so an edge differs by some hundredths.
				const FLinearColor Light = At(Picture, Reference.Across, Reference.Down);

				if (!Light.Equals(Reference.Light, 0.045f))
				{
					AddError(FString::Printf(TEXT("%s is %s at %d, %d, not %s"), Case.What, *Light.ToString(), Reference.Across, Reference.Down, *Reference.Light.ToString()));
				}
			}
		}
	});

	It(TEXT("draws every shape as its path"), [this]() {
		TestAlike(TEXT("a circle"), TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"20\"/>"), TEXT("<path fill=\"#fff\" d=\"M12 32a20 20 0 0 1 40 0a20 20 0 0 1-40 0\"/>"));
		TestAlike(TEXT("an ellipse"), TEXT("<ellipse fill=\"#fff\" cx=\"32\" cy=\"32\" rx=\"24\" ry=\"12\"/>"), TEXT("<circle fill=\"#fff\" r=\"12\" transform=\"translate(32 32) scale(2 1)\"/>"));
		TestAlike(TEXT("a polygon"), TEXT("<polygon fill=\"#fff\" points=\"8,8 56,8 32,56\"/>"), TEXT("<path fill=\"#fff\" d=\"M8 8H56L32 56\"/>"));
		TestAlike(TEXT("a polyline"), TEXT("<polyline fill=\"none\" stroke=\"#fff\" stroke-width=\"4\" points=\"8 8 56 8 32 56\"/>"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"4\" d=\"M8 8H56L32 56\"/>"));
		TestAlike(TEXT("a quadratic curve"), TEXT("<path fill=\"#fff\" d=\"M8 56Q32-24 56 56\"/>"), TEXT("<path fill=\"#fff\" d=\"M8 56C24 2.6667 40 2.6667 56 56\"/>"));
		TestAlike(TEXT("relative steps"), TEXT("<path fill=\"#fff\" d=\"m8 56q24-80 48 0h-8v-4l-4 4c-8-8-16-8-24 0z\"/>"), TEXT("<path fill=\"#fff\" d=\"M8 56Q32-24 56 56H48V52L44 56C36 48 28 48 20 56Z\"/>"));
		TestAlike(TEXT("curves that go on"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"4\" d=\"M8 20Q20 4 32 20T56 20M8 44C8 28 32 28 32 44S56 60 56 44\"/>"),
			TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"4\" d=\"M8 20Q20 4 32 20Q44 36 56 20M8 44C8 28 32 28 32 44C32 60 56 60 56 44\"/>"));
		TestAlike(TEXT("arcs with their flags run together"), TEXT("<path fill=\"#fff\" d=\"M12 32a20 20 0 0140 0a20 20 0 01-40 0\"/>"), TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"20\"/>"));
	});

	It(TEXT("carries out transforms, on lines too"), [this]() {
		TestAlike(TEXT("a list of them"), TEXT("<rect fill=\"#fff\" width=\"10\" height=\"20\" transform=\"translate(40 12) rotate(90) scale(2 1)\"/>"), TEXT("<rect fill=\"#fff\" x=\"20\" y=\"12\" width=\"20\" height=\"20\"/>"));
		TestAlike(TEXT("groups in groups"), TEXT("<g transform=\"translate(8 8)\"><g transform=\"scale(2)\"><rect fill=\"#fff\" width=\"10\" height=\"10\"/></g></g>"), TEXT("<rect fill=\"#fff\" x=\"8\" y=\"8\" width=\"20\" height=\"20\"/>"));
		TestAlike(TEXT("a line stretched one way"), TEXT("<path fill=\"none\" stroke=\"#fff\" stroke-width=\"4\" transform=\"scale(1 4)\" d=\"M16 12V4H48V12\"/>"), TEXT("<path fill=\"#fff\" d=\"M14 48V8H50V48H46V24H18V48z\"/>"), LineToSurface);
	});

	It(TEXT("runs both gradients as the standard says"), [this]() {
		const TArray<FLinearColor> Across = PictureOf(LayerOf(TEXT("<linearGradient id=\"g\"><stop stop-color=\"#000\"/><stop offset=\"1\" stop-color=\"#fff\"/></linearGradient><rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>")));
		// Colours are mixed as the file has them, not by their light.
		TestNearlyEqual(TEXT("a quarter along"), At(Across, 16, 32).G, FLinearColor::FromSRGBColor(FColor(66, 66, 66)).G, 0.01f);
		TestAlike(TEXT("one in the drawing's units"),
			TEXT("<linearGradient id=\"g\" gradientUnits=\"userSpaceOnUse\" x1=\"8\" x2=\"56\"><stop stop-color=\"red\"/><stop offset=\"1\" stop-color=\"#0f0\"/></linearGradient><rect fill=\"url(#g)\" x=\"8\" y=\"8\" width=\"48\" height=\"48\"/>"),
			TEXT("<linearGradient id=\"g\"><stop stop-color=\"red\"/><stop offset=\"1\" stop-color=\"#0f0\"/></linearGradient><rect fill=\"url(#g)\" x=\"8\" y=\"8\" width=\"48\" height=\"48\"/>"));
		TestAlike(TEXT("one that mirrors"), TEXT("<linearGradient id=\"g\" x2=\".5\" spreadMethod=\"reflect\"><stop stop-color=\"#fff\"/><stop offset=\"1\"/></linearGradient><rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>"),
			TEXT("<linearGradient id=\"g\"><stop stop-color=\"#fff\"/><stop offset=\".5\"/><stop offset=\"1\" stop-color=\"#fff\"/></linearGradient><rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>"));
		const TArray<FLinearColor> Round = PictureOf(LayerOf(TEXT("<radialGradient id=\"g\"><stop stop-color=\"#fff\"/><stop offset=\"1\"/></radialGradient><rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>")));
		TestTrue(TEXT("light in the middle"), At(Round, 32, 32).G > 0.9f);
		TestNearlyEqual(TEXT("the same all round"), At(Round, 48, 32).G, At(Round, 32, 48).G, 0.01f);
		TestEqual(TEXT("its end at the corner"), At(Round, 1, 1).G, 0.0f);
	});

	It(TEXT("takes a gradient's colours from the elements round it, wherever it stands"), [this]() {
		const FString Shape = TEXT("<rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>");
		const FString Gradient = TEXT("<linearGradient id=\"g\" stop-color=\"#0f0\"><stop stop-color=\"currentColor\"/><stop offset=\"1\" stop-color=\"inherit\"/></linearGradient>");
		const TArray<FLinearColor> After = PictureOf(LayerOf(FString::Printf(TEXT("<g color=\"red\">%s%s</g>"), *Shape, *Gradient)));
		TestTrue(TEXT("red to green"), At(After, 0, 32).R > 0.9f && At(After, 63, 32).G > 0.9f);
		TestTrue(TEXT("before the shape as after it"), DifferenceOf(After, PictureOf(LayerOf(FString::Printf(TEXT("<g color=\"red\">%s%s</g>"), *Gradient, *Shape)))) < 0.001);
	});

	It(TEXT("fades a group as one"), [this]() {
		TestAlike(TEXT("two surfaces in it"), TEXT("<g opacity=\".5\" fill=\"#fff\"><rect x=\"8\" y=\"8\" width=\"30\" height=\"48\"/><rect x=\"26\" y=\"8\" width=\"30\" height=\"48\"/></g>"),
			TEXT("<rect fill=\"#fff\" fill-opacity=\".5\" x=\"8\" y=\"8\" width=\"48\" height=\"48\"/>"));
		const TArray<FLinearColor> Apart = PictureOf(LayerOf(TEXT("<g fill=\"#fff\" fill-opacity=\".5\"><rect x=\"8\" y=\"8\" width=\"30\" height=\"48\"/><rect x=\"26\" y=\"8\" width=\"30\" height=\"48\"/></g>")));
		TestTrue(TEXT("but each by itself where only the fills fade"), At(Apart, 32, 32).G > At(Apart, 12, 32).G + 0.1f);
	});

	It(TEXT("paints later shapes over earlier ones, without their colour at a shared edge"), [this]() {
		const TArray<FLinearColor> Over = PictureOf(LayerOf(TEXT("<rect fill=\"red\" width=\"64\" height=\"64\"/><rect fill=\"#0f0\" x=\"16\" width=\"48\" height=\"64\"/>")));
		TestShows(TEXT("hidden"), At(Over, 32, 32), FLinearColor(0.0f, 1.0f, 0.0f));
		TestShows(TEXT("open"), At(Over, 8, 32), FLinearColor(1.0f, 0.0f, 0.0f));
	});

	It(TEXT("stays sharp at every size"), [this]() {
		for (const double Scale : {0.05, 0.3, 1.0, 5.0, 20.0})
		{
			FScreenLayer Layer = LayerOf(TEXT("<path fill=\"#fff\" d=\"M32 32V0H64V64H32z\"/>"));
			Layer.Place = {.Position = FVector2D(0.007, 0.0), .Scale = Scale};
			const TArray<FLinearColor> Picture = PictureOf(Layer);
			int32 Part = 0;
			double Lit = 0.0;

			for (int32 Across = 0; Across < Texels; ++Across)
			{
				const float Light = At(Picture, Across, 32).G;
				Part += Light > 0.02f && Light < 0.98f ? 1 : 0;
				Lit += Light;
			}

			TestTrue(FString::Printf(TEXT("at %g only the texels an edge cuts are half lit"), Scale), Part <= 2);
			// Its left edge stands in the middle, its right one where the size puts it.
			TestNearlyEqual(FString::Printf(TEXT("texels lit at %g"), Scale), Lit, 32.0 * FMath::Min(Scale, 1.0) - (Scale < 1.0 ? 0.0 : 32.0 * 0.007), 0.25);
		}
	});

	It(TEXT("keeps the outline of a part where a denser one lies nearer by"), [this]() {
		FString Dense;

		for (int32 Index = 0; Index < 12; ++Index)
		{
			Dense += TEXT("<circle fill=\"red\" cx=\"29.7\" cy=\"32\" r=\".8\"/>");
		}

		/**
		 * The green rectangle's outline, eight times as large, after other shapes.
		 */
		const auto OutlineAfter = [this](const FString& Others) {
			FScreenLayer Layer = LayerOf(Others + TEXT("<rect fill=\"#0f0\" x=\"32\" y=\"26\" width=\"26\" height=\"12\"/>"));
			Layer.Place.Scale = 8.0;
			Layer.DrawingLook.Outline = 20.0;
			Layer.DrawingLook.Fill = 0.0;
			TArray<FLinearColor> Picture = PictureOf(Layer);

			for (FLinearColor& Color : Picture)
			{
				Color.R = 0.0f;
			}

			return Picture;
		};
		const TArray<FLinearColor> Alone = OutlineAfter(FString());
		TestTrue(TEXT("it is wide"), At(Alone, 30, 32).G > 0.9f && At(Alone, 34, 32).G > 0.9f);
		TestTrue(TEXT("nothing of it is missing"), DifferenceOf(OutlineAfter(Dense), Alone) < 0.01);
	});

	It(TEXT("keeps a hairline's light while it moves"), [this]() {
		double Least = UE_DOUBLE_BIG_NUMBER;
		double Most = 0.0;

		for (int32 Step = 0; Step < 32; ++Step)
		{
			FScreenLayer Layer = LayerOf(TEXT("<path stroke=\"#fff\" stroke-width=\".2\" d=\"M32 8V56\"/>"));
			Layer.Place = {.Position = FVector2D(Step * 0.0031, 0.0), .Scale = 0.5, .Rotation = 7.0};
			const double Light = AreaOf(PictureOf(Layer));
			Least = FMath::Min(Least, Light);
			Most = FMath::Max(Most, Light);
		}

		// It is a tenth of a texel wide and 24 long.
		TestNearlyEqual(TEXT("its light"), Least, 2.4, 0.1);
		TestTrue(FString::Printf(TEXT("between %.2f and %.2f it does not flicker"), Least, Most), Most < 1.03 * Least);
	});

	It(TEXT("draws the lines on by Draw, together or in turn"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<path stroke=\"#fff\" stroke-width=\"8\" d=\"M8 16h48\"/><path stroke=\"#fff\" stroke-width=\"8\" d=\"M8 48h48\"/>"));
		const double Whole = AreaOf(PictureOf(Layer));
		Layer.DrawingLook.Draw = 0.5;
		const TArray<FLinearColor> Together = PictureOf(Layer);
		TestNearlyEqual(TEXT("half of each"), AreaOf(Together), 0.5 * Whole, 2.0);
		TestTrue(TEXT("from its start"), At(Together, 16, 48).G > 0.9f && At(Together, 48, 48).G < 0.1f);
		Layer.DrawingLook.DrawOrder = EScreenDrawOrder::InTurn;
		const TArray<FLinearColor> InTurn = PictureOf(Layer);
		TestTrue(TEXT("the first before the second"), At(InTurn, 48, 16).G > 0.9f && At(InTurn, 16, 48).G < 0.1f);
		Layer.DrawingLook.Draw = 0.0;
		TestEqual(TEXT("nothing"), AreaOf(PictureOf(Layer)), 0.0);
	});

	It(TEXT("runs a light along the lines once in a cycle"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<circle fill=\"none\" stroke=\"#fff\" stroke-width=\"6\" cx=\"32\" cy=\"32\" r=\"24\"/>"));
		Layer.DrawingLook.Trace = 0.25;
		const TArray<FLinearColor> First = PictureOf(Layer, 0.0);
		TestTrue(TEXT("a part of the line"), AreaOf(First) > 20.0 && AreaOf(First) < 0.3 * UE_DOUBLE_TWO_PI * 24.0 * 6.0);
		TestTrue(TEXT("moves on"), DifferenceOf(First, PictureOf(Layer, 1.0)) > 0.5);
		TestTrue(TEXT("and comes round"), DifferenceOf(First, PictureOf(Layer, 4.0)) < 0.01);
	});

	It(TEXT("shows a surface by its fill, its outline or both"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#fff\" x=\"20\" y=\"20\" width=\"24\" height=\"24\"/>"));
		Layer.DrawingLook.Fill = 0.25;
		TestNearlyEqual(TEXT("dimmed"), At(PictureOf(Layer), 32, 32).G, 0.25f, 0.01f);
		Layer.DrawingLook.Fill = 0.0;
		// A drawing is outlined as far as its cells reach, which is a texel and a half here at twice its size.
		Layer.Place.Scale = 2.0;
		Layer.DrawingLook.Outline = 4.0;
		const TArray<FLinearColor> Outline = PictureOf(Layer);
		TestEqual(TEXT("within it"), At(Outline, 32, 32).G, 0.0f);
		// Four LEDs are two texels.
		TestNearlyEqual(TEXT("the outline's area"), AreaOf(Outline), 4.0 * 48.0 * 2.0, 8.0);
	});

	It(TEXT("uncovers the drawing across or from its centre"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#fff\" width=\"64\" height=\"64\"/>"));
		Layer.DrawingLook.Reveal = 0.5;
		const TArray<FLinearColor> Across = PictureOf(Layer);
		TestTrue(TEXT("from the left"), At(Across, 8, 32).G > 0.9f && At(Across, 56, 32).G < 0.1f);
		Layer.DrawingLook.RevealAngle = 90.0;
		const TArray<FLinearColor> Up = PictureOf(Layer);
		TestTrue(TEXT("from below"), At(Up, 32, 56).G > 0.9f && At(Up, 32, 8).G < 0.1f);
		Layer.DrawingLook.RevealKind = EScreenReveal::FromCentre;
		const TArray<FLinearColor> Out = PictureOf(Layer);
		TestTrue(TEXT("from the centre"), At(Out, 32, 32).G > 0.9f && At(Out, 2, 2).G < 0.1f);
		Layer.DrawingLook.Reveal = 0.0;
		TestEqual(TEXT("nothing"), AreaOf(PictureOf(Layer)), 0.0);
	});

	It(TEXT("uncovers the glow past the view box with the box's nearest place, hidden at 0, whole at 1 and even between"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#fff\" x=\"2\" y=\"2\" width=\"60\" height=\"60\"/>"));
		Layer.Glow = 1.0;
		// The box takes the middle half of the face, so its glow has room all round.
		Layer.Place.Scale = 0.5;
		const TArray<FLinearColor> Whole = PictureOf(Layer);
		TestTrue(TEXT("it glows past the box on both sides"), At(Whole, 13, 32).G > 0.02f && At(Whole, 50, 32).G > 0.02f);

		for (const EScreenReveal Kind : {EScreenReveal::Across, EScreenReveal::FromCentre})
		{
			for (const double Softness : {0.0, 1.0})
			{
				const FString Which = FString::Printf(TEXT(" by kind %d with the softness %.0f"), static_cast<int32>(Kind), Softness);
				Layer.DrawingLook.RevealKind = Kind;
				Layer.Softness = Softness;
				Layer.DrawingLook.Reveal = 0.0;
				TestEqual(TEXT("light at 0") + Which, AreaOf(PictureOf(Layer)), 0.0);
				Layer.DrawingLook.Reveal = 0.99999;
				const double Jump = DifferenceOf(PictureOf(Layer), Whole);
				TestTrue(FString::Printf(TEXT("a jump of %.3f into the whole%s"), Jump, *Which), Jump < 0.01);
			}

			// Soft, no place changes by more in a small step than the edge's own slope.
			TArray<FLinearColor> Before;
			Before.Init(FLinearColor::Black, Texels * Texels);

			for (int32 Step = 1; Step <= 50; ++Step)
			{
				Layer.DrawingLook.Reveal = Step / 50.0;
				const TArray<FLinearColor> Now = PictureOf(Layer);
				const double Jump = DifferenceOf(Now, Before);
				TestTrue(FString::Printf(TEXT("a jump of %.3f at %.2f by kind %d"), Jump, Layer.DrawingLook.Reveal, static_cast<int32>(Kind)), Jump < 0.1);
				Before = Now;
			}
		}

		Layer.DrawingLook.RevealKind = EScreenReveal::Across;
		Layer.Softness = 0.0;
		Layer.DrawingLook.Reveal = 0.5;
		const TArray<FLinearColor> Half = PictureOf(Layer);
		TestNearlyEqual(TEXT("the glow left of the box at a half"), At(Half, 13, 32).G, At(Whole, 13, 32).G, 0.001f);
		TestEqual(TEXT("and right of it"), At(Half, 50, 32).G, 0.0f);
	});

	It(TEXT("takes the palette for a drawing of one colour and the file's colours for any other"), [this]() {
		FScreenLayer One = LayerOf(TEXT("<rect width=\"64\" height=\"64\"/>"));
		One.DrawingLook.Paint.Reset();
		One.Palette = {FLinearColor(1.0f, 0.5f, 0.0f)};
		TestShows(TEXT("a black logo"), At(PictureOf(One), 32, 32), One.Palette[0]);
		FScreenLayer Two = LayerOf(TEXT("<rect fill=\"red\" width=\"64\" height=\"32\"/><rect fill=\"#0f0\" y=\"32\" width=\"64\" height=\"32\"/>"));
		Two.DrawingLook.Paint.Reset();
		Two.Palette = {FLinearColor(0.0f, 0.0f, 1.0f)};
		TestShows(TEXT("a drawing of two"), At(PictureOf(Two), 32, 16), FLinearColor(1.0f, 0.0f, 0.0f));
		Two.DrawingLook.Paint = EScreenDrawingPaint::Luminance;
		Two.Palette = {FLinearColor::Black, FLinearColor::White};
		const TArray<FLinearColor> Light = PictureOf(Two);
		TestTrue(TEXT("by their light green is the paler"), At(Light, 32, 48).R > At(Light, 32, 16).R + 0.1f);
	});

	It(TEXT("changes single elements, those within a group with it"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<g id=\"both\"><rect id=\"left\" fill=\"red\" width=\"32\" height=\"64\"/><rect fill=\"red\" x=\"32\" width=\"32\" height=\"64\"/></g>"));
		Layer.DrawingLook.Elements = {{.Id = TEXT("left"), .Color = FLinearColor(0.0f, 1.0f, 0.0f), .Level = 0.5}, {.Id = TEXT("both"), .Color = FLinearColor(0.0f, 0.0f, 1.0f), .Level = 0.5}, {.Id = TEXT("none"), .Level = 0.0}};
		const TArray<FLinearColor> Picture = PictureOf(Layer);
		TestShows(TEXT("the inner colour and both levels"), At(Picture, 16, 32), FLinearColor(0.0f, 0.25f, 0.0f));
		TestShows(TEXT("the group's own"), At(Picture, 48, 32), FLinearColor(0.0f, 0.0f, 0.5f));
		FScreenLayer Lines = LayerOf(TEXT("<path id=\"a\" stroke=\"#fff\" stroke-width=\"8\" d=\"M8 16h48\"/><path stroke=\"#fff\" stroke-width=\"8\" d=\"M8 48h48\"/>"));
		Lines.DrawingLook.Elements = {{.Id = TEXT("a"), .Draw = 0.5}};
		const TArray<FLinearColor> Drawn = PictureOf(Lines);
		TestTrue(TEXT("one line drawn half"), At(Drawn, 48, 16).G < 0.1f && At(Drawn, 48, 48).G > 0.9f);
	});

	Describe(TEXT("fades an element with several parts as one"), [this]() {
		/**
		 * Two white lines that cross in the middle, in a group with an `id` and what else is given.
		 */
		const auto Crossing = [this](const TCHAR* const Given = TEXT("")) {
			return LayerOf(FString::Printf(TEXT("<g id=\"cross\" fill=\"none\" stroke=\"#fff\" stroke-width=\"8\"%s><path d=\"M8 32H56\"/><path d=\"M32 8V56\"/></g>"), Given));
		};

		/**
		 * A layer with its element shown at a level.
		 */
		const auto Dimmed = [](FScreenLayer Layer, const TCHAR* const Id, const double Level) {
			Layer.DrawingLook.Elements = {{.Id = Id, .Level = Level}};

			return Layer;
		};

		/**
		 * A picture at a share of its light.
		 */
		const auto ShareOf = [](TArray<FLinearColor> Picture, const float Share) {
			for (FLinearColor& Color : Picture)
			{
				Color *= Share;
			}

			return Picture;
		};

		It(TEXT("evenly where its lines cross"), [this, Crossing, Dimmed, ShareOf]() {
			for (const float Level : {0.75f, 0.5f, 0.1f})
			{
				const double Difference = DifferenceOf(PictureOf(Dimmed(Crossing(), TEXT("cross"), Level)), ShareOf(PictureOf(Crossing()), Level));
				TestTrue(FString::Printf(TEXT("at %g it differs by %.4f from the whole at that light"), Level, Difference), Difference < 0.002);
			}

			TestTrue(TEXT("at 0 nothing of it is left"), AreaOf(PictureOf(Dimmed(Crossing(), TEXT("cross"), 0.0))) == 0.0);
		});

		It(TEXT("a surface and the line round it too"), [this, Dimmed, ShareOf]() {
			const FScreenLayer Whole = LayerOf(TEXT("<circle id=\"disc\" fill=\"red\" stroke=\"#0f0\" stroke-width=\"12\" cx=\"32\" cy=\"32\" r=\"18\"/>"));
			TestTrue(TEXT("no red shows through the line"), DifferenceOf(PictureOf(Dimmed(Whole, TEXT("disc"), 0.5)), ShareOf(PictureOf(Whole), 0.5f)) < 0.002);
		});

		It(TEXT("over what lies beneath it"), [this, Dimmed]() {
			const FScreenLayer Whole = LayerOf(TEXT("<rect fill=\"#00f\" width=\"64\" height=\"64\"/><g id=\"top\" fill=\"red\"><rect y=\"8\" width=\"64\" height=\"32\"/><rect y=\"24\" width=\"64\" height=\"32\"/></g>"));
			const TArray<FLinearColor> Picture = PictureOf(Dimmed(Whole, TEXT("top"), 0.5));
			TestShows(TEXT("where one is"), At(Picture, 32, 12), FLinearColor(0.5f, 0.0f, 0.5f));
			TestShows(TEXT("where both are"), At(Picture, 32, 32), FLinearColor(0.5f, 0.0f, 0.5f));
			TestShows(TEXT("where neither is"), At(Picture, 32, 60), FLinearColor(0.0f, 0.0f, 1.0f));
		});

		It(TEXT("with an opacity of the text's own"), [this, Crossing, Dimmed, ShareOf]() {
			const FScreenLayer Faint = Crossing(TEXT(" opacity=\".5\""));
			TestTrue(TEXT("the same element's"), DifferenceOf(PictureOf(Dimmed(Faint, TEXT("cross"), 0.5)), ShareOf(PictureOf(Faint), 0.5f)) < 0.002);
			const FScreenLayer Within =
				LayerOf(TEXT("<g id=\"all\" fill=\"#fff\"><g opacity=\".5\"><rect x=\"8\" y=\"8\" width=\"30\" height=\"30\"/><rect x=\"20\" y=\"20\" width=\"30\" height=\"30\"/></g><rect x=\"40\" y=\"40\" width=\"16\" height=\"16\"/></g>"));
			TestTrue(TEXT("one's within it"), DifferenceOf(PictureOf(Dimmed(Within, TEXT("all"), 0.5)), ShareOf(PictureOf(Within), 0.5f)) < 0.002);
		});

		It(TEXT("elements within each other, however deep"), [this]() {
			FScreenLayer Layer =
				LayerOf(TEXT("<g id=\"a\" fill=\"#fff\"><rect width=\"8\" height=\"64\"/><g id=\"b\"><rect x=\"8\" width=\"8\" height=\"64\"/><g id=\"c\"><rect x=\"16\" width=\"8\" height=\"64\"/><g id=\"d\"><rect x=\"24\" width=\"8\" height=\"64\"/>")
						TEXT("<g id=\"e\"><rect x=\"32\" width=\"8\" height=\"64\"/><g id=\"f\"><rect x=\"40\" width=\"8\" height=\"64\"/><rect x=\"48\" width=\"8\" height=\"64\"/></g></g></g></g></g></g>"));

			for (const TCHAR* const Id : {TEXT("f"), TEXT("a"), TEXT("e"), TEXT("b"), TEXT("d"), TEXT("c")})
			{
				Layer.DrawingLook.Elements.Add({.Id = Id, .Level = 0.8});
			}

			const TArray<FLinearColor> Picture = PictureOf(Layer);

			for (int32 Depth = 1; Depth <= 6; ++Depth)
			{
				TestNearlyEqual(FString::Printf(TEXT("%d of them"), Depth), At(Picture, 8 * Depth - 4, 32).G, FMath::Pow(0.8f, Depth), 0.002f);
			}
		});

		It(TEXT("with its glow, which no line lets through more than another"), [this, Crossing, Dimmed]() {
			FScreenLayer Whole = Crossing();
			Whole.Glow = 1.0;
			const TArray<FLinearColor> Picture = PictureOf(Dimmed(Whole, TEXT("cross"), 0.5));
			TestNearlyEqual(TEXT("where the lines cross as along one"), At(Picture, 32, 32).G, At(Picture, 14, 32).G, 0.005f);
			TestNearlyEqual(TEXT("and along the other"), At(Picture, 32, 32).G, At(Picture, 32, 14).G, 0.005f);
			const float Beside = At(Picture, 26, 26).G;
			TestTrue(FString::Printf(TEXT("beside them it glows (%.4f), and less than undimmed"), Beside), Beside > 0.05f && Beside < At(PictureOf(Whole), 26, 26).G);
		});

		It(TEXT("without taking the glow of what lies beneath it as if it were whole"), [this, Dimmed]() {
			FScreenLayer Whole = LayerOf(TEXT("<path stroke=\"red\" stroke-width=\"4\" d=\"M28 0V64\"/><g id=\"top\"><rect x=\"32\" y=\"8\" width=\"24\" height=\"32\"/><rect x=\"32\" y=\"24\" width=\"24\" height=\"32\"/></g>"));
			Whole.Glow = 1.0;
			const float Free = At(PictureOf(Dimmed(Whole, TEXT("top"), 0.0)), 35, 32).R;
			TestTrue(TEXT("the line glows there"), Free > 0.05f);
			TestNearlyEqual(TEXT("half of it under both dark surfaces"), At(PictureOf(Dimmed(Whole, TEXT("top"), 0.5)), 35, 32).R, 0.5f * Free, 0.02f * Free);
			TestNearlyEqual(TEXT("and under one"), At(PictureOf(Dimmed(Whole, TEXT("top"), 0.5)), 35, 14).R, 0.5f * Free, 0.02f * Free);
		});

		It(TEXT("in each picture of an echo as it was then"), [this, Crossing, Dimmed, ShareOf]() {
			FScreenLayer Layer = Dimmed(Crossing(), TEXT("cross"), 0.0);
			Layer.Effects = {{.Kind = EScreenEffect::Echo, .Amount = 0.5, .Size = 0.1, .Count = 2}};
			Layer.DrawingBefore = {{.Look = Dimmed(Crossing(), TEXT("cross"), 0.5).DrawingLook}};
			TestTrue(TEXT("gone now, half as light a picture ago"), DifferenceOf(PictureOf(Layer), ShareOf(PictureOf(Crossing()), 0.25f)) < 0.002);
		});
	});

	It(TEXT("glows round the drawing, as one light and only where it is not"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<g fill=\"#fff\"><rect x=\"8\" y=\"16\" width=\"20\" height=\"32\"/><rect x=\"36\" y=\"16\" width=\"20\" height=\"32\"/></g>"));
		Layer.Glow = 1.0;
		const TArray<FLinearColor> Picture = PictureOf(Layer);
		TestEqual(TEXT("within a surface"), At(Picture, 16, 32).G, 1.0f);
		TestTrue(TEXT("less the farther"), At(Picture, 18, 12).G > At(Picture, 18, 6).G && At(Picture, 18, 6).G > 0.0f);

		for (int32 Across = 29; Across < 35; ++Across)
		{
			// Halfway between the two a light that only the nearer gives has a fold.
			const float Bend = At(Picture, Across - 1, 12).G - 2.0f * At(Picture, Across, 12).G + At(Picture, Across + 1, 12).G;
			TestTrue(FString::Printf(TEXT("no seam at %d (%.4f)"), Across, Bend), FMath::Abs(Bend) < 0.02f);
		}
	});

	It(TEXT("lets a line glow on the surface beneath it, evenly along the line"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#004\" width=\"64\" height=\"64\"/><path stroke=\"red\" stroke-width=\"2\" d=\"M0 32H64\"/>"));
		Layer.Glow = 1.0;
		Layer.DrawingLook.Fill = 0.0;
		Layer.DrawingLook.Outline = 1.0;
		const TArray<FLinearColor> Picture = PictureOf(Layer);
		const float Light = At(Picture, 32, 27).R;
		TestTrue(FString::Printf(TEXT("the line's red beside it (%.4f)"), Light), Light > 0.05f && Light > At(Picture, 32, 23).R);

		for (int32 Across = 20; Across < 44; ++Across)
		{
			TestNearlyEqual(FString::Printf(TEXT("the same at %d"), Across), At(Picture, Across, 27).R, Light, 0.01f);
		}
	});

	It(TEXT("glows on a dark ground of its own as on none"), [this]() {
		const FString Lines = TEXT("<g fill=\"none\" stroke-width=\"2\"><circle stroke=\"#fff\" cx=\"32\" cy=\"32\" r=\"14\"/><path stroke=\"#4af\" d=\"M12 12L52 52\"/></g>");
		FScreenLayer Alone = LayerOf(Lines);
		Alone.Glow = 1.0;
		const TArray<FLinearColor> Expected = PictureOf(Alone);
		TestTrue(TEXT("the lines glow"), At(Expected, 32, 25).G > 0.05f);

		for (const TCHAR* const Ground : {TEXT("<rect width=\"64\" height=\"64\"/>"), TEXT("<g opacity=\".5\"><rect x=\"4\" y=\"4\" width=\"56\" height=\"56\"/></g>")})
		{
			FScreenLayer Grounded = LayerOf(Ground + Lines);
			Grounded.Glow = 1.0;
			const double Difference = DifferenceOf(PictureOf(Grounded), Expected);
			TestTrue(FString::Printf(TEXT("on %s it differs by %.4f"), Ground, Difference), Difference < 0.005);
		}
	});

	It(TEXT("lets a part cover the glow of those beneath it alone"), [this]() {
		const FString Line = TEXT("<path stroke=\"#fff\" stroke-width=\"4\" d=\"M28 0V64\"/>");
		const FString Square = TEXT("<rect x=\"32\" y=\"16\" width=\"24\" height=\"32\"/>");
		FScreenLayer Over = LayerOf(Line + Square);
		FScreenLayer Under = LayerOf(Square + Line);
		Over.Glow = 1.0;
		Under.Glow = 1.0;
		TestEqual(TEXT("on a square above the line"), At(PictureOf(Over), 35, 32).G, 0.0f);
		TestTrue(TEXT("beside it"), At(PictureOf(Over), 35, 8).G > 0.05f);
		TestNearlyEqual(TEXT("on a square beneath it"), At(PictureOf(Under), 35, 32).G, At(PictureOf(Over), 35, 8).G, 0.01f);
	});

	It(TEXT("lights a bright surface less than a dark one"), [this]() {
		/**
		 * What the glow of a line gives a surface of a colour beneath it.
		 */
		const auto GivenTo = [this](const TCHAR* const Color) {
			FScreenLayer Layer = LayerOf(FString::Printf(TEXT("<rect fill=\"%s\" width=\"64\" height=\"64\"/><path stroke=\"#fff\" stroke-width=\"4\" d=\"M28 0V64\"/>"), Color));
			const float Without = At(PictureOf(Layer), 35, 32).G;
			Layer.Glow = 1.0;

			return At(PictureOf(Layer), 35, 32).G - Without;
		};
		TestTrue(FString::Printf(TEXT("black %.4f, grey %.4f, white %.4f"), GivenTo(TEXT("#000")), GivenTo(TEXT("#888")), GivenTo(TEXT("#fff"))),
			GivenTo(TEXT("#000")) > 2.0f * GivenTo(TEXT("#888")) && GivenTo(TEXT("#888")) > 0.001f && GivenTo(TEXT("#fff")) < 0.001f);
	});

	It(TEXT("lights the uncovered half of a texel that a bright surface covers half"), [this]() {
		const FString Line = TEXT("<path stroke=\"#f00\" stroke-width=\"4\" d=\"M35 0V64\"/>");
		FScreenLayer Alone = LayerOf(Line);
		FScreenLayer Covering = LayerOf(TEXT("<rect fill=\"#0f0\" width=\"30.5\" height=\"64\"/>") + Line);
		Alone.Glow = 1.0;
		Covering.Glow = 1.0;
		const float Whole = At(PictureOf(Alone), 30, 32).R;
		TestTrue(TEXT("the line lights the texel"), Whole > 0.05f);
		TestNearlyEqual(TEXT("half of it"), At(PictureOf(Covering), 30, 32).R, 0.5f * Whole, 0.1f * Whole);
	});

	It(TEXT("loses none of a bright line's glow to dark ones nearer by"), [this]() {
		const FString Line = TEXT("<path stroke=\"#fff\" stroke-width=\"3\" d=\"M8 8V56\"/>");
		FString Dark;

		for (int32 Index = 0; Index < 8; ++Index)
		{
			Dark += FString::Printf(TEXT("<path stroke=\"#000\" stroke-width=\".5\" d=\"M%d 4V60\"/>"), 13 + 3 * Index);
		}

		FScreenLayer Alone = LayerOf(Line);
		FScreenLayer Among = LayerOf(Dark + Line);
		Alone.Glow = 1.0;
		Among.Glow = 1.0;
		const float Light = At(PictureOf(Alone), 17, 32).G;
		TestTrue(FString::Printf(TEXT("the line glows there (%.4f)"), Light), Light > 0.02f);
		TestNearlyEqual(TEXT("and as much among dark ones"), At(PictureOf(Among), 17, 32).G, Light, 0.1f * Light);
	});

	It(TEXT("glows in the colour of the edge the light comes from"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<radialGradient id=\"g\"><stop stop-color=\"#fff\"/><stop offset=\"1\" stop-color=\"red\"/></radialGradient><circle fill=\"url(#g)\" cx=\"32\" cy=\"32\" r=\"6\"/>"));
		Layer.Glow = 1.0;
		Layer.DrawingLook.Fill = 0.0;
		Layer.DrawingLook.Outline = 1.0;
		const FLinearColor Middle = At(PictureOf(Layer), 32, 32);
		TestTrue(FString::Printf(TEXT("the pale middle in the rim's red (%s)"), *Middle.ToString()), Middle.R > 0.02f && Middle.G < 0.2f * Middle.R);
	});

	It(TEXT("takes no light from a drawing by its glow, however much of it is filled"), [this]() {
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#408\" width=\"64\" height=\"64\"/><circle fill=\"#fe8\" cx=\"32\" cy=\"32\" r=\"12\"/><path stroke=\"#fff\" stroke-width=\"3\" d=\"M4 8H60\"/>"));
		Layer.DrawingLook.Outline = 1.0;

		for (const double Fill : {0.0, 0.4, 1.0})
		{
			Layer.DrawingLook.Fill = Fill;
			Layer.Glow = 0.0;
			const TArray<FLinearColor> Without = PictureOf(Layer);
			Layer.Glow = 1.0;
			const TArray<FLinearColor> Glowing = PictureOf(Layer);
			double Taken = 0.0;

			for (int32 Texel = 0; Texel < Without.Num(); ++Texel)
			{
				const FLinearColor Given = Glowing[Texel] - Without[Texel];
				Taken = FMath::Max(Taken, -static_cast<double>(FMath::Min3(Given.R, Given.G, Given.B)));
			}

			TestTrue(FString::Printf(TEXT("filled %.1f, at most %.6f is taken"), Fill, Taken), Taken < 1e-6);
		}
	});

	It(TEXT("is the same picture for the same inputs, however often it is read, built and drawn"), [this]() {
		const FString Elements = TEXT("<style>.a{fill:#fa0}</style><linearGradient id=\"g\"><stop stop-color=\"red\"/><stop offset=\"1\" stop-color=\"blue\"/></linearGradient><g id=\"b\" opacity=\".6\"><circle fill=\"url(#g)\" cx=\"30\" cy=\"30\" "
									  "r=\"21\"/><path class=\"a\" d=\"M8 8h30v30z\"/></g><path fill=\"none\" stroke=\"#fff\" stroke-width=\"3\" stroke-dasharray=\"5 3\" d=\"M4 50C20 20 40 60 60 12\"/>");
		/**
		 * The layer as it is read anew from its text.
		 */
		const auto Read = [this, &Elements]() {
			FScreenLayer Layer = LayerOf(Elements);
			Layer.Glow = 0.7;
			Layer.DrawingLook.Trace = 0.4;
			Layer.DrawingLook.Outline = 1.5;
			Layer.DrawingLook.Elements = {{.Id = TEXT("b"), .Level = 0.8}};
			Layer.Effects = {{.Kind = EScreenEffect::Glitch, .Amount = 0.5, .Size = 0.2, .Seed = 7}, {.Kind = EScreenEffect::Echo, .Amount = 0.5, .Size = 0.1, .Count = 3}};

			return Layer;
		};
		const FScreenLayer First = Read();
		const TArray<FLinearColor> Expected = PictureOf(First, 1.7);
		TestTrue(TEXT("it gives light"), AreaOf(Expected) > 10.0);
		// Drawn in between at another beat, as a jump and a run do.
		PictureOf(First, 40.2);
		TestTrue(TEXT("drawn again"), PictureOf(First, 1.7) == Expected);
		TestTrue(TEXT("read again"), PictureOf(Read(), 1.7) == Expected);
	});

	It(TEXT("goes over the layers beneath by its blend"), [this]() {
		FScreenLayer Beneath{.Generator = EScreenGenerator::Gradient, .Palette = {FLinearColor(1.0f, 0.0f, 0.0f)}, .Contrast = 0.0};
		FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#0f0\" width=\"32\" height=\"64\"/>"));
		/**
		 * The colour at a place where the drawing goes over the red.
		 */
		const auto Over = [&Beneath, &Layer](const EScreenBlend Blend, const double Across) {
			Layer.Blend = Blend;

			return ScreenLight::ColorAt({ScreenMoment::LayerAt(Beneath, 0.0), ScreenMoment::LayerAt(Layer, 0.0)}, Face(), FVector2D(Across, 0.0));
		};
		TestShows(TEXT("Normal hides"), Over(EScreenBlend::Normal, -0.5), FLinearColor(0.0f, 1.0f, 0.0f));
		TestShows(TEXT("Normal leaves the rest"), Over(EScreenBlend::Normal, 0.5), FLinearColor(1.0f, 0.0f, 0.0f));
		TestShows(TEXT("Add adds"), Over(EScreenBlend::Add, -0.5), FLinearColor(1.0f, 1.0f, 0.0f));
		TestShows(TEXT("Mask leaves nothing beside"), Over(EScreenBlend::Mask, 0.5), FLinearColor(0.0f, 0.0f, 0.0f));
	});

	Describe(TEXT("under an effect"), [this]() {
		It(TEXT("shows blocks of one colour in Pixelate"), [this]() {
			const TArray<FLinearColor> Picture = PictureOf(With(LayerOf(TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"24\"/>")), {.Kind = EScreenEffect::Pixelate, .Size = 0.25}));
			int32 Changes = 0;
			int32 Half = 0;

			for (int32 Across = 1; Across < Texels; ++Across)
			{
				const float Light = At(Picture, Across, 13).G;
				Changes += FMath::Abs(Light - At(Picture, Across - 1, 13).G) > 0.001f ? 1 : 0;
				Half += Light > 0.05f && Light < 0.95f ? 1 : 0;
			}

			TestTrue(TEXT("a row changes only between blocks"), Changes >= 2 && Changes <= 9);
			TestTrue(FString::Printf(TEXT("a block the edge runs through has its mean all over (%d texels)"), Half), Half >= 12);
		});

		It(TEXT("turns the middle in Twirl and leaves the rim"), [this]() {
			const FScreenLayer Bar = LayerOf(TEXT("<rect fill=\"#fff\" x=\"28\" width=\"8\" height=\"64\"/>"));
			const TArray<FLinearColor> Picture = PictureOf(With(Bar, {.Kind = EScreenEffect::Twirl, .Amount = 90.0, .Size = 0.8}));
			TestTrue(TEXT("the middle"), DifferenceOf(Picture, PictureOf(Bar)) > 0.9);
			TestTrue(TEXT("the rim"), At(Picture, 32, 1).G > 0.9f);
		});

		It(TEXT("bends the edges in Warp and keeps them sharp"), [this]() {
			const FScreenLayer Bar = LayerOf(TEXT("<rect fill=\"#fff\" x=\"16\" y=\"-64\" width=\"32\" height=\"192\"/>"));
			const TArray<FLinearColor> Picture = PictureOf(With(Bar, {.Kind = EScreenEffect::Warp, .Amount = 0.2, .Size = 0.5}));
			int32 Cut = 0;

			for (const FLinearColor& Color : Picture)
			{
				Cut += Color.G > 0.02f && Color.G < 0.98f ? 1 : 0;
			}

			TestTrue(TEXT("bent"), DifferenceOf(Picture, PictureOf(Bar)) > 0.9);
			TestTrue(FString::Printf(TEXT("%d texels are half lit"), Cut), Cut < 6 * Texels);
		});

		It(TEXT("moves in Glitch as a generator's picture does, and keeps its edges hard"), [this]() {
			TestMovesAlike(Throwing({.Kind = EScreenEffect::Glitch, .Amount = 1.0, .Size = 0.25}));
		});

		It(TEXT("tears a drawing upright in a Glitch at 90 degrees, its colours apart along the slices"), [this]() {
			const FScreenEffect Glitch = {.Kind = EScreenEffect::Glitch, .Amount = 1.0, .Angle = 90.0, .Size = 0.25};
			TestMovesAlike(Throwing(Glitch));
			// A level edge all across: a slice that is thrown up or
			// down shows it higher or lower, each colour by itself.
			const FScreenLayer Level = LayerOf(TEXT("<rect fill=\"#fff\" y=\"32\" width=\"64\" height=\"32\"/>"));
			const FScreenEffect Upright = Seeded(Glitch, TEXT("throws a level edge up or down in eight columns, with red and blue apart in four"), [&Level](const FScreenEffect& Tried) {
				const TArray<FLinearColor> Picture = PictureOf(With(Level, Tried));
				int32 Thrown = 0;
				int32 Parted = 0;

				for (int32 Across = 0; Across < Texels; ++Across)
				{
					FLinearColor Lit(0.0f, 0.0f, 0.0f);

					for (int32 Down = 0; Down < Texels; ++Down)
					{
						Lit += At(Picture, Across, Down);
					}

					// One thrown across stands as high as it did, or is dark where the drawing ends.
					Thrown += Lit.G > 1.0f && FMath::Abs(Lit.G - 32.0f) > 1.0f ? 1 : 0;
					Parted += FMath::Abs(Lit.R - Lit.B) > 1.0f ? 1 : 0;
				}

				return Thrown >= 8 && Parted >= 4;
			});
			const TArray<FLinearColor> Bar = PictureOf(With(LayerOf(TEXT("<rect fill=\"#fff\" x=\"24\" width=\"16\" height=\"64\"/>")), Upright));
			float Beside = 0.0f;

			for (int32 Texel = 0; Texel < Bar.Num(); ++Texel)
			{
				const int32 Across = Texel % Texels;
				Beside = Across < 23 || Across > 40 ? FMath::Max(Beside, FMath::Max3(Bar[Texel].R, Bar[Texel].G, Bar[Texel].B)) : Beside;
			}

			TestEqual(FString::Printf(TEXT("light beside an upright bar with seed %d, since nothing moves across"), Upright.Seed), Beside, 0.0f);
		});

		It(TEXT("grows in ZoomPulse"), [this]() {
			const FScreenLayer Disc = LayerOf(TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"12\"/>"));
			TestNearlyEqual(TEXT("twice as large on the beat"), AreaOf(PictureOf(With(Disc, {.Kind = EScreenEffect::ZoomPulse, .Amount = 1.0}, 0.0))), 4.0 * AreaOf(PictureOf(Disc)), 10.0);
		});

		It(TEXT("changes the colours in HueShift, Threshold, Posterise and Invert, not the edges"), [this]() {
			const FScreenLayer Red = LayerOf(TEXT("<rect fill=\"red\" x=\"16.5\" y=\"16\" width=\"32\" height=\"32\"/>"));
			const TArray<FLinearColor> Shifted = PictureOf(With(Red, {.Kind = EScreenEffect::HueShift, .Amount = 120.0}, 0.0));
			TestTrue(TEXT("red is no longer red"), At(Shifted, 32, 32).R < 0.2f && FMath::Max(At(Shifted, 32, 32).G, At(Shifted, 32, 32).B) > 0.5f);
			const FScreenLayer Dark = LayerOf(TEXT("<rect fill=\"#fff\" x=\"16.5\" width=\"16\" height=\"64\"/><rect fill=\"#333\" x=\"40\" width=\"16\" height=\"64\"/>"));
			const TArray<FLinearColor> Hard = PictureOf(With(Dark, {.Kind = EScreenEffect::Threshold, .Amount = 0.5, .Size = 0.1}));
			TestTrue(TEXT("the pale stays, the dark goes"), At(Hard, 24, 32).G > 0.9f && At(Hard, 48, 32).G < 0.05f);
			TestNearlyEqual(TEXT("a cut texel stays cut"), At(Hard, 16, 32).G, 0.5f, 0.05f);
			const TArray<FLinearColor> Steps =
				PictureOf(With(LayerOf(TEXT("<linearGradient id=\"g\"><stop/><stop offset=\"1\" stop-color=\"#fff\"/></linearGradient><rect fill=\"url(#g)\" width=\"64\" height=\"64\"/>")), {.Kind = EScreenEffect::Posterise, .Count = 3}));
			// The texels of each light: one on an edge between two steps has a light of its own.
			TMap<int32, int32> Levels;

			for (int32 Across = 2; Across < Texels - 2; ++Across)
			{
				++Levels.FindOrAdd(FMath::RoundToInt32(1000.0f * At(Steps, Across, 32).G));
			}

			const int32 Wide = static_cast<int32>(Algo::CountIf(Levels, [](const TPair<int32, int32>& Level) {
				return Level.Value > 1;
			}));
			TestTrue(FString::Printf(TEXT("a gradient in %d steps"), Wide), Wide >= 2 && Wide <= 4);
			const TArray<FLinearColor> Inverted = PictureOf(With(LayerOf(TEXT("<rect fill=\"#fff\" width=\"32\" height=\"64\"/>")), {.Kind = EScreenEffect::Invert}));
			TestTrue(TEXT("dark for light"), At(Inverted, 16, 32).G < 0.05f && At(Inverted, 48, 32).G > 0.9f);
		});

		It(TEXT("cuts a drawing's paint and its glow into steps in Posterise whose edges are a texel wide, and no edge of its own"), [this]() {
			constexpr float Steps = 4.0f;
			const FScreenEffect Posterise{.Kind = EScreenEffect::Posterise, .Count = static_cast<int32>(Steps)};
			FScreenLayer Glowing = LayerOf(TEXT("<circle fill=\"#fff\" cx=\"32\" cy=\"32\" r=\"8\"/>"));
			Glowing.Glow = 1.0;
			const TPair<const TCHAR*, FScreenLayer> Soft[] = {
				{TEXT("paint"), LayerOf(TEXT("<linearGradient id=\"g\" x2=\"1\" y2=\".4\"><stop/><stop offset=\"1\" stop-color=\"#fff\"/></linearGradient><rect fill=\"url(#g)\" x=\"-8\" y=\"-8\" width=\"80\" height=\"80\"/>"))}, {TEXT("glow"), Glowing}};

			for (const auto& [What, Layer] : Soft)
			{
				const TArray<FLinearColor> Smooth = PictureOf(Layer);
				const TArray<FLinearColor> Stepped = PictureOf(With(Layer, Posterise));
				int32 Beside = 0;
				int32 Between = 0;
				int32 Astray = 0;

				for (int32 Texel = 0; Texel < Texels * Texels; ++Texel)
				{
					const int32 Across = Texel % Texels;
					const int32 Down = Texel / Texels;

					// The rim of the disc has light of its own beneath the glow's.
					if (Across < 1 || Down < 1 || Across > Texels - 2 || Down > Texels - 2 || FMath::Abs(FVector2D::Distance(FVector2D(Across + 0.5, Down + 0.5), FVector2D(32.0, 32.0)) - 8.0) < 3.0)
					{
						continue;
					}

					const float Light = Steps * Smooth[Texel].G;
					const float Shown = Steps * Stepped[Texel].G;
					const float Nearest = FMath::FloorToFloat(Light + 0.5f);
					const float Steepest = Steps * FMath::Max(FMath::Abs(Smooth[Texel + 1].G - Smooth[Texel - 1].G), FMath::Abs(Smooth[Texel + Texels].G - Smooth[Texel - Texels].G));
					const float FromEdge = FMath::Abs(Light - FMath::FloorToFloat(Light) - 0.5f);
					const bool bIsOnStep = FMath::IsNearlyEqual(Shown, Nearest, 0.01f);
					Beside += FromEdge < 0.1f * Steepest ? 1 : 0;
					Between += !bIsOnStep && FromEdge < Steepest ? 1 : 0;
					Astray += !bIsOnStep && FromEdge >= Steepest ? 1 : 0;
				}

				TestTrue(FString::Printf(TEXT("%s: %d texels on an edge show some of both steps, of %d in its middle"), What, Between, Beside), Beside > 0 && Between >= Beside);
				TestEqual(FString::Printf(TEXT("%s: texels between two edges off their step"), What), Astray, 0);
			}

			// Three fifths of white lies near the edge between two
			// steps, and where the drawing ends its light does not fall.
			const FScreenLayer Flat = LayerOf(TEXT("<rect fill=\"#cbcbcb\" x=\"16.5\" y=\"16.5\" width=\"32\" height=\"32\"/>"));
			const TArray<FLinearColor> Stepped = PictureOf(With(Flat, Posterise));
			const TArray<FLinearColor> Smooth = PictureOf(Flat);
			double Uneven = 0.0;

			for (int32 Texel = 0; Texel < Texels * Texels; ++Texel)
			{
				Uneven = FMath::Max(Uneven, FMath::Abs(static_cast<double>(Stepped[Texel].G) * At(Smooth, 32, 32).G - static_cast<double>(Smooth[Texel].G) * At(Stepped, 32, 32).G));
			}

			TestNearlyEqual(TEXT("the plain drawing's light"), At(Stepped, 32, 32).G, 0.5f, 0.001f);
			TestTrue(FString::Printf(TEXT("a plain drawing keeps one light to its rim, but for %.4f"), Uneven), Uneven < 1e-3);
		});

		It(TEXT("changes the colour of what shines through, not how much it covers"), [this]() {
			/**
			 * The light a quarter of white gives under an effect, laid over black.
			 */
			const auto Under = [this](const FScreenEffect& Effect) {
				FScreenLayer Layer = With(LayerOf(TEXT("<rect fill=\"#fff\" fill-opacity=\".25\" width=\"64\" height=\"64\"/>")), Effect);
				Layer.Blend = EScreenBlend::Normal;

				return At(PictureOf(Layer), 32, 32).G;
			};
			TestTrue(TEXT("Invert gives no more than it covers"), Under({.Kind = EScreenEffect::Invert}) <= 0.25f);
			// White at a quarter gives a twentieth of its light, which is a fifth of it where it covers.
			TestNearlyEqual(TEXT("Threshold holds the colour, not its share, against its limit"), Under({.Kind = EScreenEffect::Threshold, .Amount = 0.1, .Size = 0.01}), 0.051f, 0.002f);
		});

		It(TEXT("goes dark and light in Strobe"), [this]() {
			FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#fff\" width=\"64\" height=\"64\"/>"));
			Layer.Effects = {{.Kind = EScreenEffect::Strobe, .Amount = 0.25, .Size = 0.1, .Beats = 1.0}};
			TestTrue(TEXT("on the beat"), AreaOf(PictureOf(Layer, 0.05)) > 100.0);
			TestTrue(TEXT("after it"), AreaOf(PictureOf(Layer, 0.9)) < 100.0);
		});

		It(TEXT("shows where the drawing was in Echo, each picture darker"), [this]() {
			FScreenLayer Layer = LayerOf(TEXT("<rect fill=\"#fff\" x=\"44\" y=\"24\" width=\"8\" height=\"16\"/>"));
			Layer.Effects = {{.Kind = EScreenEffect::Echo, .Amount = 0.5, .Size = 0.1, .Count = 3}};
			TestEqual(TEXT("at rest it is the drawing"), At(PictureOf(Layer), 32, 32).G, 0.0f);
			Layer.DrawingBefore = {{.Place = {.Position = FVector2D(-0.5, 0.0)}, .Look = Layer.DrawingLook}, {.Place = {.Position = FVector2D(-1.0, 0.0)}, .Look = Layer.DrawingLook}};
			const TArray<FLinearColor> Picture = PictureOf(Layer);
			TestNearlyEqual(TEXT("now"), At(Picture, 48, 32).G, 1.0f, 0.01f);
			TestNearlyEqual(TEXT("once before"), At(Picture, 32, 32).G, 0.5f, 0.01f);
			TestNearlyEqual(TEXT("twice before"), At(Picture, 16, 32).G, 0.25f, 0.01f);
		});

		It(TEXT("parts red, green and blue in Split as a generator's picture does"), [this]() {
			TestMovesAlike({.Kind = EScreenEffect::Split, .Amount = 0.0, .Size = 0.125});
		});
	});
}

#endif
