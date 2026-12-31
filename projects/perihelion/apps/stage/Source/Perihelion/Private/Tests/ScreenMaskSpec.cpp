#include "Misc/AutomationTest.h"
#include "UObject/Class.h"

#include "PerihelionScreenGenerator.h"
#include "Screens/ScreenLight.h"
#include "Screens/ScreenMoment.h"
#include "Stage/ScreenDefaults.h"
#include "Stage/ScreenEffects.h"
#include "Svg/SvgBuild.h"
#include "Svg/SvgReader.h"

#if WITH_DEV_AUTOMATION_TESTS

/**
 * A layer that a drawing masks, over what lies beneath it, as the shaders' own text draws it.
 */
BEGIN_DEFINE_SPEC(FScreenMaskSpec, "Perihelion.ScreenMask", EAutomationTestFlags::ProductFilter | EAutomationTestFlags_ApplicationContextMask)

/**
 * How many texels the face has each way.
 */
static constexpr int32 Texels = 32;

/**
 * The left half of the picture, past the ends of the face, on which its own edges would fall.
 */
static constexpr const TCHAR* LeftHalf = TEXT("<rect x=\"-64\" y=\"-64\" width=\"96\" height=\"192\"/>");

/**
 * The whole of it, in white.
 */
static constexpr const TCHAR* WholeFace = TEXT("<rect x=\"-64\" y=\"-64\" width=\"192\" height=\"192\" fill=\"#fff\"/>");

/**
 * A mark that no turn, shift or size leaves as it was.
 */
static constexpr const TCHAR* Mark = TEXT("<path fill=\"#fff\" d=\"M8 12H50V24H20V56H8z\"/>");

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
 * A layer that shows some elements in a view box of 64 by 64, in their own colours.
 */
static Perihelion::FScreenLayer LayerOf(const FString& Elements)
{
	using namespace Perihelion;

	FScreenLayer Layer = ScreenDefaults::LayerOf(EScreenGenerator::Drawing);
	const auto Picture = SvgReader::PictureOf(FString::Printf(TEXT("<svg viewBox=\"0 0 64 64\">%s</svg>"), *Elements));
	Layer.Palette = {FLinearColor::White};
	Layer.DrawingLook.Paint = EScreenDrawingPaint::Own;
	Layer.Drawing = MakeShared<const FSvgDrawing>(SvgBuild::DrawingOf(Picture.GetValue()).StealValue());

	return Layer;
}

/**
 * A generator's layer in two colours, over which no other layer looks the same.
 */
static Perihelion::FScreenLayer Drawn(const Perihelion::EScreenGenerator Generator)
{
	Perihelion::FScreenLayer Layer = Generator == Perihelion::EScreenGenerator::Drawing ? LayerOf(WholeFace) : Perihelion::ScreenDefaults::LayerOf(Generator);
	Layer.Palette = {FLinearColor(0.1f, 0.3f, 0.9f), FLinearColor(1.0f, 0.6f, 0.2f)};

	return Layer;
}

/**
 * A layer with a mask.
 */
