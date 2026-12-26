#include "Misc/AutomationTest.h"

#include "Svg/SvgBuild.h"
#include "Svg/SvgCost.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How many pictures of a stack an SVG counts for.
 */
BEGIN_DEFINE_SPEC(FSvgCostSpec, "Perihelion.SvgCost", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * The drawing of some elements in a view box of 64 by 64.
 */
TOptional<Perihelion::FSvgDrawing> DrawingOf(const FString& Elements)
{
	const auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	if (Picture.HasError())
	{
		AddError(Picture.GetError().Message());

		return {};
	}

	auto Drawing = Perihelion::SvgBuild::DrawingOf(Picture.GetValue());

	if (Drawing.HasError())
	{
		return {};
	}

	return Drawing.StealValue();
}

/**
 * Lines that bend to and fro through the same place.
 */
static FString Tangle(const int32 Lines)
{
	FString Elements;

	for (int32 Line = 0; Line < Lines; ++Line)
	{
		const double Down = 31.0 + 0.1 * Line;
		Elements += FString::Printf(TEXT("<path fill=\"none\" stroke=\"red\" stroke-width=\".2\" d=\"M4 %.2fL31.5 %.2fL31.8 %.2fL32.1 %.2fL60 %.2f\"/>"), Down, Down, Down + 0.8, Down, Down);
	}

	return Elements;
}

END_DEFINE_SPEC(FSvgCostSpec)

void FSvgCostSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("counts a plain shape for little and never more than a third of a stack"), [this]() {
		const TOptional<FSvgDrawing> Plain = DrawingOf(TEXT("<rect x=\"8\" y=\"8\" width=\"40\" height=\"40\"/>"));
		const TOptional<FSvgDrawing> Tangled = DrawingOf(Tangle(4));

		if (TestTrue(TEXT("both are taken"), Plain.IsSet() && Tangled.IsSet()))
		{
			TestEqual(TEXT("a square"), SvgCost::PicturesAt(Plain.GetValue(), 1.0, false, false), 2);
			TestTrue(TEXT("the lines cost more"), SvgCost::PicturesAt(Tangled.GetValue(), 1.0, false, false) > 2);
			TestTrue(TEXT("and no more than the most"), SvgCost::PicturesAt(Tangled.GetValue(), 1.0, false, false) <= FMath::RoundToInt32(SvgCost::MostPictures));
		}

		TestFalse(TEXT("lines a texel could not read in time are taken"), DrawingOf(Tangle(40)).IsSet());
	});

	It(TEXT("counts what a small drawing, an outline and the glow add"), [this]() {
		const TOptional<FSvgDrawing> Drawing = DrawingOf(TEXT("<circle cx=\"32\" cy=\"32\" r=\"20\"/>"));

		if (TestTrue(TEXT("it is taken"), Drawing.IsSet()))
		{
			const int32 Usual = SvgCost::PicturesAt(Drawing.GetValue(), 1.0, false, false);
			TestEqual(TEXT("larger, it costs as much"), SvgCost::PicturesAt(Drawing.GetValue(), 4.0, false, false), Usual);
			TestTrue(TEXT("smaller, more"), SvgCost::PicturesAt(Drawing.GetValue(), 0.1, false, false) > Usual);
			TestTrue(TEXT("outlined, more"), SvgCost::PicturesAt(Drawing.GetValue(), 1.0, true, false) > Usual);
			TestTrue(TEXT("glowing, more"), SvgCost::PicturesAt(Drawing.GetValue(), 1.0, false, true) > Usual);
		}
	});
}

#endif
