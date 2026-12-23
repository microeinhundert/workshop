#pragma once

#include "CoreMinimal.h"

#include "Crowd/People/BodyForm.h"
#include "Crowd/People/HairForm.h"

namespace Perihelion
{
	/**
	 * What a person wears on their head.
	 */
	enum class EHeadwear : uint8
	{
		/**
		 * Nothing.
		 */
		None,

		/**
		 * A baseball cap, its peak forward.
		 */
		Cap,

		/**
		 * The cap turned round, its peak over the nape.
		 */
		CapBackwards,

		/**
		 * A knitted beanie.
		 */
		Beanie,

		/**
		 * Closed headphones, as a DJ wears them.
		 */
		Headphones,
	};

	/**
	 * What a person wears above the waist.
	 */
	enum class ETop : uint8
	{
		/**
		 * A T-shirt.
		 */
		Tee,

		/**
		 * A shirt with sleeves to the wrists.
		 */
		LongSleeve,

		/**
		 * A hooded sweatshirt, the hood down.
		 */
		Hoodie,

		/**
		 * A top without sleeves.
		 */
		Tank,
	};

	/**
	 * One person of the cast as they are designed: a body, a face, a cut, clothes. The colours are the crowd's to give
	 * (`CrowdLayout`), so one design stands on the floor as many different people.
	 */
	struct FPersonDesign
	{
		/**
		 * The person's name in the crowd's asset names.
		 */
		const TCHAR* Name = TEXT("");

		/**
		 * How tall people of this build are on average, metres.
		 */
		double TypicalHeight = 1.8;

		/**
		 * The body, with the head's shape.
		 */
		BodyForm::FShape Shape;

		/**
		 * The cut of the hair; a cut without locks leaves the head shorn.
		 */
		HairForm::FCut Hair;

		/**
		 * How dark a shorn beard or a shadow of one is, 0 to 1.
		 */
		double Stubble = 0.0;

		/**
		 * How long a grown beard is, centimetres; 0 for none.
		 */
		double Beard = 0.0;

		/**
		 * How dark the lashes and the lips are made up, 0 to 1.
		 */
		double Makeup = 0.0;

		/**
		 * What sits on the head.
		 */
		EHeadwear Headwear = EHeadwear::None;

		/**
		 * Whether glasses sit on the nose.
		 */
		bool bWearsGlasses = false;

		/**
		 * What is worn above the waist.
		 */
		ETop Top = ETop::Tee;

		/**
		 * Whether the legs are bare below the knee.
		 */
		bool bWearsShorts = false;
	};

	/**
	 * The designs of the crowd's people, six women and six men.
	 */
	TConstArrayView<FPersonDesign> CrowdDesigns();

	/**
	 * The performer's.
	 */
	const FPersonDesign& PerformerDesign();
}
