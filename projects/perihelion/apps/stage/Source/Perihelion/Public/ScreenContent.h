#pragma once

#include "CoreMinimal.h"

#include "ScreenDrawingLook.h"

/**
 * What the LED screens show, as the show and the desk hold it: pictures made of layers,
 * each a generator with its parameters, its effects and its colours. Lengths are in picture
 * space, whose origin is the frame's centre and whose unit is half the frame's height.
 */
namespace Perihelion
{
	struct FSvgDrawing;

	/**
	 * The drawings a layer can be, each a function of the place and the beat.
	 */
	enum class EScreenGenerator : uint8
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
		FloorGrid,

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
		PanelChase,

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
		 * An SVG: the last that a programmer may use.
		 */
		Drawing,

		/**
		 * The opening's own, as all below: a burning star that a body may stand before.
		 */
		Star,

		/**
		 * The corona round that body.
		 */
		Halo,

		/**
		 * The body, lit along its limb.
		 */
		Body,

		/**
		 * A burning edge that runs out from the star.
		 */
		Front,

		/**
		 * Motes that drift past.
		 */
		Dust,

		/**
		 * The star's surface close by, veins of fire over ember.
		 */
		Skin,

		/**
		 * The star's limb as a line across the hall, with fire standing on it.
		 */
		Edge,

		/**
		 * One line of light through the middle of each panel.
		 */
		Blade,

		/**
		 * The whole sun in haze, and the Earth before it.
		 */
		Sun,

		/**
		 * A thin ring of fire round a black disc.
		 */
		Threads,

		/**
		 * A blade of light down each panel, and fire that climbs in it.
		 */
		Blaze,

