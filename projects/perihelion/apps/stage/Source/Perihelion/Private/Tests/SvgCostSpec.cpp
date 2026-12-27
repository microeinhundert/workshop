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
 * The drawing of some elements in a view box of 64 by 64, or why it is refused.
 */
static TValueOrError<Perihelion::FSvgDrawing, Perihelion::FSvgRefusal> DrawingOf(const FString& Elements)
{
	auto Picture = Perihelion::SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));

	return Picture.HasError() ? MakeError(Picture.StealError()) : Perihelion::SvgBuild::DrawingOf(Picture.GetValue());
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

	It(TEXT("counts a plain shape for little"), [this]() {
		const auto Plain = DrawingOf(TEXT("<rect x=\"8\" y=\"8\" width=\"40\" height=\"40\"/>"));

		if (TestTrue(TEXT("it is taken"), Plain.HasValue()))
		{
			TestEqual(TEXT("a square"), SvgCost::PicturesAt(Plain.GetValue(), {}), 2);
		}
	});

	It(TEXT("takes drawings up to a third of a stack and refuses the first beyond by what is wrong with it"), [this]() {
		int32 Dearest = 0;

		for (int32 Lines = 1; Lines <= 40; ++Lines)
		{
			const auto Drawing = DrawingOf(Tangle(Lines));

			if (Drawing.HasError())
			{
				const FString Answer = Drawing.GetError().Message();
				TestTrue(Answer, Answer.StartsWith(TEXT("line 1, <path>: too many edges or surfaces lie over each other here")));
				TestEqual(FString::Printf(TEXT("pictures of the %d lines before"), Lines - 1), Dearest, FMath::RoundToInt32(SvgCost::MostPictures));

				return;
			}

			Dearest = FMath::Max(Dearest, SvgCost::PicturesAt(Drawing.GetValue(), {}));
		}

		AddError(FString::Printf(TEXT("40 lines through one place are taken, for %d pictures"), Dearest));
	});

	It(TEXT("counts what a small drawing, an outline and the glow add"), [this]() {
		const auto Drawing = DrawingOf(TEXT("<circle cx=\"32\" cy=\"32\" r=\"20\"/>"));

		if (TestTrue(TEXT("it is taken"), Drawing.HasValue()))
		{
			const int32 Usual = SvgCost::PicturesAt(Drawing.GetValue(), {});
			TestEqual(TEXT("larger, it costs as much"), SvgCost::PicturesAt(Drawing.GetValue(), {.Scale = 4.0}), Usual);
			TestTrue(TEXT("smaller, more"), SvgCost::PicturesAt(Drawing.GetValue(), {.Scale = 0.1}) > Usual);
			TestTrue(TEXT("outlined, more"), SvgCost::PicturesAt(Drawing.GetValue(), {.bHasOutline = true}) > Usual);
			TestTrue(TEXT("glowing, more"), SvgCost::PicturesAt(Drawing.GetValue(), {.bHasGlow = true}) > Usual);
		}
	});

	It(TEXT("counts the elements it fades as far as one place shows them"), [this]() {
		/**
		 * The pictures of eight elements of two lines each, so far below one another, where so many of them fade.
		 */
		const auto Fading = [this](const double Apart, const int32 Fades, const bool bHasGlow) {
			FString Elements;

			for (int32 Index = 0; Index < 8; ++Index)
			{
				Elements += FString::Printf(TEXT("<g id=\"e%d\" stroke=\"red\" transform=\"translate(0 %g)\"><path d=\"M4 0H60\"/><path d=\"M32-2V2\"/></g>"), Index, 6.0 + Apart * Index);
			}

			const auto Drawing = DrawingOf(Elements);

			return TestTrue(TEXT("it is taken"), Drawing.HasValue()) ? SvgCost::PicturesAt(Drawing.GetValue(), {.bHasGlow = bHasGlow, .Fades = Fades}) : 0;
		};

		TestTrue(TEXT("each in one place costs more"), Fading(0.0, 4, false) > Fading(0.0, 0, false) && Fading(0.0, 8, false) > Fading(0.0, 4, false));
		TestTrue(TEXT("the glow has them once more"), Fading(0.0, 8, true) - Fading(0.0, 0, true) > Fading(0.0, 8, false) - Fading(0.0, 0, false));
		TestEqual(TEXT("eight apart cost as one"), Fading(7.0, 8, false), Fading(7.0, 1, false));
	});

	Describe(TEXT("counts the groups the SVG fades"), [this]() {
		/**
		 * Two lines that cross in the middle, in so many groups with an opacity, each in the one before.
		 */
		const auto Crossing = [](const int32 Groups) {
			FString Before;
			FString After;

			for (int32 Group = 0; Group < Groups; ++Group)
			{
				Before += TEXT("<g opacity=\".5\">");
				After += TEXT("</g>");
			}

			return Before + TEXT("<path stroke=\"red\" d=\"M4 32H60\"/><path stroke=\"red\" d=\"M32 4V60\"/>") + After;
		};

		It(TEXT("as the elements a layer fades"), [this]() {
			/**
			 * The pictures of four elements of two lines each over each other, where so many of them fade.
			 */
			const auto Fading = [this](const TCHAR* const Opacity, const int32 Fades, const bool bHasGlow) {
				FString Elements;

				for (int32 Index = 0; Index < 4; ++Index)
				{
					Elements += FString::Printf(TEXT("<g id=\"e%d\" stroke=\"red\" opacity=\"%s\"><path d=\"M4 32H60\"/><path d=\"M32 4V60\"/></g>"), Index, Opacity);
				}

				const auto Drawing = DrawingOf(Elements);

				return TestTrue(TEXT("it is taken"), Drawing.HasValue()) ? SvgCost::PicturesAt(Drawing.GetValue(), {.bHasGlow = bHasGlow, .Fades = Fades}) : 0;
			};

			for (const bool bHasGlow : {false, true})
			{
				const int32 Faded = Fading(TEXT(".5"), 0, bHasGlow);
				TestTrue(TEXT("they cost more than whole ones"), Faded > Fading(TEXT("1"), 0, bHasGlow));
				TestEqual(TEXT("as much as where the layer fades them"), Faded, Fading(TEXT("1"), 4, bHasGlow));
				TestEqual(TEXT("and no more where both do, which takes one surface"), Fading(TEXT(".5"), 4, bHasGlow), Faded);
			}
		});

		It(TEXT("each of those that stand in each other"), [this, Crossing]() {
			const auto Whole = DrawingOf(Crossing(0) + Crossing(0));
			const auto Deep = DrawingOf(Crossing(4) + Crossing(4));

			if (TestTrue(TEXT("both are taken"), Whole.HasValue() && Deep.HasValue()))
			{
				TestEqual(TEXT("steps of eight groups"), Deep.GetValue().Cost.StepsInCell - Whole.GetValue().Cost.StepsInCell, 8 * SvgCost::FadeSteps);
			}
		});

		It(TEXT("once for a group however many parts it has, and none in a place that shows nothing of it"), [this]() {
			const FString Ground = TEXT("<path stroke=\"red\" d=\"M4 32H60\"/><path stroke=\"red\" d=\"M4 32.1H60\"/><path stroke=\"red\" d=\"M4 32.2H60\"/>");
			const auto Whole = DrawingOf(Ground);
			const auto Together = DrawingOf(TEXT("<g opacity=\".5\">") + Ground + TEXT("</g>"));
			const auto Beside = DrawingOf(Ground + TEXT("<g opacity=\".5\"><path stroke=\"red\" d=\"M4 4H60\"/><path stroke=\"red\" d=\"M4 4.1H60\"/></g>"));

			if (TestTrue(TEXT("all are taken"), Whole.HasValue() && Together.HasValue() && Beside.HasValue()))
			{
				const int32 Steps = Whole.GetValue().Cost.StepsInCell;
				TestEqual(TEXT("three lines in one"), Together.GetValue().Cost.StepsInCell, Steps + SvgCost::FadeSteps);
				TestEqual(TEXT("one that lies elsewhere"), Beside.GetValue().Cost.StepsInCell, Steps);
			}
		});

		It(TEXT("once for one that several others stand in"), [this, Crossing]() {
			const auto Whole = DrawingOf(Crossing(0) + Crossing(0) + Crossing(0));
			const auto Shared = DrawingOf(TEXT("<g opacity=\".5\">") + Crossing(1) + Crossing(0) + Crossing(2) + TEXT("</g>"));

			if (TestTrue(TEXT("both are taken"), Whole.HasValue() && Shared.HasValue()))
			{
				TestEqual(TEXT("steps of the one and three in it"), Shared.GetValue().Cost.StepsInCell - Whole.GetValue().Cost.StepsInCell, 4 * SvgCost::FadeSteps);
			}
		});

		It(TEXT("towards the most a drawing may cost"), [this, Crossing]() {
			/**
			 * How many crossings over each other are taken, each in so many groups.
			 */
			const auto Taken = [Crossing](const int32 Groups) {
				FString Elements;
				int32 Count = 0;

				while (Count < 40 && DrawingOf(Elements + Crossing(Groups)).HasValue())
				{
					Elements += Crossing(Groups);
					++Count;
				}

				return Count;
			};

			TestTrue(FString::Printf(TEXT("%d in four groups each, %d in none"), Taken(4), Taken(0)), Taken(4) > 0 && Taken(4) <= Taken(0) / 2);
		});
	});

	It(TEXT("counts an effect that has a texel look at more of the drawing"), [this]() {
		const auto Drawing = DrawingOf(Tangle(4));

		if (TestTrue(TEXT("it is taken"), Drawing.HasValue()))
		{
			/**
			 * The pictures it costs under an effect.
			 */
			const auto Under = [&Drawing](const FScreenEffect& Effect) {
				return SvgCost::PicturesAt(Drawing.GetValue(), {.Effects = MakeArrayView(&Effect, 1)});
			};
			const int32 Usual = SvgCost::PicturesAt(Drawing.GetValue(), {});
			TestTrue(TEXT("Pixelate, a few looks and not dozens"), Under({.Kind = EScreenEffect::Pixelate, .Size = 0.5}) > 2 * Usual && Under({.Kind = EScreenEffect::Pixelate, .Size = 0.5}) <= 4 * Usual);
			TestTrue(TEXT("Warp"), Under({.Kind = EScreenEffect::Warp, .Amount = 1.0, .Size = 0.1}) > 2 * Usual);
			TestTrue(TEXT("Twirl"), Under({.Kind = EScreenEffect::Twirl, .Amount = 720.0}) > 2 * Usual);
			TestEqual(TEXT("one that does not show"), Under({.Kind = EScreenEffect::Pixelate, .Wet = 0.0, .Size = 0.5}), Usual);
			TestEqual(TEXT("one that changes the colour alone"), Under({.Kind = EScreenEffect::Invert}), Usual);
		}
	});
}

#endif
