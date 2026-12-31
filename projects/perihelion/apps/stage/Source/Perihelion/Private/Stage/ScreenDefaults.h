#pragma once

#include "ScreenContent.h"

/**
 * What a layer of the screens' content is drawn with where a command leaves a parameter out: the one table of each
 * generator's own defaults, which the reference prints too. An effect's stand in its kind's row (`FScreenEffectKind`).
 */
namespace Perihelion::ScreenDefaults
{
	/**
	 * A generator's layer by itself, without a name or a palette, whose default is the show's two colours.
	 */
	const FScreenLayer& LayerOf(EScreenGenerator Generator);
}
