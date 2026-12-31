#include "Stage/ScreenDefaults.h"

namespace Perihelion::ScreenDefaults
{
	namespace
	{
		/**
		 * The generators' layers, in the order of `EScreenGenerator`.
		 * What an entry does not name is `FScreenLayer`'s own default.
		 */
		const FScreenLayer Layers[] = {
			{.Generator = EScreenGenerator::Lines, .Cycle = {.Beats = 4.0}, .Count = 8, .Density = 1.0, .Width = 0.1, .Softness = 0.4, .Glow = 0.6, .First = 1.0, .Second = 0.5},
			{.Generator = EScreenGenerator::Chevrons, .Cycle = {.Beats = 2.0}, .Count = 3, .Density = 1.0, .Width = 0.8, .Softness = 0.3, .Glow = 0.5, .First = 0.4},
			{.Generator = EScreenGenerator::Rings, .Cycle = {.Beats = 4.0}, .Count = 4, .Detail = 2, .Width = 0.1, .Softness = 0.4, .Glow = 0.6, .Distortion = 0.1, .First = 0.4},
			{.Generator = EScreenGenerator::Frames, .Cycle = {.Beats = 4.0}, .Count = 4, .Density = 1.0, .Width = 0.1, .Softness = 0.3, .Glow = 0.6, .First = 0.3, .Second = 0.0},
			{.Generator = EScreenGenerator::Polygon, .Cycle = {.Beats = 4.0}, .Count = 2, .Width = 0.3, .Softness = 0.3, .Glow = 0.7, .First = 0.2, .Second = 0.0},
			{.Generator = EScreenGenerator::Wires, .Cycle = {.Beats = 4.0}, .Count = 10, .Density = 0.4, .Width = 0.1, .Softness = 0.3, .Glow = 0.5, .First = 0.4},
			{.Generator = EScreenGenerator::Gradient, .Cycle = {.Beats = 16.0}, .Softness = 0.6, .First = 0.0, .Second = 0.6},
			{.Generator = EScreenGenerator::Plasma, .Cycle = {.Beats = 16.0}, .Count = 3, .Detail = 3, .Width = 0.6, .Softness = 0.2},
			{.Generator = EScreenGenerator::Aurora, .Cycle = {.Beats = 32.0}, .Count = 24, .Density = 0.6, .Distortion = 0.5, .First = 0.5},
			{.Generator = EScreenGenerator::Sweep, .Cycle = {.Beats = 4.0}, .Count = 12, .Width = 0.3, .Distortion = 0.5, .First = 0.5},
			{.Generator = EScreenGenerator::Smoke, .Cycle = {.Beats = 32.0}, .Detail = 4, .Density = 0.85, .Softness = 0.6, .Distortion = 0.6, .First = 0.3},
			{.Generator = EScreenGenerator::Liquid, .Cycle = {.Beats = 32.0}, .Count = 6, .Detail = 3, .Width = 0.5, .Distortion = 1.0, .First = 0.3},
			{.Generator = EScreenGenerator::Filaments, .Cycle = {.Beats = 16.0}, .Detail = 4, .Density = 0.5, .Width = 0.15, .Glow = 0.5, .Distortion = 0.6},
			{.Generator = EScreenGenerator::Corona, .Cycle = {.Beats = 16.0}, .Detail = 4, .Width = 0.3, .Glow = 0.5, .Distortion = 0.5, .First = 0.4},
			{.Generator = EScreenGenerator::Cells, .Cycle = {.Beats = 8.0}, .Count = 6, .Density = 0.5, .Width = 0.15, .Distortion = 0.3, .First = 0.3},
			{.Generator = EScreenGenerator::Starfield, .Cycle = {.Beats = 8.0}, .Count = 32, .First = 0.4},
			{.Generator = EScreenGenerator::Embers, .Cycle = {.Beats = 16.0}, .Count = 16, .Distortion = 0.5, .First = 0.7},
			{.Generator = EScreenGenerator::Rain, .Cycle = {.Beats = 4.0}, .Count = 40, .First = 0.5},
			{.Generator = EScreenGenerator::Burst, .Cycle = {.Beats = 4.0}, .Count = 32, .First = 0.5},
			{.Generator = EScreenGenerator::Tunnel, .Cycle = {.Beats = 4.0}, .Count = 8, .Distortion = 0.3, .First = 0.0},
			{.Generator = EScreenGenerator::FloorGrid, .Cycle = {.Beats = 4.0}, .Count = 12, .First = 0.4, .Second = 0.4},
			{.Generator = EScreenGenerator::Corridor, .Cycle = {.Beats = 8.0}, .Count = 4, .Density = 0.7, .Width = 1.0, .First = 0.0},
			{.Generator = EScreenGenerator::Columns, .Cycle = {.Beats = 1.0}, .Count = 24, .Width = 0.7, .First = 1.0, .Second = 0.15},
			{.Generator = EScreenGenerator::Patchwork, .Cycle = {.Beats = 2.0}, .Count = 12, .Density = 0.4, .Width = 0.9, .First = 0.7},
			{.Generator = EScreenGenerator::Stripes, .Cycle = {.Beats = 4.0}, .Count = 40, .Density = 0.5, .Width = 0.6, .Softness = 0.3, .Glow = 0.3, .Distortion = 0.15},
			{.Generator = EScreenGenerator::Truchet, .Cycle = {.Beats = 8.0}, .Count = 12, .Density = 0.6, .Width = 0.2, .Glow = 0.5},
			{.Generator = EScreenGenerator::Dots, .Cycle = {.Beats = 4.0}, .Count = 16, .Density = 1.0, .Width = 0.6, .First = 0.6},
			{.Generator = EScreenGenerator::Vortex, .Cycle = {.Beats = 16.0}, .Count = 5, .Distortion = 0.4, .First = 0.5},
			{.Generator = EScreenGenerator::Scanner, .Cycle = {.Beats = 4.0}, .Count = 12, .Width = 0.15, .First = 0.5, .Second = 0.0},
			{.Generator = EScreenGenerator::Barcode, .Cycle = {.Beats = 4.0}, .Count = 32, .First = 0.4},
			{.Generator = EScreenGenerator::Static, .Cycle = {.Beats = 4.0}, .Density = 0.2, .First = 0.4},
			{.Generator = EScreenGenerator::Flash, .Cycle = {.Beats = 4.0}, .Width = 0.8, .First = 0.0, .Second = 0.4},
			{.Generator = EScreenGenerator::PanelChase, .Cycle = {.Beats = 8.0}, .Width = 0.4, .First = 0.0, .Second = 0.3},
			{.Generator = EScreenGenerator::Blinders, .Cycle = {.Beats = 4.0}, .Count = 8, .Density = 1.0, .Width = 0.7, .First = 0.4},
			{.Generator = EScreenGenerator::Waveform, .Cycle = {.Beats = 4.0}, .Count = 3, .Width = 0.5, .Softness = 0.4, .Glow = 0.5, .First = 0.7, .Second = 0.3},
			{.Generator = EScreenGenerator::Beams, .Cycle = {.Beats = 8.0}, .Count = 12, .Width = 0.2, .First = 0.6},
			{.Generator = EScreenGenerator::Horizon, .Cycle = {.Beats = 16.0}, .Detail = 4, .Distortion = 0.5, .First = 0.5},
			{.Generator = EScreenGenerator::Drawing, .Cycle = {.Beats = 4.0}, .Softness = 0.0, .Glow = 0.0},
		};

