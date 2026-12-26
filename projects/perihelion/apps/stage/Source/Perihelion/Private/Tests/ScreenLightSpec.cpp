#include "Misc/AutomationTest.h"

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
		const FIntPoint Cell(Place % Places, Place / Places);
		const FVector2D Within = 2.0 * FVector2D(Cell) / (Places - 1) - FVector2D::UnitVector;
		Colors.Add(Perihelion::ScreenLight::ColorAt(Drawn, Face(), Within));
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

	It(TEXT("crosses from one picture into another by the crossing's own way"), [this]() {
		FScreenUseDrawing Use;
		Use.Layers = {ScreenMoment::LayerAt(LayerOf(EScreenGenerator::Gradient), 0.0)};
		Use.Crossed = 0.5f;

		for (int32 Crossing = ScreenText::StageCrossingCut; Crossing <= ScreenText::StageCrossingIris; ++Crossing)
		{
			Use.Crossing = Crossing;
			Use.Crossed = 1.0f;
			TestTrue(FString::Printf(TEXT("crossing %d ends in black"), Crossing), ScreenLight::ColorAt(Use, Face(), FVector2D(0.3, 0.3)).IsAlmostBlack());
		}
	});
}

#endif
