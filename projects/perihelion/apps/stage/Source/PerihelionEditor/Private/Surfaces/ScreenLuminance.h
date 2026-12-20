#pragma once

#include "CoreMinimal.h"

/**
 * The luminance of the stage's light sources at full output, in nits (candela per square metre), the unit the engine's emission is in: each is a real product class's, read from its data sheet
 * or derived from its flux and its emitting area where the sheet gives none. The camera's exposure is the lighting's to set for these numbers; an arena show's camera sits near EV100 5, where 38
 * nits reaches the tone curve's white.
 */
namespace Perihelion::ScreenLuminance
{
	/**
	 * The LED wall, its wings, the rail and the booth's screen at full white with the master at 1: a touring 2.8 mm black-face panel (the class of ROE Visual's Black Pearl BP2V2: 2.84 mm pitch,
	 * 500 mm panels, 1,500 nits calibrated). Indoors the desk runs it at `ShowParameters::WallLevelIndoors` of this.
	 */
	inline constexpr float LedWall = 1500.0f;

	/**
	 * The ribbons on the battens at full white: an open-frame LED mesh for flown ribbons (the class of ROE Visual's Vanish V8T and Absen's Polaris: 8 mm pitch, 5,000 nits for daylight), which the
	 * show runs at its own level.
	 */
	inline constexpr float Ribbon = 5000.0f;

	/**
	 * The edge lights and the strips at full white: RGB pixel tape in a silicone diffuser (the class of neon-flex pixel tubes, 60 pixels a metre, about 600 lumens a metre through a 16 mm face):
	 * 600 / (π × 0.016) ≈ 12,000 nits on the face, a third of it through the opal silicone.
	 */
	inline constexpr float EdgeLight = 4000.0f;

	/** The strips: the same pixel tape as the edge lights. */
	inline constexpr float Strip = EdgeLight;

	/**
	 * The spine's lensed pixels at full white, seen off their beam: a lensed RGBW pixel batten (the class of GLP's impression X4 Bar) whose lens shines about 10^6 nits inside its beam and a few
	 * percent of that from the side, where the hall sees it.
	 */
	inline constexpr float SpineLed = 20000.0f;

	/** The canopy's dots over the hall at full white: diffused 1 W pixel dots (about 40 lumens through a 30 mm dome): 40 / (π × 7.1e-4 m²) ≈ 18,000 nits. */
	inline constexpr float Canopy = 18000.0f;

	/** A backlit control on a console or a player: an RGB-backlit rubber or acrylic key, about 300 nits. */
	inline constexpr float LitControl = 300.0f;

	/** The small screens among the finishes, a player's waveform and the meter bars: a player's IPS display, about 450 nits. */
	inline constexpr float SmallScreen = 450.0f;

	/** The markers tinted with the act's colours: a low LED step light behind an opal lens, about 150 nits. */
	inline constexpr float Marker = 150.0f;

	/** The reflectance of a black-face LED panel when dark: black SMD packages on a black louvred mask, a diffuse albedo of about 0.03. */
	inline constexpr float BlackFaceAlbedo = 0.03f;
}