		/**
		 * A shock that runs out from the middle and leaves fire behind it.
		 */
		Blast,
	};

	/**
	 * How a layer's light goes over what lies beneath it.
	 */
	enum class EScreenBlend : uint8
	{
		/**
		 * Added to it.
		 */
		Add,

		/**
		 * In its place.
		 */
		Normal,

		/**
		 * The brighter of the two.
		 */
		Max,

		/**
		 * Taken from it.
		 */
		Subtract,

		/**
		 * As a filter before it.
		 */
		Multiply,

		/**
		 * Added, and held below full.
		 */
		Screen,

		/**
		 * What lies beneath shows where the layer is light.
		 */
		Mask,
	};

	/**
	 * Which way a layer's cycle runs.
	 */
	enum class EScreenDirection : uint8
	{
		/**
		 * From its start to its end.
		 */
		Forward,

		/**
		 * From its end to its start.
		 */
		Backward,

		/**
		 * There in one cycle and back in the next.
		 */
		Alternate,
	};

	/**
	 * How a layer's cycle runs through.
	 */
	enum class EScreenCurve : uint8
	{
		/**
		 * Evenly.
		 */
		Linear,

		/**
		 * Slow at both ends.
		 */
		Sine,

		/**
		 * Fast from its start, settling.
		 */
		Snap,

		/**
		 * Past its end and back.
		 */
		Swing,
	};

	/**
	 * What a use's picture is laid out in.
	 */
	enum class EScreenFrame : uint8
	{
		/**
		 * One picture for all: its frame is the main wall and its
		 * wings, and each panel is a window onto it where it hangs.
		 */
		Canvas,

		/**
		 * A picture for each panel, whose frame is the panel.
		 */
		Panel,
	};

	/**
	 * How a use's picture stands in its frame. The whole picture is the one the main wall and its wings show together.
	 */
	enum class EScreenFit : uint8
	{
		/**
		 * Drawn for the frame's own proportions, so that it fills it, and on past its edges.
		 */
		Fill,

		/**
		 * The whole picture as large as the frame lets it stand, in black.
		 */
		Fit,

		/**
		 * The whole picture stretched to the frame: on the canvas, to all the panels of the use as they hang at rest.
		 */
		Stretch,

		/**
		 * The whole picture as large as the frame lets it stand, over and over beside itself.
		 */
		Repeat,

		/**
		 * The same, every second one mirrored.
		 */
		Mirror,
	};

	/**
	 * How a use's picture comes in over what its panels showed before.
	 */
	enum class EScreenCrossing : uint8
	{
		/**
		 * At once.
		 */
		Cut,

		/**
		 * One fades out as the other fades in.
		 */
		Cross,

		/**
		 * The old one fades to black, and the new one from it.
		 */
		Dip,

		/**
		 * An edge passes from the left.
		 */
		Wipe,

		/**
		 * A circle opens from the centre.
		 */
		Iris,
	};

	/**
	 * What a layer can be put through.
	 */
	enum class EScreenEffect : uint8
	{
		/**
		 * Blocks of one colour, `Size` picture units wide.
		 */
		Pixelate,

		/**
		 * A turn of `Amount` degrees at the centre that dies out `Size` picture units from it.
		 */
		Twirl,

		/**
		 * Noise with forms `Size` picture units wide that moves the place by up to half of `Amount` units either way.
		 */
		Warp,

		/**
		 * Thick slices three times `Size` picture units wide and thin ones half of it, that lie in the direction
		 * `Angle`, degrees, and jump along it by up to `Amount`, with red, green and blue apart where one jumped.
		 */
		Glitch,

		/**
		 * A push forward by a share `Amount` at the start of each cycle.
		 */
		ZoomPulse,

		/**
		 * Every colour turned round the wheel by `Amount` degrees, and once more round over a cycle.
		 */
		HueShift,

		/**
		 * Only what is brighter than `Amount`, eased over `Size`.
		 */
		Threshold,

		/**
		 * Light in `Count` steps.
		 */
		Posterise,

		/**
		 * Dark for light.
		 */
		Invert,

		/**
		 * Light for a share `Amount` of each cycle, dying away over a share `Size`.
		 */
		Strobe,

		/**
		 * `Count` pictures of `Size` cycles apart over one another, each a share `Amount` as bright as the one before.
		 */
		Echo,

		/**
		 * Red, green and blue drawn `Size` picture units apart, in the direction `Angle`, degrees.
		 */
		Split,
	};

	/**
	 * One effect of a layer.
	 */
	struct FScreenEffect
	{
		/**
		 * Which effect.
		 */
		EScreenEffect Kind = EScreenEffect::Pixelate;

		/**
		 * How much of it shows, 0 to 1.
		 */
		double Wet = 1.0;

		/**
		 * How strong it is, as its kind has it.
		 */
		double Amount = 0.5;

		/**
		 * In which direction it works, degrees, for a kind that has one: 0 is across, 90 is up.
		 */
		double Angle = 0.0;

		/**
		 * How large its forms are, as its kind has it.
		 */
		double Size = 0.1;

		/**
		 * How many times or in how many steps, for a kind that counts.
		 */
		int32 Count = 4;

		/**
		 * Which of its variations.
		 */
		int32 Seed = 0;

		/**
		 * How many beats its own cycle takes, 0 for one that stands still.
		 */
		double Beats = 4.0;

		/**
		 * How far ahead it is in its cycle, degrees.
		 */
		double Phase = 0.0;

		/**
		 * Whether two effects are the same, field for field.
		 */
		bool operator==(const FScreenEffect& Other) const = default;
	};

	/**
	 * One layer.
	 */
	struct FScreenLayer
	{
		/**
		 * What a preset's use names it by.
		 */
		FString Name;

		/**
		 * What draws it.
		 */
		EScreenGenerator Generator = EScreenGenerator::Lines;

		/**
		 * Its colours, linear, the deepest first: one to five.
		 */
		TArray<FLinearColor> Palette;

		/**
		 * How far its colours are moved along the palette, 0 to 1 for once round.
		 */
		double PaletteShift = 0.0;

		/**
		 * How many beats one cycle takes, 0 for a picture that stands still.
		 */
		double Beats = 4.0;

		/**
		 * How far ahead it is in its cycle, degrees.
		 */
		double Phase = 0.0;

		/**
		 * Which way the cycle runs.
		 */
		EScreenDirection Direction = EScreenDirection::Forward;

		/**
		 * How it runs through.
		 */
		EScreenCurve Curve = EScreenCurve::Linear;

		/**
		 * How many forms there are, 1 to 64.
		 */
		int32 Count = 8;

		/**
		 * How many octaves of noise, 1 to 5.
		 */
		int32 Detail = 3;

		/**
		 * Which of the drawing's variations.
		 */
		int32 Seed = 0;

		/**
		 * The share of the places that are filled, 0 to 1.
		 */
		double Density = 0.5;

		/**
		 * How thick a form is, as a share of the spacing, 0 to 1.
		 */
		double Width = 0.3;

		/**
		 * How soft its edge is, as a share of its width, 0 to 1.
		 */
		double Softness = 0.1;

		/**
		 * The share of its light that lies in the glow round it, 0 to 1.
		 */
		double Glow = 0.3;

		/**
		 * How far noise bends the place, as a share of the spacing, 0 to 2.
		 */
		double Distortion = 0.0;

		/**
		 * The first parameter of the generator's own, 0 to 1.
		 */
		double First = 0.5;

		/**
		 * The second.
		 */
		double Second = 0.5;

		/**
		 * The power its light is raised to, up to full: above 1 only its brightest stays.
		 */
		double Contrast = 1.0;

		/**
		 * Where its centre lies.
		 */
		FVector2D Position = FVector2D::ZeroVector;

		/**
		 * How large it is, 1 as drawn.
		 */
		double Scale = 1.0;

		/**
		 * How much wider than high it is drawn.
		 */
		double Stretch = 1.0;

		/**
		 * How far it is turned, degrees, counter-clockwise.
		 */
		double Rotation = 0.0;

		/**
		 * Whether its left half mirrors its right.
		 */
		bool bIsMirroredAcross = false;

		/**
		 * Whether its lower half mirrors its upper.
		 */
		bool bIsMirroredUp = false;

		/**
		 * How many times it stands side by side.
		 */
		int32 RepeatAcross = 1;

		/**
		 * How many times it stands one over another.
		 */
		int32 RepeatUp = 1;

		/**
		 * How many segments it is folded into about its centre, 0 for none.
		 */
		int32 Segments = 0;

		/**
		 * Its effects, in the order they work: four at most.
		 */
		TArray<FScreenEffect> Effects;

		/**
		 * The SVG it shows, which only the generator `Drawing` reads and always has.
		 */
		TSharedPtr<const FSvgDrawing> Drawing;

		/**
		 * How it shows that.
		 */
		FScreenDrawingLook DrawingLook;

		/**
		 * Its drawing at each picture before that its `Echo` lays over it, the
		 * latest first. Left empty, an echo repeats only what runs along the lines.
		 */
		TArray<FScreenDrawingMoment> DrawingBefore;

		/**
		 * What masks it, after its effects and with its blend: a layer of
		 * the generator `Drawing` that only its cover is read of, or none.
		 */
		TArray<FScreenLayer> Mask;

		/**
		 * Whether it shows where the mask's drawing is not.
		 */
		bool bIsMaskInverted = false;

		/**
		 * How it goes over what lies beneath.
		 */
		EScreenBlend Blend = EScreenBlend::Add;

		/**
		 * How strongly it shows, 0 to 1; at 0 it costs nothing.
		 */
		double Level = 1.0;

		/**
		 * Whether two layers are the same, field for field.
		 */
		bool operator==(const FScreenLayer& Other) const = default;
	};
}
