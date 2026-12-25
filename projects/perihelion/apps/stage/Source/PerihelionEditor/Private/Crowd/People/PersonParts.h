#pragma once

#include "CoreMinimal.h"

#include "Crowd/People/PersonPart.h"

namespace Perihelion
{
	class FPersonMeasures;
}

/**
 * Builds a person's parts, a file for each kind of thing a person is made of. The measures a part was built from have
 * to outlive it, since its marks and weights ask them.
 */
namespace Perihelion::PersonParts
{
	/**
	 * The skin that shows: the head finely, each hand finely, the rest of the body more coarsely (`SkinParts.cpp`).
	 */
	void Skin(FPersonParts& Parts, const FPersonMeasures& Person);

	/**
	 * The eyeballs with their corneas, laid out so the pupil is at 0 and the texture runs in centimetres.
	 */
	void Eyes(FPersonParts& Parts, const FPersonMeasures& Person);

	/**
	 * The hair on the head, the brows, the lashes and a beard (`HairParts.cpp`).
	 */
	void Hair(FPersonParts& Parts, const FPersonMeasures& Person);

	/**
	 * What sits on the head (`HeadwearParts.cpp`).
	 */
	void Headwear(FPersonParts& Parts, const FPersonMeasures& Person);

	/**
	 * Glasses: a frame round each eye, the bridge, the arms to the ears, and the lenses.
	 */
	void Glasses(FPersonParts& Parts, const FPersonMeasures& Person);

	/**
	 * The clothes: the top draped over the body, trousers or shorts, shoes, and a hood where there is one
	 * (`ClothesParts.cpp`).
	 */
	void Clothes(FPersonParts& Parts, const FPersonMeasures& Person);
}
