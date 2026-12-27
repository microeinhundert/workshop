#pragma once

#include "CoreMinimal.h"

#include "PerihelionScreenGenerator.generated.h"

/**
 * The drawings a layer of the screens' content can be: `EScreenGenerator`.
 */
UENUM(BlueprintType)
enum class EPerihelionScreenGenerator : uint8
{
	/**
	 * Parallel lines that sweep across or out from the centre.
	 */
	Lines,

	/**
	 * Arrowheads that run across.
	 */
	Chevrons,

	/**
	 * Rings that pulse out from the centre.
	 */
	Rings,

	/**
	 * Nested frames that grow past.
	 */
	Frames,

	/**
	 * One bold outline that breathes and turns.
	 */
	Polygon,

	/**
	 * A grid whose wires light in runs.
	 */
	Wires,

	/**
	 * A slow ramp through the palette.
	 */
	Gradient,

	/**
	 * Overlapping waves, cut to a few bands.
	 */
	Plasma,

	/**
	 * Hanging curtains of light.
	 */
	Aurora,

	/**
	 * One beam with a hot edge and a long tail.
	 */
	Sweep,

	/**
	 * Rolling clouds, lit from one side.
	 */
	Smoke,

	/**
	 * Oily folds.
	 */
	Liquid,

	/**
	 * Bright veins that branch and drift.
	 */
	Filaments,

	/**
	 * A dark disc in a ragged burning rim.
	 */
	Corona,

	/**
	 * Living cells or cracked plates.
	 */
	Cells,

	/**
	 * Stars that fly out of a point.
	 */
	Starfield,

	/**
	 * Glowing motes that rise and waver.
	 */
	Embers,

	/**
	 * Streaks that fall in columns.
	 */
	Rain,

	/**
	 * Points thrown out at the cycle's start.
	 */
	Burst,

	/**
	 * Flight through a tube.
	 */
	Tunnel,

	/**
	 * A lit grid to a horizon.
	 */
	FloorGrid UMETA(DisplayName = "FloorGrid"),

	/**
	 * Side panels that rush past.
	 */
	Corridor,

	/**
	 * Bars of changing height.
	 */
	Columns,

	/**
	 * Blocks dealt new levels each cycle.
	 */
	Patchwork,

	/**
	 * Dense bars over a patchwork, with a sweep.
	 */
	Stripes,

	/**
	 * A maze of arcs that turns tile by tile.
	 */
	Truchet,

	/**
	 * A field of dots whose sizes carry a wave.
	 */
	Dots,

	/**
	 * Spiral arms that wind in.
	 */
	Vortex,

	/**
	 * A thick bar that passes with an afterglow.
	 */
	Scanner,

	/**
	 * Bars of random widths that jump in steps.
	 */
	Barcode,

	/**
	 * Coarse blocks of a broken signal.
	 */
	Static,

	/**
	 * The whole frame lit, dying away.
	 */
	Flash,

	/**
	 * Panels that flash in turn.
	 */
	PanelChase UMETA(DisplayName = "PanelChase"),

	/**
	 * A few large lamps in rows, slow to die.
	 */
	Blinders,

	/**
	 * Bright traces across the frame.
	 */
	Waveform,

	/**
	 * Rays that fan out from a point.
	 */
	Beams,

	/**
	 * One dim band of wisps on black.
	 */
	Horizon,

	/**
	 * An SVG the Director stored: a logo, a wordmark, line art.
	 */
	Drawing,
};