		static_assert(UE_ARRAY_COUNT(Layers) == static_cast<int32>(EScreenGenerator::Drawing) + 1, "Every generator has its defaults.");

		/**
		 * The effects, in the order of `EScreenEffect`. What an entry does not name its kind does not read.
		 */
		const FScreenEffect Effects[] = {
			{.Kind = EScreenEffect::Pixelate, .Size = 0.1},
			{.Kind = EScreenEffect::Twirl, .Amount = 90.0, .Size = 2.0},
			{.Kind = EScreenEffect::Warp, .Amount = 0.3, .Size = 0.5, .Beats = 16.0},
			{.Kind = EScreenEffect::Glitch, .Amount = 0.5, .Angle = 0.0, .Size = 0.1, .Beats = 4.0},
			{.Kind = EScreenEffect::ZoomPulse, .Amount = 0.2, .Beats = 1.0},
			{.Kind = EScreenEffect::HueShift, .Amount = 180.0, .Beats = 0.0},
			{.Kind = EScreenEffect::Threshold, .Amount = 0.5, .Size = 0.2},
			{.Kind = EScreenEffect::Posterise, .Count = 4},
			{.Kind = EScreenEffect::Invert},
			{.Kind = EScreenEffect::Strobe, .Amount = 0.25, .Size = 0.2, .Beats = 1.0},
			{.Kind = EScreenEffect::Echo, .Amount = 0.5, .Size = 0.1, .Count = 3},
			{.Kind = EScreenEffect::Split, .Angle = 0.0, .Size = 0.05},
		};

		static_assert(UE_ARRAY_COUNT(Effects) == static_cast<int32>(EScreenEffect::Count), "Every effect has its defaults.");
	}

	const FScreenLayer& LayerOf(const EScreenGenerator Generator)
	{
		return Layers[static_cast<int32>(Generator)];
	}

	const FScreenEffect& EffectOf(const EScreenEffect Kind)
	{
		return Effects[static_cast<int32>(Kind)];
	}
}
