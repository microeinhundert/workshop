#pragma once

#include "ScreenContent.h"

/**
 * What a layer of the screens' content is drawn with where a command leaves a parameter out: the one table of each
 * generator's and each effect's own defaults, which the reference prints too.
 */
namespace Perihelion::ScreenDefaults
{
	/**
	 * A generator's layer by itself, without a name or a palette, whose default is the show's two colours.
	 */
	const FScreenLayer& LayerOf(EScreenGenerator Generator);

	/**
	 * An effect by itself.
	 */
	const FScreenEffect& EffectOf(EScreenEffect Kind);
}
