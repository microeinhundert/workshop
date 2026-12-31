#include "Misc/AutomationTest.h"

#include "Containers/StaticArray.h"

#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Stage/ScreenDefaults.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * The generators and layers of the screens' content, as the shaders' own text gives them.
 */
BEGIN_DEFINE_SPEC(FScreenLightSpec, "Perihelion.ScreenLight", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many places of a face are looked at each way.
 */
static constexpr int32 Places = 9;

/**
 * A face that shows a whole frame of twice its height across, a texel to every hundredth of it.
 */
static Perihelion::ScreenText::FStageFaceMap Face()
{
	Perihelion::ScreenText::FStageFaceMap Face{};
	Face.Right = Perihelion::ScreenText::float2(2.0, 0.0);
	Face.Up = Perihelion::ScreenText::float2(0.0, 1.0);
	Face.Footprint = 0.02f;
	Face.Aspect = 2.0f;
	Face.PanelCount = 1;

	return Face;
}

/**
 * A white layer of a generator.
 */
static Perihelion::FScreenLayer LayerOf(const Perihelion::EScreenGenerator Generator)
{
	Perihelion::FScreenLayer Layer;
	Layer.Generator = Generator;
	Layer.Palette = {FLinearColor::White};

	return Layer;
}

/**
 * A layer that is one plain white, since no contrast gives every place the same light.
 */
static Perihelion::FScreenLayer Plain()
{
	Perihelion::FScreenLayer Layer = LayerOf(Perihelion::EScreenGenerator::Gradient);
	Layer.Contrast = 0.0;

	return Layer;
}

/**
 * A stack's picture at the show's first beat, so far on its way in.
 */
static Perihelion::FScreenUseDrawing Coming(const TConstArrayView<Perihelion::FScreenLayer> Layers, const int32 Crossing, const float Crossed)
{
	Perihelion::FScreenUseDrawing Use{.Crossing = Crossing, .Crossed = Crossed};

	for (const Perihelion::FScreenLayer& Layer : Layers)
	{
		Use.Layers.Add(Perihelion::ScreenMoment::LayerAt(Layer, 0.0));
	}

	return Use;
}

/**
 * Where a place of the ones looked at lies on the face.
 */
static FVector2D WithinAt(const int32 Place)
{
	const FIntPoint Cell(Place % Places, Place / Places);

	return 2.0 * FVector2D(Cell) / (Places - 1) - FVector2D::UnitVector;
}

/**
 * The colours a stack gives at a beat, place by place.
 */
static TArray<FLinearColor> Picture(const TConstArrayView<Perihelion::FScreenLayer> Layers, const double Beat)
{
	TArray<Perihelion::FScreenLayerDrawing> Drawn;

	for (const Perihelion::FScreenLayer& Layer : Layers)
	{
		Drawn.Add(Perihelion::ScreenMoment::LayerAt(Layer, Beat));
	}

	TArray<FLinearColor> Colors;

	for (int32 Place = 0; Place < Places * Places; ++Place)
	{
		Colors.Add(Perihelion::ScreenLight::ColorAt(Drawn, Face(), WithinAt(Place)));
	}

	return Colors;
}

/**
 * Whether every channel of every colour is a number, none negative and none above a most.
 */
static bool AreColorsWithin(const TConstArrayView<FLinearColor> Colors, const float Most)
{
	return !Colors.ContainsByPredicate([Most](const FLinearColor& Color) {
		return !FMath::IsFinite(Color.R) || !FMath::IsFinite(Color.G) || !FMath::IsFinite(Color.B) || FMath::Min3(Color.R, Color.G, Color.B) < 0.0f || FMath::Max3(Color.R, Color.G, Color.B) > Most;
	});
}

/**
 * Whether every colour is one a layer may give: up to half more than the panels' full white, by
 * which a core that runs to white tells how far past full it is. It is what a generator gives
 * before the composite, which holds every panel to full white (`ScreenLight::HeldToWhite`).
 */
static bool AreColorsSound(const TConstArrayView<FLinearColor> Colors)
{
	return AreColorsWithin(Colors, 1.5f);
}

/**
 * The end of a parameter's range that a bit of a mask picks.
 */
static double EndOf(const int32 Mask, const int32 Bit, const double Least, const double Most)
{
	return (Mask >> Bit & 1) != 0 ? Most : Least;
}

/**
 * How many bits of a mask `AtEnds` reads.
 */
static constexpr int32 EndBits = 30;

/**
 * A generator's layer at its defaults in five colours, with the parameters a mask names
 * each at the end another mask picks for it, every parameter by a bit of its own.
 */
static Perihelion::FScreenLayer AtEnds(const Perihelion::EScreenGenerator Generator, const int32 Moved, const int32 Ends)
{
	using namespace Perihelion;

	FScreenLayer Layer = ScreenDefaults::LayerOf(Generator);
	Layer.Palette = {FLinearColor(1.0f, 0.1f, 0.0f), FLinearColor(0.0f, 1.0f, 0.2f), FLinearColor(0.1f, 0.0f, 1.0f), FLinearColor::White, FLinearColor(1.0f, 0.0f, 0.8f)};

	/**
	 * Puts a parameter at its end where the mask moves it.
	 */
	const auto Put = [Moved, Ends](const int32 Bit, auto& Field, const double Least, const double Most) {
		if ((Moved >> Bit & 1) != 0)
		{
			Field = static_cast<std::remove_reference_t<decltype(Field)>>(EndOf(Ends, Bit, Least, Most));
		}
	};
	Put(0, Layer.Count, 1.0, 64.0);
	Put(1, Layer.Detail, 1.0, 5.0);
	Put(2, Layer.Seed, 0.0, 65535.0);
	Put(3, Layer.Density, 0.0, 1.0);
	Put(4, Layer.Width, 0.0, 1.0);
	Put(5, Layer.Softness, 0.0, 1.0);
	Put(6, Layer.Glow, 0.0, 1.0);
	Put(7, Layer.Distortion, 0.0, 2.0);
	Put(8, Layer.First, 0.0, 1.0);
	Put(9, Layer.Second, 0.0, 1.0);
	Put(10, Layer.Contrast, 0.25, 8.0);
	Put(11, Layer.Place.Position.X, -4.0, 4.0);
	Put(12, Layer.Place.Position.Y, -4.0, 4.0);
	Put(13, Layer.Place.Scale, 0.05, 20.0);
	Put(14, Layer.Place.Stretch, 0.1, 10.0);
	Put(15, Layer.Place.Rotation, -3600.0, 3600.0);
	Put(16, Layer.Segments, 2.0, 24.0);
	Put(17, Layer.RepeatAcross, 1.0, 16.0);
	Put(18, Layer.RepeatUp, 1.0, 16.0);
	Put(19, Layer.Cycle.Phase, -360.0, 360.0);
	Put(20, Layer.PaletteShift, 0.0, 1.0);
	Put(21, Layer.Cycle.Beats, 0.25, 192.0);
	Put(22, Layer.bIsMirroredAcross, 0.0, 1.0);
	Put(23, Layer.bIsMirroredUp, 0.0, 1.0);
	Put(24, Layer.Cycle.Direction, static_cast<double>(EScreenDirection::Backward), static_cast<double>(EScreenDirection::Alternate));
	Put(25, Layer.Cycle.Curve, static_cast<double>(EScreenCurve::Linear), static_cast<double>(EScreenCurve::Sine));
	Put(26, Layer.Cycle.Curve, static_cast<double>(EScreenCurve::Snap), static_cast<double>(EScreenCurve::Swing));
	Put(27, Layer.Cycle.Beats, 0.0, 4.0);
	Put(28, Layer.Level, 0.0, 1.0);

	if ((Moved >> 29 & 1) != 0)
	{
		Layer.Palette.SetNum((Ends >> 29 & 1) != 0 ? 1 : 2);
	}

	return Layer;
}

/**
 * How much light a picture has, summed over its places.
 */
static double LightOf(const TConstArrayView<FLinearColor> Colors)
{
	double Light = 0.0;

	for (const FLinearColor& Color : Colors)
	{
		Light += Color.R;
	}

	return Light;
}

END_DEFINE_SPEC(FScreenLightSpec)

void FScreenLightSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("gives light in every generator, and sound light at both ends of every parameter"), [this]() {
		for (int32 Index = 0; Index < ScreenText::StageGeneratorCount; ++Index)
		{
			FScreenLayer Layer = LayerOf(static_cast<EScreenGenerator>(Index));
			double Light = 0.0;

			for (int32 Half = 0; Half < 8; ++Half)
			{
				Light += LightOf(Picture({Layer}, Half / 2.0));
			}

			TestTrue(FString::Printf(TEXT("generator %d gives light"), Index), Light > 0.0);

			// Each bit of the mask puts one parameter at its other end.
			for (int32 Mask = 0; Mask < 1 << 9; ++Mask)
			{
				Layer.Count = static_cast<int32>(EndOf(Mask, 0, 1.0, 64.0));
				Layer.Detail = static_cast<int32>(EndOf(Mask, 0, 1.0, 5.0));
				Layer.Seed = static_cast<int32>(EndOf(Mask, 1, 0.0, 65535.0));
				Layer.Density = EndOf(Mask, 2, 0.0, 1.0);
				Layer.Width = EndOf(Mask, 3, 0.0, 1.0);
				Layer.Softness = EndOf(Mask, 4, 0.0, 1.0);
				Layer.Glow = EndOf(Mask, 5, 0.0, 1.0);
				Layer.Distortion = EndOf(Mask, 6, 0.0, 2.0);
				Layer.First = EndOf(Mask, 7, 0.0, 1.0);
				Layer.Second = EndOf(Mask, 8, 0.0, 1.0);

				if (!AreColorsSound(Picture({Layer}, 1.3)))
				{
					AddError(FString::Printf(TEXT("generator %d gives no sound light at the ends %d"), Index, Mask));
				}
			}
		}
	});

	It(TEXT("gives sound light in all three colours at the ends of every parameter, alone and among others, through the show and long after it, and no panel more than its full white"), [this]() {
		// Enough for almost every two parameters to meet at each pair of their ends.
		constexpr int32 Mixed = 128;

		for (int32 Index = 0; Index < ScreenText::StageGeneratorCount; ++Index)
		{
			const FRandomStream Masks(Index);

			for (int32 Case = 0; Case < 2 * EndBits + Mixed; ++Case)
			{
				const bool bIsAlone = Case < 2 * EndBits;
				const int32 Moved = bIsAlone ? 1 << Case / 2 : static_cast<int32>(Masks.GetUnsignedInt() >> 2);
				const int32 Ends = bIsAlone ? (Case % 2) << Case / 2 : static_cast<int32>(Masks.GetUnsignedInt() >> 2);
				const FScreenLayer Layer = AtEnds(static_cast<EScreenGenerator>(Index), Moved, Ends);

				for (const double Beat : {0.0, 1.3, 47.9, 3071.6})
				{
					const TArray<FLinearColor> Given = Picture({Layer}, Beat);
					TArray<FLinearColor> Shown;

					for (int32 Place = 0; Place < Places * Places; ++Place)
					{
						const FScreenLayerDrawing Drawn = ScreenMoment::LayerAt(Layer, Beat);
						Shown.Add(ScreenLight::ColorAt({FScreenUseDrawing{.Layers = {Drawn, Drawn}, .Crossing = ScreenText::StageCrossingCut, .Crossed = 1.0f}}, Face(), WithinAt(Place)));
					}

					if (!AreColorsSound(Given) || !AreColorsWithin(Shown, 1.0f))
					{
						AddError(FString::Printf(TEXT("generator %d gives no sound light at beat %.1f with %d at the ends %d"), Index, Beat, Moved, Ends));
					}
				}
			}
		}
	});

	It(TEXT("raises a layer's light to its contrast up to full, and leaves a hot core's past it as it is"), [this]() {
		int32 Hot = 0;

		for (int32 Index = 0; Index < ScreenText::StageGeneratorCount; ++Index)
		{
			FScreenLayer Layer = ScreenDefaults::LayerOf(static_cast<EScreenGenerator>(Index));
			Layer.Palette = {FLinearColor::White};
			const TArray<FLinearColor> Given = Picture({Layer}, 1.3);

			for (const double Contrast : {0.25, 1.0, 8.0})
			{
				Layer.Contrast = Contrast;
				const TArray<FLinearColor> Raised = Picture({Layer}, 1.3);

				for (int32 Place = 0; Place < Given.Num(); ++Place)
				{
					const float Light = Given[Place].R;
					const float Expected = Light > 1.0f ? Light : FMath::Pow(Light, static_cast<float>(Contrast));
					Hot += Light > 1.0f ? 1 : 0;

					if (!FMath::IsNearlyEqual(Raised[Place].R, Expected, Contrast == 1.0 ? 0.0f : 1e-4f))
					{
						AddError(FString::Printf(TEXT("generator %d at place %d gives %f of %f at a contrast of %.2f"), Index, Place, Raised[Place].R, Light, Contrast));
					}
				}
			}
		}

		TestTrue(TEXT("Some light is past full"), Hot > 0);
	});

	It(TEXT("dims a hot core with its layer's level at the highest contrast, and hides it under a layer over it"), [this]() {
		FScreenLayer Over = Plain();
		Over.Palette = {FLinearColor::Black};
		Over.Blend = EScreenBlend::Normal;
		Over.Level = 0.9;

		for (int32 Index = 0; Index < ScreenText::StageGeneratorCount; ++Index)
		{
			FScreenLayer Layer = ScreenDefaults::LayerOf(static_cast<EScreenGenerator>(Index));
			Layer.Palette = {FLinearColor::White};
			Layer.Contrast = 8.0;

			// A core gives up to twice full, and up to half more than full once it has run to white.
			TestTrue(FString::Printf(TEXT("generator %d under a layer"), Index), AreColorsWithin(Picture({Layer, Over}, 1.3), 0.1501f));

			Layer.Level = 0.1;

			TestTrue(FString::Printf(TEXT("generator %d dimmed"), Index), AreColorsWithin(Picture({Layer}, 1.3), 0.2001f));
		}
	});

	It(TEXT("lights every panel of a chase by chance at a moment of its own, however many panels there are"), [this]() {
		FScreenLayer Chase = LayerOf(EScreenGenerator::PanelChase);
		Chase.First = 1.0;
		Chase.Second = 0.0;
		Chase.Width = 0.0;
		ScreenText::FStageFaceMap Panel = Face();

		for (Panel.PanelCount = 2; Panel.PanelCount <= 39; ++Panel.PanelCount)
		{
			for (int32 Turn = 0; Turn < 8; ++Turn)
			{
				Chase.Seed = Turn % 3;

				// The first moment of a turn is the last's end as well, and takes whichever panel is left.
				for (int32 Slot = 1; Slot < Panel.PanelCount; ++Slot)
				{
					const double Moment = Chase.Cycle.Beats * (Turn + static_cast<double>(Slot) / Panel.PanelCount);
					const TArray<FScreenLayerDrawing> Before = {ScreenMoment::LayerAt(Chase, Moment - 0.001)};
					const TArray<FScreenLayerDrawing> After = {ScreenMoment::LayerAt(Chase, Moment + 0.001)};
					int32 Lit = 0;

					for (Panel.Panel = 0; Panel.Panel < Panel.PanelCount; ++Panel.Panel)
					{
						Lit += ScreenLight::ColorAt(After, Panel, FVector2D::ZeroVector).R > ScreenLight::ColorAt(Before, Panel, FVector2D::ZeroVector).R + 0.1f ? 1 : 0;
					}

					if (Lit != 1)
					{
						AddError(FString::Printf(TEXT("%d of %d panels light at moment %d of turn %d"), Lit, Panel.PanelCount, Slot, Turn));
					}
				}
			}
		}
	});

	It(TEXT("gives one picture for one beat, whatever was asked before it"), [this]() {
		const TArray<FScreenLayer> Layers = {LayerOf(EScreenGenerator::Smoke), LayerOf(EScreenGenerator::Embers)};
		const TArray<FLinearColor> First = Picture(Layers, 7.3);
		Picture(Layers, 91.0);
		TestTrue(TEXT("the same colours"), First == Picture(Layers, 7.3));
	});

	It(TEXT("gives the same light whichever of two added layers lies beneath"), [this]() {
		const FScreenLayer Rings = LayerOf(EScreenGenerator::Rings);
		const FScreenLayer Beams = LayerOf(EScreenGenerator::Beams);
		TestEqual(TEXT("light"), LightOf(Picture({Rings, Beams}, 1.0)), LightOf(Picture({Beams, Rings}, 1.0)), 1e-4);
	});

	It(TEXT("covers what lies beneath in the normal blend, keeps it at no level, and shows it through a mask"), [this]() {
		FScreenLayer Over = LayerOf(EScreenGenerator::Rings);
		const FScreenLayer Beneath = LayerOf(EScreenGenerator::Gradient);
		Over.Blend = EScreenBlend::Normal;
		TestTrue(TEXT("covered"), Picture({Beneath, Over}, 1.0) == Picture({Over}, 1.0));
		Over.Level = 0.0;
		TestTrue(TEXT("kept"), Picture({Beneath, Over}, 1.0) == Picture({Beneath}, 1.0));
		Over.Level = 1.0;
		Over.Blend = EScreenBlend::Mask;
		TestTrue(TEXT("masked"), LightOf(Picture({Beneath, Over}, 1.0)) < LightOf(Picture({Beneath}, 1.0)));
	});

	It(TEXT("mirrors a turned layer about the picture's own middle, so both halves lean outward alike"), [this]() {
		FScreenLayer Layer = LayerOf(EScreenGenerator::Lines);
		Layer.Place.Rotation = 22.0;
		Layer.bIsMirroredAcross = true;
		const TArray<FLinearColor> Colors = Picture({Layer}, 1.3);
		TestTrue(TEXT("It gives light"), LightOf(Colors) > 0.0);

		for (int32 Place = 0; Place < Colors.Num(); ++Place)
		{
			const int32 Across = Place % Places;
			TestEqual(TEXT("The light opposite"), Colors[Place - Across + Places - 1 - Across].R, Colors[Place].R, 1e-4f);
		}
	});

	It(TEXT("draws a frame alike on both sides of its middle"), [this]() {
		// Neither turned against each other nor ragged: both are meant to be uneven.
		FScreenLayer Layer = LayerOf(EScreenGenerator::Frames);
		Layer.Second = 0.0;
		Layer.Distortion = 0.0;

		for (const double Beat : {0.3, 1.1, 2.6})
		{
			const TArray<FLinearColor> Seen = Picture({Layer}, Beat);

			for (int32 Place = 0; Place < Seen.Num(); ++Place)
			{
				const int32 Across = Place % Places;
				TestEqual(FString::Printf(TEXT("Beat %.1f, place %d over its twin"), Beat, Place), Seen[Place].R, Seen[Place + Places - 1 - 2 * Across].R, 1e-4f);
			}
		}
	});

	It(TEXT("dims a layer before its light is told to be past full, so its brightest keeps its colour and its falloff"), [this]() {
		constexpr double Level = 0.4;
		FScreenLayer Red = LayerOf(EScreenGenerator::Corona);
		Red.Palette = {FLinearColor::Red};
		Red.Glow = 1.0;
		FScreenLayer Dimmed = Red;
		Dimmed.Level = Level;
		const TArray<FLinearColor> Full = Picture({Red}, 0.0);
		const TArray<FLinearColor> Dark = Picture({Dimmed}, 0.0);
		int32 PastFull = 0;

		for (int32 Place = 0; Place < Full.Num(); ++Place)
		{
			TestEqual(FString::Printf(TEXT("White at place %d of the dimmed layer"), Place), Dark[Place].G, 0.0f, 1e-4f);

			if (Full[Place].G > 0.01f)
			{
				// White comes in at half the light past full.
				++PastFull;
				TestEqual(FString::Printf(TEXT("Light at place %d of the dimmed layer"), Place), Dark[Place].R, static_cast<float>(Level) * (1.0f + 2.0f * Full[Place].G), 0.001f);
			}
		}

		TestTrue(FString::Printf(TEXT("%d places past full"), PastFull), PastFull > 0);
	});

	It(TEXT("puts light through every effect and leaves it as it was where none of an effect shows"), [this]() {
		// Nothing round, which a twirl would leave as it was.
		FScreenLayer Layer = LayerOf(EScreenGenerator::Plasma);
		const TArray<FLinearColor> Plain = Picture({Layer}, 1.0);

		for (int32 Kind = static_cast<int32>(EScreenEffect::Pixelate); Kind < static_cast<int32>(EScreenEffect::Count); ++Kind)
		{
			Layer.Effects = {{.Kind = static_cast<EScreenEffect>(Kind), .Wet = 1.0, .Amount = 0.2, .Size = 0.6}};
			TestTrue(FString::Printf(TEXT("effect %d is sound"), Kind), AreColorsSound(Picture({Layer}, 1.0)));
			// White has no hue to turn.
			TestTrue(FString::Printf(TEXT("effect %d changes the picture"), Kind), Picture({Layer}, 1.0) != Plain || static_cast<EScreenEffect>(Kind) == EScreenEffect::HueShift);
			Layer.Effects[0].Wet = 0.0;
			TestTrue(FString::Printf(TEXT("effect %d is gone"), Kind), LightOf(Picture({Layer}, 1.0)) - LightOf(Plain) < 1e-3);
		}
	});

	It(TEXT("cuts light into steps in Posterise whose edges are a texel wide, and leaves what lies between two edges on its step"), [this]() {
		constexpr double Steps = 4.0;
		constexpr int32 Shares = 8;
		FScreenLayer Layer = LayerOf(EScreenGenerator::Gradient);
		Layer.Cycle.Beats = 0.0;
		Layer.Place.Rotation = 25.0;
		const FScreenLayerDrawing Smooth = ScreenMoment::LayerAt(Layer, 0.0);
		Layer.Effects = {{.Kind = EScreenEffect::Posterise, .Wet = 1.0, .Count = static_cast<int32>(Steps)}};
		const FScreenLayerDrawing Stepped = ScreenMoment::LayerAt(Layer, 0.0);
		// A texel of the face, as far across and up it.
		const FVector2D Texel(0.5 * Face().Footprint, Face().Footprint);

		/**
		 * The light of a layer at a place, in steps.
		 */
		const auto LightAt = [](const FScreenLayerDrawing& Drawn, const FVector2D& Within) {
			return Steps * ScreenLight::ColorAt({&Drawn, 1}, Face(), Within).G;
		};
		double Astray = 0.0;
		double Between = 0.0;
		int32 Edges = 0;

		for (int32 Place = 0; Place < 80 * 80; ++Place)
		{
			const FVector2D Within = FVector2D(-0.4, -0.8) + FVector2D(FIntPoint(Place % 80, Place / 80)) * Texel;
			double Sum = 0.0;
			double Least = Steps;
			double Most = 0.0;

			for (int32 Share = 0; Share < Shares * Shares; ++Share)
			{
				const FVector2D Off = (FVector2D(FIntPoint(Share % Shares, Share / Shares)) + 0.5) / Shares - 0.5;
				const double Nearest = FMath::FloorToDouble(LightAt(Smooth, Within + Off * Texel) + 0.5);
				Sum += Nearest;
				Least = FMath::Min(Least, Nearest);
				Most = FMath::Max(Most, Nearest);
			}

			const double Shown = LightAt(Stepped, Within);
			const bool bIsEdge = Most > Least;
			Edges += bIsEdge ? 1 : 0;
			Astray = FMath::Max(Astray, FMath::Abs(Shown - Sum / (Shares * Shares)));
			Between = bIsEdge ? Between : FMath::Max(Between, FMath::Abs(Shown - Least));
		}

		TestTrue(FString::Printf(TEXT("%d texels on an edge"), Edges), Edges > 40);
		TestTrue(FString::Printf(TEXT("a texel shows the mean of the steps in it, but for %.3f of one"), Astray), Astray < 0.15);
		TestTrue(FString::Printf(TEXT("a texel between two edges is %.5f off its step"), Between), Between < 1e-4);
	});

	It(TEXT("keeps a plain light on its step in Posterise, one that lies on an edge too"), [this]() {
		FScreenLayer Layer = Plain();
		Layer.Palette = {FLinearColor(0.375f, 0.375f, 0.375f)};
		Layer.Effects = {{.Kind = EScreenEffect::Posterise, .Wet = 1.0, .Count = 4}};
		const TArray<FLinearColor> Stepped = Picture({Layer}, 0.0);
		TestTrue(FString::Printf(TEXT("the light is %.3f"), Stepped[0].G), !Stepped.ContainsByPredicate([](const FLinearColor& Color) {
			return !FMath::IsNearlyEqual(Color.G, 0.5f, 1e-4f);
		}));
	});

	It(TEXT("lays one picture over another as mixing the two in one pass does, in every crossing"), [this]() {
		const FScreenUseDrawing Beneath = Coming({LayerOf(EScreenGenerator::Plasma)}, ScreenText::StageCrossingCut, 1.0f);

		for (int32 Crossing = ScreenText::StageCrossingCut; Crossing <= ScreenText::StageCrossingIris; ++Crossing)
		{
			for (const float Crossed : {0.0f, 0.2f, 0.5f, 0.7f, 1.0f})
			{
				const FScreenUseDrawing Over = Coming({LayerOf(EScreenGenerator::Rings), LayerOf(EScreenGenerator::Beams)}, Crossing, Crossed);

				for (int32 Place = 0; Place < Places * Places; ++Place)
				{
					const FVector2D Within = WithinAt(Place);
					// What of a white and of a black picture is left tells the shares the two are mixed by.
					const float Goes = ScreenLight::ComposedOver(FLinearColor::White, Coming({}, Crossing, Crossed), Face(), Within).R;
					const float Comes = ScreenLight::ComposedOver(FLinearColor::Black, Coming({Plain()}, Crossing, Crossed), Face(), Within).R;
					const FLinearColor Mixed = Goes * ScreenLight::ColorAt(Beneath.Layers, Face(), Within) + Comes * ScreenLight::ColorAt(Over.Layers, Face(), Within);

					if (!ScreenLight::ColorAt({Beneath, Over}, Face(), Within).Equals(ScreenLight::HeldToWhite(Mixed), 1e-4f))
					{
						AddError(FString::Printf(TEXT("crossing %d at %.1f is another picture at place %d"), Crossing, Crossed, Place));
					}

					if (Crossing != ScreenText::StageCrossingDip && !FMath::IsNearlyEqual(Goes + Comes, 1.0f, 1e-4f))
					{
						AddError(FString::Printf(TEXT("crossing %d at %.1f loses light at place %d"), Crossing, Crossed, Place));
					}
				}
			}
		}
	});

	It(TEXT("shows only the old picture before a crossing and only the new one after it, past the frame too"), [this]() {
		ScreenText::FStageFaceMap Wide = Face();
		Wide.Right = ScreenText::float2(5.0, 0.0);
		Wide.Up = ScreenText::float2(0.0, 3.0);

		for (int32 Crossing = ScreenText::StageCrossingCut; Crossing <= ScreenText::StageCrossingIris; ++Crossing)
		{
			for (int32 Place = 0; Place < Places * Places; ++Place)
			{
				TestEqual(TEXT("before"), ScreenLight::ComposedOver(FLinearColor::White, Coming({}, Crossing, 0.0f), Wide, WithinAt(Place)).R, 1.0f, 1e-5f);
				TestEqual(TEXT("after"), ScreenLight::ComposedOver(FLinearColor::White, Coming({}, Crossing, 1.0f), Wide, WithinAt(Place)).R, 0.0f, 1e-5f);
			}
		}
	});

	It(TEXT("dips through black, wipes from the left and opens an iris from the centre"), [this]() {
		/**
		 * How much white shows of a white picture on its way over black, at a place.
		 */
		const auto Shown = [](const int32 Crossing, const float Crossed, const FVector2D& Within) {
			return ScreenLight::ComposedOver(FLinearColor::Black, Coming({Plain()}, Crossing, Crossed), Face(), Within).R;
		};

		TestEqual(TEXT("nothing new in the first half of a dip"), Shown(ScreenText::StageCrossingDip, 0.5f, FVector2D::ZeroVector), 0.0f, 1e-5f);
		TestEqual(TEXT("nothing old in its second"), ScreenLight::ComposedOver(FLinearColor::White, Coming({}, ScreenText::StageCrossingDip, 0.5f), Face(), FVector2D::ZeroVector).R, 0.0f, 1e-5f);
		TestEqual(TEXT("half a cross"), Shown(ScreenText::StageCrossingCross, 0.5f, FVector2D::ZeroVector), 0.5f, 1e-5f);
		TestEqual(TEXT("the left of a wipe"), Shown(ScreenText::StageCrossingWipe, 0.5f, FVector2D(-0.8, 0.0)), 1.0f, 1e-5f);
		TestEqual(TEXT("its right"), Shown(ScreenText::StageCrossingWipe, 0.5f, FVector2D(0.8, 0.0)), 0.0f, 1e-5f);
		TestEqual(TEXT("the centre of an iris"), Shown(ScreenText::StageCrossingIris, 0.5f, FVector2D::ZeroVector), 1.0f, 1e-5f);
		TestEqual(TEXT("its corner"), Shown(ScreenText::StageCrossingIris, 0.5f, FVector2D(1.0, 1.0)), 0.0f, 1e-5f);
	});

	It(TEXT("holds pictures to full white once all are in, not each on its way"), [this]() {
		const FScreenUseDrawing Bright = Coming({Plain(), Plain(), Plain()}, ScreenText::StageCrossingCut, 1.0f);
		const FScreenUseDrawing Black = Coming({}, ScreenText::StageCrossingCross, 0.5f);
		TestEqual(TEXT("three times white, half gone"), ScreenLight::ColorAt({Bright, Black}, Face(), FVector2D::ZeroVector).R, 1.0f, 1e-5f);
	});

	It(TEXT("throws no generator to another place when a parameter of its own moves a little late in the show"), [this]() {
		for (int32 Index = 0; Index < ScreenText::StageGeneratorCount; ++Index)
		{
			for (double FScreenLayer::* const Own : {&FScreenLayer::First, &FScreenLayer::Second, &FScreenLayer::Distortion})
			{
				// A picture that a small change leaves in place changes as little after many cycles as after few.
				TStaticArray<double, 2> Changes{InPlace, 0.0};

				for (int32 Late = 0; Late < 2; ++Late)
				{
					for (int32 Step = 0; Step < 8; ++Step)
					{
						FScreenLayer Layer = LayerOf(static_cast<EScreenGenerator>(Index));
						const double Moment = 0.3 + 0.5 * Step + 4000.0 * Late;
						Layer.*Own = 0.5;
						const TArray<FLinearColor> Before = Picture({Layer}, Moment);
						Layer.*Own = 0.501;
						const TArray<FLinearColor> After = Picture({Layer}, Moment);

						for (int32 Place = 0; Place < Before.Num(); ++Place)
						{
							Changes[Late] += FMath::Abs(After[Place].R - Before[Place].R);
						}
					}
				}

				TestTrue(FString::Printf(TEXT("generator %d: %.3f early, %.3f late"), Index, Changes[0], Changes[1]), Changes[1] < 4.0 * Changes[0] + 2.0);
			}
		}
	});

	It(TEXT("runs an effect on by its phase as by its beats"), [this]() {
		FScreenLayer Layer = LayerOf(EScreenGenerator::Plasma);
		Layer.Cycle.Beats = 0.0;
		Layer.Effects = {{.Kind = EScreenEffect::Glitch, .Wet = 1.0, .Amount = 0.4, .Size = 0.6, .Beats = 4.0}};
		const TArray<FLinearColor> Later = Picture({Layer}, 3.0);
		Layer.Effects[0].Phase = 180.0;
		TestTrue(TEXT("half a cycle ahead"), Picture({Layer}, 1.0) == Later);
	});

	It(TEXT("pulls red and blue apart along the angle of a split, with green where it was"), [this]() {
		constexpr double Apart = 0.3;
		FScreenLayer Layer = LayerOf(EScreenGenerator::Plasma);
		Layer.Cycle.Beats = 0.0;
		const TArray<FScreenLayerDrawing> Whole = {ScreenMoment::LayerAt(Layer, 1.0)};

		for (const double Angle : {0.0, 45.0, 90.0, -135.0})
		{
			Layer.Effects = {{.Kind = EScreenEffect::Split, .Wet = 1.0, .Angle = Angle, .Size = Apart}};
			const TArray<FScreenLayerDrawing> Pulled = {ScreenMoment::LayerAt(Layer, 1.0)};
			// A unit of the picture is half the face across, which is twice its height.
			const FVector2D Away = Apart * FVector2D(0.5 * FMath::Cos(FMath::DegreesToRadians(Angle)), FMath::Sin(FMath::DegreesToRadians(Angle)));
			double Most = 0.0;

			for (int32 Place = 0; Place < Places * Places; ++Place)
			{
				const FVector2D Within = WithinAt(Place);
				const FLinearColor Color = ScreenLight::ColorAt(Pulled, Face(), Within);
				Most = FMath::Max3(Most, FMath::Abs(static_cast<double>(Color.R) - ScreenLight::ColorAt(Whole, Face(), Within - Away).R), FMath::Abs(static_cast<double>(Color.B) - ScreenLight::ColorAt(Whole, Face(), Within + Away).B));
				TestEqual(FString::Printf(TEXT("green at place %d at %.0f degrees"), Place, Angle), Color.G, ScreenLight::ColorAt(Whole, Face(), Within).G, 0.0f);
			}

			TestTrue(FString::Printf(TEXT("at %.0f degrees no place is off by more than %.6f"), Angle, Most), Most < 1e-4);
		}
	});
}

#endif
