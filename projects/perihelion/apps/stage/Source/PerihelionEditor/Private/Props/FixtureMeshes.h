#pragma once

#include "CoreMinimal.h"

#include "Props/PropsModel.h"

/**
 * The moving head every fixture of the rig is: a base, a yoke that pans on it and a head that tilts in the yoke, each its own mesh, with its clamp and its base pad. Every part is modelled in the
 * fixture's frame (the stage plan's axes, metres) around the fixture's pivot, where the pan axis (+y) meets the tilt axis (+x): the base never turns, the yoke turns about +y by pan, and the
 * head turns about +x by tilt inside the turned yoke. At pan 0 and tilt 0 the lens looks along +z. A hung fixture is the upright one turned 180 degrees about z.
 */
namespace Perihelion::FixtureMeshes
{
	/** How far the base's feet stand below the pivot, metres. */
	inline constexpr double FootDepth = 0.5555;

	/** How long the head is from its fan's hub to its front bezel's bolts, metres. */
	inline constexpr double HeadLength = 0.6;

	/** The head's widest diameter, at its cooling fins, metres. */
	inline constexpr double HeadDiameter = 0.41;

	/** The base: a bevelled housing on rubber skids, with a control panel and vents on its faces, a carry handle at each end and the pan bearing on top. */
	FPropsModel Base();

	/** The yoke: a bridge on the pan bearing and two arms up to the tilt bearings, with their motor covers. */
	FPropsModel Yoke();

	/** The segments around the head's turned barrel. */
	inline constexpr int32 BarrelSegments = 288;

	/** The head: a turned barrel with cooling fins and ribs, a recessed front lens of its own material, a fan grille at the back and the trunnions the yoke holds it by. */
	FPropsModel Head();

	/** The clamp that grips a truss's two bottom chords above a hung fixture, modelled under the upright base as the fixture's 180 degree turn carries it over. */
	FPropsModel Clamp();

	/** The steel pad under a standing fixture, centred on the origin. */
	FPropsModel BasePad();
}