static Perihelion::FScreenLayer Masked(Perihelion::FScreenLayer Layer, const Perihelion::FScreenLayer& Mask)
{
	Layer.Mask = {Mask};

	return Layer;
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
 * The colours a stack gives at a beat, texel by texel from the top left.
 */
static TArray<FLinearColor> PictureOf(const TConstArrayView<Perihelion::FScreenLayer> Stack, const double Beat = 0.7)
{
	using namespace Perihelion;

	TArray<FScreenLayerDrawing> Layers;
	TArray<FLinearColor> Colors;

	for (const FScreenLayer& Layer : Stack)
	{
		Layers.Add(ScreenMoment::LayerAt(Layer, Beat));
	}

	for (int32 Texel = 0; Texel < Texels * Texels; ++Texel)
	{
		const int32 Row = Texel / Texels;
		Colors.Add(ScreenLight::ColorAt(Layers, Face(), FVector2D(2.0 * (Texel % Texels + 0.5) / Texels - 1.0, 1.0 - 2.0 * (Row + 0.5) / Texels)));
	}

	return Colors;
}

/**
 * How many texels of two pictures differ by more than a tolerance, among those that a rule picks.
 */
static int32 DifferingIn(const TConstArrayView<FLinearColor> One, const TConstArrayView<FLinearColor> Other, const TFunctionRef<bool(int32 Across)>& IsLookedAt, const float Tolerance = 0.0f)
{
	int32 Differing = 0;

	for (int32 Texel = 0; Texel < One.Num(); ++Texel)
	{
		// Equal colours are within no tolerance at all by `Equals`.
		const bool bIsSame = One[Texel] == Other[Texel] || One[Texel].Equals(Other[Texel], Tolerance);
		Differing += IsLookedAt(Texel % Texels) && !bIsSame ? 1 : 0;
	}

	return Differing;
}

/**
 * Whether a texel lies in the left half, away from its edge.
 */
static bool IsLeft(const int32 Across)
{
	return Across < Texels / 2 - 1;
}

/**
 * Whether it lies in the right half, away from its edge.
 */
static bool IsRight(const int32 Across)
{
	return Across > Texels / 2;
}

/**
 * Whether it is any.
 */
static bool IsAny(const int32 /*Across*/)
{
	return true;
}

/**
 * Fails where a layer over another does not show whole where its mask is and leave the other as it is elsewhere.
 */
void TestMasks(const FString& What, const Perihelion::FScreenLayer& Beneath, const Perihelion::FScreenLayer& Layer)
{
	const TArray<FLinearColor> Below = PictureOf({Beneath});
	const TArray<FLinearColor> Whole = PictureOf({Beneath, Layer});
	const TArray<FLinearColor> Picture = PictureOf({Beneath, Masked(Layer, LayerOf(LeftHalf))});
	constexpr float Rounding = 1e-5f;

	TestTrue(What + TEXT(" changes what lies beneath it"), DifferingIn(Below, Whole, &IsRight, Rounding) > 0);
	TestEqual(What + TEXT(": texels that are not as the layer has them where its mask is"), DifferingIn(Picture, Whole, &IsLeft, Rounding), 0);
	TestEqual(What + TEXT(": texels that are not as they were where it is not"), DifferingIn(Picture, Below, &IsRight, Rounding), 0);
}

END_DEFINE_SPEC(FScreenMaskSpec)

void FScreenMaskSpec::Define()
{
	using namespace Perihelion;

	It(TEXT("cuts every generator, and leaves what lies beneath as it was where the drawing is not"), [this]() {
		const UEnum* const Names = StaticEnum<EPerihelionScreenGenerator>();

		for (int32 Generator = 0; Generator < static_cast<int32>(EScreenGenerator::ProgrammedCount); ++Generator)
		{
			FScreenLayer Layer = Drawn(static_cast<EScreenGenerator>(Generator));
			// Some of them are dark at one moment.
			Layer.Blend = EScreenBlend::Normal;
			// What lies beneath is no generator in the same colours.
			FScreenLayer Beneath = Drawn(EScreenGenerator::Gradient);
			Beneath.Palette = {FLinearColor(0.2f, 0.8f, 0.4f)};
			TestMasks(Names->GetNameStringByIndex(Generator), Beneath, Layer);
		}
	});

	It(TEXT("cuts a layer in every blend"), [this]() {
		for (int32 Blend = 0; Blend < static_cast<int32>(EScreenBlend::Count); ++Blend)
		{
			FScreenLayer Layer = Drawn(EScreenGenerator::Plasma);
			Layer.Blend = static_cast<EScreenBlend>(Blend);
			TestMasks(FString::Printf(TEXT("Blend %d"), Blend), Drawn(EScreenGenerator::Gradient), Layer);
		}
	});

	It(TEXT("cuts a layer after every effect of its own, which leave the mask where it is"), [this]() {
		for (int32 Kind = 0; Kind < static_cast<int32>(EScreenEffect::Count); ++Kind)
		{
			FScreenLayer Layer = With(Drawn(EScreenGenerator::Plasma), FScreenEffectKind::Of(static_cast<EScreenEffect>(Kind)).Plain);
			// A strobe is dark at one moment.
			Layer.Blend = EScreenBlend::Normal;
			Layer.Place = {.Position = FVector2D(0.7, 0.3), .Rotation = 30.0};
			TestMasks(FString::Printf(TEXT("Effect %d"), Kind), Drawn(EScreenGenerator::Gradient), Layer);
		}
	});

	It(TEXT("cuts a posterised layer after its steps, whose edges a mask's edge leaves where they are"), [this]() {
		constexpr int32 Count = 8;
		FScreenLayer White = LayerOf(WholeFace);
		White.Blend = EScreenBlend::Normal;
		// Turned, so its edges cut texels.
		FScreenLayer Turned = LayerOf(Mark);
		Turned.Place.Rotation = 20.0;
		const TArray<FLinearColor> Cover = PictureOf({Masked(White, Turned)});
		const FScreenLayer Beneath = Drawn(EScreenGenerator::Plasma);
		const TArray<FLinearColor> Below = PictureOf({Beneath});
		const FScreenLayer Paint = LayerOf(TEXT("<linearGradient id=\"g\" x2=\"1\" y2=\".4\"><stop/><stop offset=\"1\" stop-color=\"#fff\"/></linearGradient><rect fill=\"url(#g)\" x=\"-8\" y=\"-8\" width=\"80\" height=\"80\"/>"));
		FScreenLayer Ramp = ScreenDefaults::LayerOf(EScreenGenerator::Gradient);
		Ramp.Palette = {FLinearColor::Black, FLinearColor::White};
		Ramp.Place.Rotation = 25.0;

		for (FScreenLayer Layer : {Paint, Ramp})
		{
			const FString What = Layer.Drawing ? TEXT("A drawing") : TEXT("A generator");
			Layer.Blend = EScreenBlend::Normal;
			Layer.Effects = {{.Kind = EScreenEffect::Posterise, .Wet = 1.0, .Count = Count}};
			const TArray<FLinearColor> Whole = PictureOf({Beneath, Layer});
			const TArray<FLinearColor> Picture = PictureOf({Beneath, Masked(Layer, Turned)});
			TArray<FLinearColor> Expected;
			int32 OnBothEdges = 0;

			for (int32 Texel = 0; Texel < Picture.Num(); ++Texel)
			{
				const float Shown = Cover[Texel].G;
				const float Steps = Count * Whole[Texel].G;
				Expected.Add(Whole[Texel] * Shown + Below[Texel] * (1.0f - Shown));
				OnBothEdges += Shown > 0.05f && Shown < 0.95f && !FMath::IsNearlyEqual(Steps, FMath::RoundToFloat(Steps), 0.05f) ? 1 : 0;
			}

			TestTrue(What + TEXT(" has an edge of a step on an edge of the mask"), OnBothEdges > 0);
			TestEqual(What + TEXT(": texels that are not the steps' where the mask shows them, and what lies beneath for the rest"), DifferingIn(Picture, Expected, &IsAny, 1e-4f), 0);
		}
	});

	It(TEXT("masks by how much the drawing covers, whatever its colours"), [this]() {
		const FScreenLayer Layer = Drawn(EScreenGenerator::Plasma);
		const TArray<FLinearColor> Black = PictureOf({Masked(Layer, LayerOf(FString::Printf(TEXT("<g fill=\"#000\">%s</g>"), LeftHalf)))});
		const TArray<FLinearColor> White = PictureOf({Masked(Layer, LayerOf(FString::Printf(TEXT("<g fill=\"#fff\">%s</g>"), LeftHalf)))});
		const TArray<FLinearColor> Faint = PictureOf({Masked(Layer, LayerOf(FString::Printf(TEXT("<g fill-opacity=\".25\">%s</g>"), LeftHalf)))});
		const TArray<FLinearColor> Whole = PictureOf({Layer});

		TestEqual(TEXT("Texels that a white logo masks otherwise than a black one"), DifferingIn(Black, White, &IsAny), 0);
		TestEqual(TEXT("Red where the drawing covers a quarter"), Faint[5].R, 0.25f * Whole[5].R, 1e-4f);
	});

	It(TEXT("shows the layer where the drawing is not once it is inverted, and by its level in between"), [this]() {
		const FScreenLayer Beneath = Drawn(EScreenGenerator::Gradient);
		FScreenLayer Layer = Masked(Drawn(EScreenGenerator::Plasma), LayerOf(LeftHalf));
		const TArray<FLinearColor> Below = PictureOf({Beneath});
		const TArray<FLinearColor> Whole = PictureOf({Beneath, Drawn(EScreenGenerator::Plasma)});
		Layer.bIsMaskInverted = true;
		const TArray<FLinearColor> Inverted = PictureOf({Beneath, Layer});
		TestEqual(TEXT("Inverted, texels that are not as beneath where the drawing is"), DifferingIn(Inverted, Below, &IsLeft, 1e-5f), 0);
		TestEqual(TEXT("And not as the layer's where it is not"), DifferingIn(Inverted, Whole, &IsRight, 1e-5f), 0);

		Layer.Mask[0].Level = 0.25;
		const TArray<FLinearColor> Faint = PictureOf({Beneath, Layer});
		TestEqual(TEXT("At a quarter the rest shows where the mask hides"), Faint[5].R, 0.75f * Whole[5].R + 0.25f * Below[5].R, 1e-4f);
		TestEqual(TEXT("And all of it where it does not"), DifferingIn(Faint, Whole, &IsRight, 1e-5f), 0);

		Layer.Mask[0].Level = 0.0;
		TestEqual(TEXT("At none, texels that are not the unmasked layer's to the bit"), DifferingIn(PictureOf({Beneath, Layer}), Whole, &IsAny), 0);
	});

	It(TEXT("cuts with an edge as sharp as a drawing's own, at every size"), [this]() {
		FScreenLayer White = LayerOf(WholeFace);
		White.Blend = EScreenBlend::Normal;

		for (const double Scale : {0.3, 1.0, 4.0})
		{
			FScreenLayer Drawing = LayerOf(Mark);
			Drawing.Place = {.Scale = Scale, .Rotation = 20.0};
			TestEqual(FString::Printf(TEXT("Texels that differ at %g"), Scale), DifferingIn(PictureOf({Masked(White, Drawing)}), PictureOf({Drawing}), &IsAny, 1e-4f), 0);
		}
	});

	It(TEXT("is moved by every way to draw it on and every effect as a drawing's layer is"), [this]() {
		const FScreenLayer White = LayerOf(WholeFace);
		const FScreenLayer Lines = LayerOf(TEXT("<g fill=\"none\" stroke=\"#fff\" stroke-width=\"6\"><path d=\"M4 10H60\"/><path d=\"M4 40H60\"/></g>"));
		const TArray<FLinearColor> Still = PictureOf({Lines});
		// A pulse is gone soon after it starts, which with this phase is just before the beat the pictures are of.
		constexpr double PulsePhase = 110.0;
		TArray<TPair<FString, FScreenLayer>> Moved;
		FScreenLayer Traced = Lines;
		Traced.DrawingLook.Trace = 0.3;
		Moved.Emplace(TEXT("Trace"), Traced);
		Moved.Emplace(TEXT("Echo"), With(Traced, FScreenEffectKind::Of(EScreenEffect::Echo).Plain));
		Moved.Emplace_GetRef(TEXT("Reveal"), Lines).Value.DrawingLook.Reveal = 0.4;
		FScreenDrawingLook& InTurn = Moved.Emplace_GetRef(TEXT("Draw in turn"), Lines).Value.DrawingLook;
		InTurn.Draw = 0.6;
		InTurn.DrawOrder = EScreenDrawOrder::InTurn;
		Moved.Emplace(TEXT("Pixelate"), With(Lines, FScreenEffectKind::Of(EScreenEffect::Pixelate).Plain));
		Moved.Emplace(TEXT("Twirl"), With(Lines, FScreenEffectKind::Of(EScreenEffect::Twirl).Plain));
		Moved.Emplace(TEXT("Warp"), With(Lines, FScreenEffectKind::Of(EScreenEffect::Warp).Plain));
		Moved.Emplace(TEXT("ZoomPulse"), With(Lines, FScreenEffectKind::Of(EScreenEffect::ZoomPulse).Plain, PulsePhase));

		for (const TPair<FString, FScreenLayer>& Each : Moved)
		{
			const TArray<FLinearColor> Drawing = PictureOf({Each.Value});
			TestTrue(Each.Key + TEXT(" changes the drawing"), DifferingIn(Drawing, Still, &IsAny, 0.05f) > Texels / 2);
			TestEqual(Each.Key + TEXT(": texels that the mask has otherwise"), DifferingIn(PictureOf({Masked(White, Each.Value)}), Drawing, &IsAny, 1e-4f), 0);
		}
	});

	It(TEXT("is thrown whole by a glitch, which parts no colours"), [this]() {
		const FScreenLayer White = LayerOf(WholeFace);
		FScreenEffect Glitch = FScreenEffectKind::Of(EScreenEffect::Glitch).Plain;
		Glitch.Amount = 1.0;
		// Where a drawing's colours are at one place, green takes what red was given, whose slices beside it are thrown
		// red's way. A split too small to see has each colour asked by itself.
		FScreenEffect Split = FScreenEffectKind::Of(EScreenEffect::Split).Plain;
		Split.Size = 1e-4;
		int32 Thrown = 0;

		for (Glitch.Seed = 0; Glitch.Seed < 8; ++Glitch.Seed)
		{
			const TArray<FLinearColor> Picture = PictureOf({Masked(White, With(LayerOf(Mark), Glitch))});
			FScreenLayer Parted = With(LayerOf(Mark), Glitch);
			Parted.Effects.Add(Split);
			const TArray<FLinearColor> Drawing = PictureOf({Parted});
			Thrown += DifferingIn(Picture, PictureOf({LayerOf(Mark)}), &IsAny, 0.5f);

			for (int32 Texel = 0; Texel < Picture.Num(); ++Texel)
			{
				// Green is the colour a glitch throws by the slice's own way.
				if (Picture[Texel].R != Picture[Texel].B || !FMath::IsNearlyEqual(Picture[Texel].G, Drawing[Texel].G, 1e-4f))
				{
					AddError(FString::Printf(TEXT("Texel %d with seed %d is %s, and the drawing's %s"), Texel, Glitch.Seed, *Picture[Texel].ToString(), *Drawing[Texel].ToString()));

					return;
				}
			}
		}

		TestTrue(FString::Printf(TEXT("%d texels thrown"), Thrown), Thrown > Texels);
	});

	It(TEXT("cuts one layer of a stack, and none over it"), [this]() {
		const FScreenLayer Beneath = Drawn(EScreenGenerator::Gradient);
		FScreenLayer Over = Drawn(EScreenGenerator::Aurora);
		Over.Blend = EScreenBlend::Screen;
		const TArray<FLinearColor> Picture = PictureOf({Beneath, Masked(Drawn(EScreenGenerator::Plasma), LayerOf(LeftHalf)), Over});

		TestEqual(TEXT("Texels without the masked layer that are not as without it"), DifferingIn(Picture, PictureOf({Beneath, Over}), &IsRight, 1e-5f), 0);
		TestEqual(TEXT("And with it not as with it whole"), DifferingIn(Picture, PictureOf({Beneath, Drawn(EScreenGenerator::Plasma), Over}), &IsLeft, 1e-5f), 0);
	});
}

#endif
