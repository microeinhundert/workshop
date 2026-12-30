#include "Screens/ScreenMoment.h"

#include "Screens/ScreenDrawingMoment.h"

namespace Perihelion::ScreenMoment
{
	using namespace ScreenText;

	namespace
	{
		/**
		 * A generator's number in the shaders.
		 */
		int NumberOf(const EScreenGenerator Value)
		{
			switch (Value)
			{
				case EScreenGenerator::Lines:
					return StageGeneratorLines;
				case EScreenGenerator::Chevrons:
					return StageGeneratorChevrons;
				case EScreenGenerator::Rings:
					return StageGeneratorRings;
				case EScreenGenerator::Frames:
					return StageGeneratorFrames;
				case EScreenGenerator::Polygon:
					return StageGeneratorPolygon;
				case EScreenGenerator::Wires:
					return StageGeneratorWires;
				case EScreenGenerator::Gradient:
					return StageGeneratorGradient;
				case EScreenGenerator::Plasma:
					return StageGeneratorPlasma;
				case EScreenGenerator::Aurora:
					return StageGeneratorAurora;
				case EScreenGenerator::Sweep:
					return StageGeneratorSweep;
				case EScreenGenerator::Smoke:
					return StageGeneratorSmoke;
				case EScreenGenerator::Liquid:
					return StageGeneratorLiquid;
				case EScreenGenerator::Filaments:
					return StageGeneratorFilaments;
				case EScreenGenerator::Corona:
					return StageGeneratorCorona;
				case EScreenGenerator::Cells:
					return StageGeneratorCells;
				case EScreenGenerator::Starfield:
					return StageGeneratorStarfield;
				case EScreenGenerator::Embers:
					return StageGeneratorEmbers;
				case EScreenGenerator::Rain:
					return StageGeneratorRain;
				case EScreenGenerator::Burst:
					return StageGeneratorBurst;
				case EScreenGenerator::Tunnel:
					return StageGeneratorTunnel;
				case EScreenGenerator::FloorGrid:
					return StageGeneratorFloorGrid;
				case EScreenGenerator::Corridor:
					return StageGeneratorCorridor;
				case EScreenGenerator::Columns:
					return StageGeneratorColumns;
				case EScreenGenerator::Patchwork:
					return StageGeneratorPatchwork;
				case EScreenGenerator::Stripes:
					return StageGeneratorStripes;
				case EScreenGenerator::Truchet:
					return StageGeneratorTruchet;
				case EScreenGenerator::Dots:
					return StageGeneratorDots;
				case EScreenGenerator::Vortex:
					return StageGeneratorVortex;
				case EScreenGenerator::Scanner:
					return StageGeneratorScanner;
				case EScreenGenerator::Barcode:
					return StageGeneratorBarcode;
				case EScreenGenerator::Static:
					return StageGeneratorStatic;
				case EScreenGenerator::Flash:
					return StageGeneratorFlash;
				case EScreenGenerator::PanelChase:
					return StageGeneratorPanelChase;
				case EScreenGenerator::Blinders:
					return StageGeneratorBlinders;
				case EScreenGenerator::Waveform:
					return StageGeneratorWaveform;
				case EScreenGenerator::Beams:
					return StageGeneratorBeams;
				case EScreenGenerator::Horizon:
					return StageGeneratorHorizon;
				case EScreenGenerator::Drawing:
					return StageGeneratorDrawing;
				case EScreenGenerator::Star:
					return StageGeneratorStar;
				case EScreenGenerator::Halo:
					return StageGeneratorHalo;
				case EScreenGenerator::Body:
					return StageGeneratorBody;
				case EScreenGenerator::Front:
					return StageGeneratorFront;
				case EScreenGenerator::Dust:
					return StageGeneratorDust;
				case EScreenGenerator::Skin:
					return StageGeneratorSkin;
				case EScreenGenerator::Edge:
					return StageGeneratorEdge;
				case EScreenGenerator::Blade:
					return StageGeneratorBlade;
				case EScreenGenerator::Sun:
					return StageGeneratorSun;
				case EScreenGenerator::Threads:
					return StageGeneratorThreads;
				case EScreenGenerator::Blaze:
					return StageGeneratorBlaze;
				case EScreenGenerator::Blast:
					return StageGeneratorBlast;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * A blend's number in the shaders.
		 */
		int NumberOf(const EScreenBlend Value)
		{
			switch (Value)
			{
				case EScreenBlend::Add:
					return StageBlendAdd;
				case EScreenBlend::Normal:
					return StageBlendNormal;
				case EScreenBlend::Max:
					return StageBlendMax;
				case EScreenBlend::Subtract:
					return StageBlendSubtract;
				case EScreenBlend::Multiply:
					return StageBlendMultiply;
				case EScreenBlend::Screen:
					return StageBlendScreen;
				case EScreenBlend::Mask:
					return StageBlendMask;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * An effect's number in the shaders.
		 */
		int NumberOf(const EScreenEffect Value)
		{
			switch (Value)
			{
				case EScreenEffect::Pixelate:
					return StageEffectPixelate;
				case EScreenEffect::Twirl:
					return StageEffectTwirl;
				case EScreenEffect::Warp:
					return StageEffectWarp;
				case EScreenEffect::Glitch:
					return StageEffectGlitch;
				case EScreenEffect::ZoomPulse:
					return StageEffectZoomPulse;
				case EScreenEffect::HueShift:
					return StageEffectHueShift;
				case EScreenEffect::Threshold:
					return StageEffectThreshold;
				case EScreenEffect::Posterise:
					return StageEffectPosterise;
				case EScreenEffect::Invert:
					return StageEffectInvert;
				case EScreenEffect::Strobe:
					return StageEffectStrobe;
				case EScreenEffect::Echo:
					return StageEffectEcho;
				case EScreenEffect::Split:
					return StageEffectSplit;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * A direction's number in the shaders.
		 */
		int NumberOf(const EScreenDirection Value)
		{
			switch (Value)
			{
				case EScreenDirection::Forward:
					return StageRunsForward;
				case EScreenDirection::Backward:
					return StageRunsBackward;
				case EScreenDirection::Alternate:
					return StageRunsAlternate;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * A curve's number in the shaders.
		 */
		int NumberOf(const EScreenCurve Value)
		{
			switch (Value)
			{
				case EScreenCurve::Linear:
					return StageCurveLinear;
				case EScreenCurve::Sine:
					return StageCurveSine;
				case EScreenCurve::Snap:
					return StageCurveSnap;
				case EScreenCurve::Swing:
					return StageCurveSwing;
			}

			checkNoEntry();

			return 0;
		}

		/**
		 * How far a cycle of so many beats has run at a beat, and how many went before: counted in doubles, so a show
		 * that has run for hours moves as smoothly as one that has just begun.
		 */
		struct FRun
		{
			/**
			 * A cycle that starts a share of itself early.
			 */
			FRun(const double Beat, const double Beats, const double Ahead)
			{
				const double Run = (Beats > 0.0 ? Beat / Beats : 0.0) + Ahead;
				const double Whole = FMath::FloorToDouble(Run);
				Cycle = static_cast<float>(FMath::Min(Run - Whole, 0.999999));
				Turn = static_cast<int32>(Whole);
			}

			/**
			 * How far it has run, 0 to 1.
			 */
			float Cycle = 0.0f;

			/**
			 * How many whole cycles went before.
			 */
			int32 Turn = 0;
		};

		/**
		 * An effect's strength as the shaders take it, which count an angle in radians and a hue in turns.
		 */
		double StrengthOf(const FScreenEffect& Effect)
		{
			switch (Effect.Kind)
			{
				case EScreenEffect::Twirl:
					return FMath::DegreesToRadians(Effect.Amount);
				case EScreenEffect::HueShift:
					return Effect.Amount / 360.0;
				case EScreenEffect::Pixelate:
				case EScreenEffect::Warp:
				case EScreenEffect::Glitch:
				case EScreenEffect::ZoomPulse:
				case EScreenEffect::Threshold:
				case EScreenEffect::Posterise:
				case EScreenEffect::Invert:
				case EScreenEffect::Strobe:
				case EScreenEffect::Echo:
				case EScreenEffect::Split:
					return Effect.Amount;
			}

			checkNoEntry();

			return 0.0;
		}

		/**
		 * An effect at a beat.
		 */
		FStageEffect EffectAt(const FScreenEffect& Effect, const double Beat)
		{
			const FRun Run(Beat, Effect.Beats, Effect.Phase / 360.0);
			const double Angle = FMath::DegreesToRadians(Effect.Angle);

			return {.Kind = NumberOf(Effect.Kind),
				.Seed = Effect.Seed,
				.Wet = static_cast<float>(Effect.Wet),
				.Amount = static_cast<float>(StrengthOf(Effect)),
				.Size = static_cast<float>(Effect.Size),
				.Cycle = Run.Cycle,
				.Turn = Run.Turn,
				.Count = Effect.Count,
				.Direction = float2(FMath::Cos(Angle), FMath::Sin(Angle))};
		}
	}

	FScreenLayerDrawing LayerAt(const FScreenLayer& Layer, const double Beat)
	{
		check(Layer.Palette.Num() >= 1 && Layer.Palette.Num() <= StagePaletteStops && Layer.Effects.Num() <= StageLayerEffects);
		const FRun Run(Beat, Layer.Beats, Layer.Phase / 360.0);
		FScreenLayerDrawing Drawn{};
		Drawn.Layer = {.Cycle = Run.Cycle,
			.Turn = Run.Turn,
			.Count = Layer.Count,
			.Detail = Layer.Detail,
			.Seed = Layer.Seed,
			.Density = static_cast<float>(Layer.Density),
			.Width = static_cast<float>(Layer.Width),
			.Softness = static_cast<float>(Layer.Softness),
			.Glow = static_cast<float>(Layer.Glow),
			.Distortion = static_cast<float>(Layer.Distortion),
			.First = static_cast<float>(Layer.First),
			.Second = static_cast<float>(Layer.Second)};
		Drawn.Generator = NumberOf(Layer.Generator);
		Drawn.Blend = NumberOf(Layer.Blend);
		Drawn.Direction = NumberOf(Layer.Direction);
		Drawn.Curve = NumberOf(Layer.Curve);
		Drawn.Level = static_cast<float>(Layer.Level);
		Drawn.Contrast = static_cast<float>(Layer.Contrast);
		Drawn.PaletteShift = static_cast<float>(Layer.PaletteShift);
		Drawn.StopCount = Layer.Palette.Num();
		Drawn.Position = float2(Layer.Position.X, Layer.Position.Y);
		Drawn.Size = float2(Layer.Scale * Layer.Stretch, Layer.Scale);
		Drawn.Rotation = static_cast<float>(FMath::DegreesToRadians(Layer.Rotation));
		Drawn.Segments = Layer.Segments;
		Drawn.IsMirroredAcross = Layer.bIsMirroredAcross ? 1 : 0;
		Drawn.IsMirroredUp = Layer.bIsMirroredUp ? 1 : 0;
		Drawn.RepeatAcross = Layer.RepeatAcross;
		Drawn.RepeatUp = Layer.RepeatUp;

		for (int32 Effect = 0; Effect < Layer.Effects.Num(); ++Effect)
		{
			Drawn.Effects[Effect] = EffectAt(Layer.Effects[Effect], Beat);
		}

		for (int32 Stop = 0; Stop < Layer.Palette.Num(); ++Stop)
		{
			const FLinearColor& Color = Layer.Palette[Stop];
			Drawn.Stops[Stop] = {.x = Color.R, .y = Color.G, .z = Color.B};
		}

		if (Layer.Generator == EScreenGenerator::Drawing)
		{
			ScreenDrawingMoment::Take(Drawn, Layer);
		}

		for (const FScreenLayer& Mask : Layer.Mask)
		{
			if (Mask.Level > 0.0)
			{
				Drawn.Mask.Add_GetRef(LayerAt(Mask, Beat)).Looks[0].IsInverted = Layer.bIsMaskInverted ? 1 : 0;
			}
		}

		return Drawn;
	}
}
