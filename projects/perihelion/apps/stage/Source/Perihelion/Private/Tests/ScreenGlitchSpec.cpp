#include "Misc/AutomationTest.h"

#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * How the glitch of a layer of the screens tears it: how wide its slices are, how far each is thrown and how far its
 * colours part, read from the picture the shaders' own text draws.
 */
BEGIN_DEFINE_SPEC(FScreenGlitchSpec, "Perihelion.ScreenGlitch", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How far the three colours of a slice are thrown along the glitch's direction, picture units.
 */
struct FThrown
{
	/**
	 * The red.
	 */
	double Red = 0.0;

	/**
	 * The green, which is how far the slice itself is.
	 */
	double Green = 0.0;

	/**
	 * The blue.
	 */
	double Blue = 0.0;

	/**
	 * How far red and blue are off the green.
	 */
	double Parting() const
	{
		return FMath::Min(0.35 * FMath::Abs(Green), 0.06);
	}
};

/**
 * The `Size` the glitches are tried at, whose thin slices are half as wide and whose thick ones three times.
 */
static constexpr double Size = 0.2;

/**
 * How many thin slices a thick one is wide.
 */
static constexpr int32 ThinInThick = 6;

/**
 * How many thin slices are looked at on either side of the centre.
 */
static constexpr int32 Aside = 3 * ThinInThick;

/**
 * How far off a place read back from a light may be, picture units.
 */
static constexpr double Close = 1e-4;

/**
 * A glitch at its fullest.
 */
static Perihelion::FScreenEffect Glitch(const double Amount, const double Angle, const int32 Seed)
{
	return {.Kind = Perihelion::EScreenEffect::Glitch, .Wet = 1.0, .Amount = Amount, .Angle = Angle, .Size = Size, .Seed = Seed, .Beats = 4.0};
}

/**
 * A white layer that stands still, with some effects, as it is drawn at the show's first beat.
 */
static TArray<Perihelion::FScreenLayerDrawing> Drawn(const Perihelion::EScreenGenerator Generator, const TConstArrayView<Perihelion::FScreenEffect> Effects)
{
	Perihelion::FScreenLayer Layer;
	Layer.Generator = Generator;
	Layer.Palette = {FLinearColor::White};
	Layer.Cycle.Beats = 0.0;
	Layer.Softness = 0.0;
	Layer.First = 0.0;
	Layer.Second = 1.0;
	Layer.Effects = Effects;

	return {Perihelion::ScreenMoment::LayerAt(Layer, 1.0)};
}

/**
 * The colour of a layer at a place of the picture.
 */
static FLinearColor ColorAt(const TConstArrayView<Perihelion::FScreenLayerDrawing> Layers, const FVector2D& Place)
{
	Perihelion::ScreenText::FStageFaceMap Face{};
	Face.Right = Perihelion::ScreenText::float2(2.0, 0.0);
	Face.Up = Perihelion::ScreenText::float2(0.0, 1.0);
	Face.Footprint = 0.02f;
	Face.Aspect = 2.0f;
	Face.PanelCount = 1;

	return Perihelion::ScreenLight::ColorAt(Layers, Face, FVector2D(0.5 * Place.X, Place.Y));
}

/**
 * How far some effects throw every thin slice upright across the picture, from the one furthest right. The layer is a
 * ramp whose light grows all the way up, so a light tells how high it was read.
 */
static TArray<FThrown> ThrownBy(const TConstArrayView<Perihelion::FScreenEffect> Effects)
{
	using namespace Perihelion;

	const TArray<FScreenLayerDrawing> Ramp = Drawn(EScreenGenerator::Gradient, {});
	const TArray<FScreenLayerDrawing> Torn = Drawn(EScreenGenerator::Gradient, Effects);
	TArray<FThrown> Slices;

	for (int32 Slice = -Aside; Slice < Aside; ++Slice)
	{
		const FVector2D Place(-(Slice + 0.5) * Size / 2.0, 0.5);

		/**
		 * How far above the place the ramp has a light.
		 */
		const auto Above = [&Ramp, &Place](const float Light) {
			double Under = -0.9;
			double Over = 0.9;

			for (int32 Halving = 0; Halving < 30; ++Halving)
			{
				const double Middle = (Under + Over) / 2.0;
				const bool bIsUnder = ColorAt(Ramp, Place + FVector2D(0.0, Middle)).G < Light;
				Under = bIsUnder ? Middle : Under;
				Over = bIsUnder ? Over : Middle;
			}

			return (Under + Over) / 2.0;
		};

		const FLinearColor Color = ColorAt(Torn, Place);
		Slices.Add({.Red = Above(Color.R), .Green = Above(Color.G), .Blue = Above(Color.B)});
	}

	return Slices;
}

/**
 * The first seed whose upright glitch of an amount throws at least a fourth of the slices and leaves at least a fourth
 * where they are; where none of those tried does, it fails and gives 0.
 */
int32 SeedThrowing(const double Amount)
{
	constexpr int32 Seeds = 64;

	for (int32 Seed = 0; Seed < Seeds; ++Seed)
	{
		int32 Thrown = 0;

		for (const FThrown& Slice : ThrownBy({Glitch(Amount, 90.0, Seed)}))
		{
			Thrown += FMath::Abs(Slice.Green) > Close ? 1 : 0;
		}

		if (2 * Thrown >= Aside && 2 * Thrown <= 3 * Aside)
		{
			return Seed;
		}
	}

	AddError(FString::Printf(TEXT("none of the seeds 0 to %d throws a fourth of the slices by up to %.1f and leaves a fourth"), Seeds - 1, Amount));

	return 0;
}

END_DEFINE_SPEC(FScreenGlitchSpec)

void FScreenGlitchSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("throws some thick and some thin slices, most a little and a few far, and none past its amount"), [this]() {
		constexpr double Amount = 0.5;
		constexpr int32 Seeds = 400;
		int32 Thrown = 0;
		int32 Little = 0;
		int32 WholeThick = 0;
		int32 LoneThin = 0;
		double Farthest = 0.0;

		for (int32 Seed = 0; Seed < Seeds; ++Seed)
		{
			const TArray<FThrown> Slices = ThrownBy({Glitch(Amount, 90.0, Seed)});

			for (int32 Thick = 0; Thick < Slices.Num(); Thick += ThinInThick)
			{
				int32 Alike = 0;

				for (int32 Slice = Thick; Slice < Thick + ThinInThick; ++Slice)
				{
					const double Far = FMath::Abs(Slices[Slice].Green);
					Farthest = FMath::Max(Farthest, Far);
					Thrown += Far > Close ? 1 : 0;
					Little += Far > Close && Far < Amount / 4.0 ? 1 : 0;
					Alike += FMath::IsNearlyEqual(Slices[Slice].Green, Slices[Thick].Green, Close) ? 1 : 0;
				}

				const double Second = Slices[Thick + 1].Green;
				WholeThick += Alike == ThinInThick && FMath::Abs(Slices[Thick].Green) > Close ? 1 : 0;
				LoneThin += !FMath::IsNearlyEqual(Second, Slices[Thick].Green, Close) && !FMath::IsNearlyEqual(Second, Slices[Thick + 2].Green, Close) ? 1 : 0;
			}
		}

		const double Share = static_cast<double>(Thrown) / (Seeds * 2 * Aside);
		TestTrue(FString::Printf(TEXT("%.2f of the picture is thrown"), Share), Share > 0.25 && Share < 0.5);
		TestTrue(FString::Printf(TEXT("%d of %d thrown slices jump a little"), Little, Thrown), 2 * Little > Thrown);
		TestTrue(FString::Printf(TEXT("the farthest jump is %.4f"), Farthest), Farthest > 0.8 * Amount && Farthest < Amount + Close);
		TestTrue(FString::Printf(TEXT("%d thick slices are thrown whole"), WholeThick), WholeThick > Seeds / 10);
		TestTrue(FString::Printf(TEXT("%d thin slices are thrown alone"), LoneThin), LoneThin > Seeds / 10);
	});

	It(TEXT("parts red and blue where a slice is thrown, and by its wet as far as it is thrown"), [this]() {
		for (int32 Seed = 0; Seed < 20; ++Seed)
		{
			FScreenEffect Effect = Glitch(0.5, 90.0, Seed);
			const TArray<FThrown> Full = ThrownBy({Effect});
			Effect.Wet = 0.4;
			const TArray<FThrown> Partly = ThrownBy({Effect});

			for (int32 Slice = 0; Slice < Full.Num(); ++Slice)
			{
				const double Parting = Full[Slice].Parting();
				const FString Name = FString::Printf(TEXT("slice %d of seed %d"), Slice, Seed);
				TestEqual(Name + TEXT(": red"), Full[Slice].Red, Full[Slice].Green - Parting, Close);
				TestEqual(Name + TEXT(": blue"), Full[Slice].Blue, Full[Slice].Green + Parting, Close);
				TestEqual(Name + TEXT(": partly"), Partly[Slice].Green, 0.4 * Full[Slice].Green, Close);
				TestEqual(Name + TEXT(": partly red"), Partly[Slice].Red, 0.4 * Full[Slice].Red, Close);
			}
		}
	});

	It(TEXT("leaves the layer to the bit where no slice is thrown, and all of it at no amount and no wet"), [this]() {
		const int32 Seed = SeedThrowing(0.5);
		const TArray<FScreenLayerDrawing> Whole = Drawn(EScreenGenerator::Plasma, {});
		const TArray<FScreenLayerDrawing> Torn = Drawn(EScreenGenerator::Plasma, {Glitch(0.5, 90.0, Seed)});
		const TArray<FScreenLayerDrawing> Still = Drawn(EScreenGenerator::Plasma, {Glitch(0.0, 30.0, Seed)});
		FScreenEffect Dry = Glitch(0.5, 30.0, Seed);
		Dry.Wet = 0.0;
		const TArray<FScreenLayerDrawing> Gone = Drawn(EScreenGenerator::Plasma, {Dry});
		const TArray<FThrown> Slices = ThrownBy({Glitch(0.5, 90.0, Seed)});
		int32 Untouched = 0;

		for (int32 Slice = 0; Slice < Slices.Num(); ++Slice)
		{
			for (int32 Row = 0; Row < 20; ++Row)
			{
				const FVector2D Place(-(Slice - Aside + 0.5) * Size / 2.0, Row * 0.097 - 0.93);
				const FLinearColor Color = ColorAt(Whole, Place);
				TestTrue(FString::Printf(TEXT("no amount at slice %d, row %d"), Slice, Row), ColorAt(Still, Place) == Color);
				TestTrue(FString::Printf(TEXT("no wet at slice %d, row %d"), Slice, Row), ColorAt(Gone, Place) == Color);

				if (FMath::Abs(Slices[Slice].Green) < Close)
				{
					++Untouched;
					TestTrue(FString::Printf(TEXT("slice %d, row %d"), Slice, Row), ColorAt(Torn, Place) == Color);
				}
			}
		}

		TestTrue(FString::Printf(TEXT("%d places are in no thrown slice of seed %d"), Untouched, Seed), Untouched > 100);
	});

	It(TEXT("lays its slices along its angle and throws and parts them along it"), [this]() {
		const int32 Seed = SeedThrowing(0.5);
		const TArray<FThrown> Slices = ThrownBy({Glitch(0.5, 90.0, Seed)});
		const TArray<FScreenLayerDrawing> Whole = Drawn(EScreenGenerator::Plasma, {});

		for (const double Angle : {0.0, 45.0, 90.0, -135.0})
		{
			const TArray<FScreenLayerDrawing> Torn = Drawn(EScreenGenerator::Plasma, {Glitch(0.5, Angle, Seed)});
			const FVector2D Along(FMath::Cos(FMath::DegreesToRadians(Angle)), FMath::Sin(FMath::DegreesToRadians(Angle)));
			double Most = 0.0;

			for (int32 Slice = 0; Slice < Slices.Num(); ++Slice)
			{
				for (int32 Step = -8; Step <= 8; ++Step)
				{
					// The middle of a slice, so many steps along it.
					const FVector2D Place = 0.1 * Step * Along + (Slice - Aside + 0.5) * Size / 2.0 * FVector2D(-Along.Y, Along.X);
					const FLinearColor Color = ColorAt(Torn, Place);
					Most = FMath::Max(Most, FMath::Abs(static_cast<double>(Color.R) - ColorAt(Whole, Place + Slices[Slice].Red * Along).R));
					Most = FMath::Max(Most, FMath::Abs(static_cast<double>(Color.G) - ColorAt(Whole, Place + Slices[Slice].Green * Along).G));
					Most = FMath::Max(Most, FMath::Abs(static_cast<double>(Color.B) - ColorAt(Whole, Place + Slices[Slice].Blue * Along).B));
				}
			}

			TestTrue(FString::Printf(TEXT("at %.0f degrees no place of seed %d is off by more than %.6f"), Angle, Seed, Most), Most < 1e-3);
		}
	});

	It(TEXT("adds its parting to that of a split on the same layer"), [this]() {
		constexpr double Apart = 0.1;
		const FScreenEffect Torn = Glitch(0.4, 90.0, SeedThrowing(0.4));
		const TArray<FThrown> Alone = ThrownBy({Torn});
		const TArray<FThrown> Both = ThrownBy({Torn, {.Kind = EScreenEffect::Split, .Wet = 1.0, .Angle = 90.0, .Size = Apart}});

		for (int32 Slice = 0; Slice < Alone.Num(); ++Slice)
		{
			TestEqual(FString::Printf(TEXT("the red of slice %d"), Slice), Both[Slice].Red, Alone[Slice].Red - Apart, Close);
			TestEqual(FString::Printf(TEXT("the green of slice %d"), Slice), Both[Slice].Green, Alone[Slice].Green, Close);
			TestEqual(FString::Printf(TEXT("the blue of slice %d"), Slice), Both[Slice].Blue, Alone[Slice].Blue + Apart, Close);
		}
	});
}

#endif
