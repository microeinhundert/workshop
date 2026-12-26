#include "Misc/AutomationTest.h"

#include "Containers/StaticArray.h"

#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"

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
	TArray<Perihelion::ScreenText::FStageScreenLayer> Drawn;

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
 * Whether every colour is a number, none negative and none above what a core that runs to white may reach.
 */
static bool AreColorsSound(const TConstArrayView<FLinearColor> Colors)
{
	return !Colors.ContainsByPredicate([](const FLinearColor& Color) {
		return !FMath::IsFinite(Color.R) || Color.R < 0.0f || Color.R > 1.5f;
	});
}

/**
 * The end of a parameter's range that a bit of a mask picks.
 */
static double EndOf(const int32 Mask, const int32 Bit, const double Least, const double Most)
{
	return (Mask >> Bit & 1) != 0 ? Most : Least;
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
					const double Moment = Chase.Beats * (Turn + static_cast<double>(Slot) / Panel.PanelCount);
					const TArray<ScreenText::FStageScreenLayer> Before = {ScreenMoment::LayerAt(Chase, Moment - 0.001)};
					const TArray<ScreenText::FStageScreenLayer> After = {ScreenMoment::LayerAt(Chase, Moment + 0.001)};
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
		Layer.Rotation = 22.0;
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

		for (int32 Kind = static_cast<int32>(EScreenEffect::Pixelate); Kind <= static_cast<int32>(EScreenEffect::Split); ++Kind)
		{
			Layer.Effects = {{.Kind = static_cast<EScreenEffect>(Kind), .Wet = 1.0, .Amount = 0.2, .Size = 0.6}};
			TestTrue(FString::Printf(TEXT("effect %d is sound"), Kind), AreColorsSound(Picture({Layer}, 1.0)));
			// White has no hue to turn.
			TestTrue(FString::Printf(TEXT("effect %d changes the picture"), Kind), Picture({Layer}, 1.0) != Plain || static_cast<EScreenEffect>(Kind) == EScreenEffect::HueShift);
			Layer.Effects[0].Wet = 0.0;
			TestTrue(FString::Printf(TEXT("effect %d is gone"), Kind), LightOf(Picture({Layer}, 1.0)) - LightOf(Plain) < 1e-3);
		}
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
		Layer.Beats = 0.0;
		Layer.Effects = {{.Kind = EScreenEffect::Glitch, .Wet = 1.0, .Amount = 0.4, .Size = 0.6, .Beats = 4.0}};
		const TArray<FLinearColor> Later = Picture({Layer}, 3.0);
		Layer.Effects[0].Phase = 180.0;
		TestTrue(TEXT("half a cycle ahead"), Picture({Layer}, 1.0) == Later);
	});

	It(TEXT("throws the bands of a glitch along its angle, each whole, and level ones as if it had none"), [this]() {
		// How far the bands of this seed are thrown at the first beat, from the fifth below the centre up, in parts of
		// 2^23.
		constexpr int32 Lowest = -5;
		constexpr int32 Thrown[] = {-6013307, -2172802, -5962408, -5969966, 3524848, 0, -2000513, 1433176, 0, 5005593};
		constexpr double BandWidth = 0.5;
		FScreenLayer Layer = LayerOf(EScreenGenerator::Plasma);
		Layer.Beats = 0.0;
		const TArray<ScreenText::FStageScreenLayer> Whole = {ScreenMoment::LayerAt(Layer, 1.0)};

		for (const double Angle : {0.0, 45.0, 90.0, -135.0})
		{
			Layer.Effects = {{.Kind = EScreenEffect::Glitch, .Wet = 1.0, .Amount = 1.0, .Size = BandWidth, .Seed = 905, .Beats = 4.0}};

			if (Angle != 0.0)
			{
				Layer.Effects[0].Angle = Angle;
			}

			const TArray<ScreenText::FStageScreenLayer> Torn = {ScreenMoment::LayerAt(Layer, 1.0)};
			const FVector2D Along(FMath::Cos(FMath::DegreesToRadians(Angle)), FMath::Sin(FMath::DegreesToRadians(Angle)));
			double Most = 0.0;

			for (int32 Place = 0; Place < 400; ++Place)
			{
				// Places off the bands' edges, each a float as the shaders have it.
				const FIntPoint Cell(Place % 20, Place / 20);
				const FVector2f At(static_cast<float>(Cell.X) * 0.19f - 1.87f, static_cast<float>(Cell.Y) * 0.097f - 0.93f);
				const int32 Band = FMath::FloorToInt32((Along.X * At.Y - Along.Y * At.X) / BandWidth);
				const double Jump = Thrown[Band - Lowest] / 8388608.0;
				const FVector2D Read(static_cast<float>(At.X + Jump * Along.X), static_cast<float>(At.Y + Jump * Along.Y));
				const FLinearColor Expected = ScreenLight::ColorAt(Whole, Face(), FVector2D(0.5 * Read.X, Read.Y));
				const FLinearColor Color = ScreenLight::ColorAt(Torn, Face(), FVector2D(0.5 * At.X, At.Y));
				Most = FMath::Max(Most, FMath::Abs(static_cast<double>(Color.R) - Expected.R));
			}

			TestTrue(FString::Printf(TEXT("at %.0f degrees no place is off by more than %.6f"), Angle, Most), Angle == 0.0 ? Most == 0.0 : Most < 1e-4);
		}
	});

	It(TEXT("pulls red and blue apart along the angle of a split, with green where it was"), [this]() {
		constexpr double Apart = 0.3;
		FScreenLayer Layer = LayerOf(EScreenGenerator::Plasma);
		Layer.Beats = 0.0;
		const TArray<ScreenText::FStageScreenLayer> Whole = {ScreenMoment::LayerAt(Layer, 1.0)};

		for (const double Angle : {0.0, 45.0, 90.0, -135.0})
		{
			Layer.Effects = {{.Kind = EScreenEffect::Split, .Wet = 1.0, .Angle = Angle, .Size = Apart}};
			const TArray<ScreenText::FStageScreenLayer> Pulled = {ScreenMoment::LayerAt(Layer, 1.0)};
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
