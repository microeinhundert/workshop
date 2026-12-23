#pragma once

#include "CoreMinimal.h"

/**
 * The luminance of the stage's light sources at full output, in nits (candela per square metre), the unit the engine's
 * emission is in: each is a real product class's, read from its data sheet or derived from its flux and its emitting
 * area where the sheet gives none. The camera's exposure is the only scale between these and the image, set once
 * for every View in `ImageExposure` (the runtime's `Private/Image/ImageExposure.h`): a source of 1.2 × 2^EV100 nits
 * sits at the tone curve's white, so this header states no exposure of its own.
 */
namespace Perihelion::ScreenLuminance
{
	/**
	 * The LED wall at full white with the master at 1, every LED wall surface alike: a coarse-pitch creative LED panel
	 * with diodes you can see (the class of outdoor-rated creative and mesh panels at 20 to 30 mm pitch, 4,500 to 6,000
	 * nits), 22 diodes a 0.5 m tile, so each diode's package puts out about 5,000 × (0.5/22 m)² ≈ 2.6 candela at full
	 * white. Indoors the desk runs it at `WallLevelIndoors` (`FScreenState::WallLevel`) of this.
	 */
	inline constexpr float LedWall = 5000.0f;

	/**
	 * The edge lights and the strips at full white: RGB pixel tape in a silicone diffuser (the class of neon-flex pixel
	 * tubes, 60 pixels a metre, about 600 lumens a metre through a 16 mm face): 600 / (π × 0.016) ≈ 12,000 nits on the
	 * face, a third of it through the opal silicone.
	 */
	inline constexpr float EdgeLight = 4000.0f;

	/**
	 * The strips: the same pixel tape as the edge lights.
	 */
	inline constexpr float Strip = EdgeLight;

	/**
	 * The spine's lensed pixels at full white, seen off their beam: a lensed RGBW pixel batten (the class of GLP's
	 * impression X4 Bar) whose lens shines about 10^6 nits inside its beam and a few percent of that from the side,
	 * where the hall sees it.
	 */
	inline constexpr float SpineLed = 20000.0f;

	/**
	 * The canopy's dots over the hall at full white: diffused 1 W pixel dots (about 40 lumens through a 30 mm dome): 40
	 * / (π × 7.1e-4 m²) ≈ 18,000 nits.
	 */
	inline constexpr float Canopy = 18000.0f;

	/**
	 * A backlit control on a console or a player: an RGB-backlit rubber or acrylic key, about 300 nits.
	 */
	inline constexpr float LitControl = 300.0f;

	/**
	 * The small screens among the finishes, a player's waveform and the meter bars: a player's IPS display, about 450
	 * nits.
	 */
	inline constexpr float SmallScreen = 450.0f;

	/**
	 * A screen of the crew's desks in the audience, turned down for a dark hall: half a desktop display's 300 nits or
	 * so. An estimate, since no maker of the desks says how bright theirs are.
	 */
	inline constexpr float DeskScreen = 160.0f;

	/**
	 * The markers tinted with the act's colours: a low LED step light behind an opal lens, about 150 nits.
	 */
	inline constexpr float Marker = 150.0f;

	/**
	 * The strips of light under the nosings of the stands' aisles, turned down as far as a show has them: 2.2 lux on
	 * the step before each, the 0.2 footcandle an aisle may go down to in a performance (IBC 2024, 1008.2.4). The law
	 * the hall is built to asks that steps stay recognisable in the dark and names no level.
	 */
	inline constexpr float StepLight = 215.0f;

	/**
	 * The pane of a shut door, through which the lit corridor behind it shows: grey concrete that returns 22 % of some
	 * 130 lux.
	 */
	inline constexpr float DoorPane = 9.0f;

	/**
	 * A screen of the hall's control room, turned down for a dark room. An estimate, for which no source was read.
	 */
	inline constexpr float ControlRoomScreen = 100.0f;

	/**
	 * The glass of a lamp of the hall while it burns, seen past its reflector's cut-off, where only what the glass
	 * scatters shows. An estimate: along its axis the lamp's lumens make some forty times as much.
	 */
	inline constexpr float LampLens = 4000.0f;

	/**
	 * The white of an exit sign lit from inside, with the mains on. DIN 4844-1 asks for 500 nits at least, and for 200
	 * over the whole sign, which this white and its green give together: figures of licht.de's slides on the standard,
	 * which is not read itself.
	 */
	inline constexpr float ExitSignWhite = 550.0f;

	/**
	 * The green of that sign: the standard has the white 5 to 15 times as bright. Near the dark end of that, since a
	 * brighter green pales on the Views' cameras.
	 */
	inline constexpr float ExitSignGreen = 55.0f;

	/**
	 * The reflectance of a black-face LED panel when dark: black SMD packages on a black louvred mask, a diffuse albedo
	 * of about 0.03.
	 */
	inline constexpr float BlackFaceAlbedo = 0.03f;
}
