#pragma once

#include "Screens/ScreenPlace.h"

/**
 * Where the light of the LED faces is taken from, whoever's pictures they show.
 */
namespace Perihelion::ScreenPlaces
{
	/**
	 * Every place, spread over all the faces by their area.
	 */
	TConstArrayView<FScreenPlace> All();
}
