#pragma once

#include "CoreMinimal.h"

/**
 * A person's head and neck as one form: a skull, a face with lids over its eyes, ears and a neck, laid down in the
 * measures of an adult head (15.4 cm wide, 19.5 cm long, 23 cm from chin to crown, the pupils 6.3 cm apart) and varied
 * from person to person. The lids stand open over a hollow for an eyeball of its own, and close by turning about it, so
 * the face can blink.
 */
namespace Perihelion::HeadForm
{
	/**
	 * What tells one head from another, each as a share of the average head's measure.
	 */
	struct FShape
	{
		/**
		 * The skull's breadth.
		 */
		double Breadth = 1.0;

		/**
		 * The skull from front to back.
		 */
		double Length = 1.0;

		/**
		 * The face from the eyes down to the chin.
		 */
		double FaceLength = 1.0;

		/**
		 * How broad the jaw is at its corners.
		 */
		double Jaw = 1.0;

		/**
		 * How broad the chin is.
		 */
		double Chin = 1.0;

		/**
		 * How full the cheeks are.
		 */
		double Fullness = 1.0;

		/**
		 * How strong the cheekbones are.
		 */
		double Cheekbones = 1.0;

		/**
		 * How heavy the ridge of the brows is.
		 */
		double Brow = 1.0;

		/**
		 * How far the nose stands out.
		 */
		double Nose = 1.0;

		/**
		 * How broad the nose is.
		 */
		double NoseBreadth = 1.0;

		/**
		 * How full the lips are.
		 */
		double Lips = 1.0;

		/**
		 * How deep the folds from the nose to the mouth are, which age draws.
		 */
		double Folds = 1.0;

		/**
		 * How far the ears stand off the head.
		 */
		double Ears = 1.0;

		/**
		 * How thick the neck is.
		 */
		double Neck = 1.0;

		/**
		 * How far the larynx stands out.
		 */
		double Larynx = 1.0;
	};

	/**
	 * The middle of the left eyeball in the head's frame, centimetres; the right's is its mirror image.
	 */
	inline const FVector EyeCentre(3.15, 7.1, -0.1);

	/**
	 * An eyeball's radius, centimetres.
	 */
	inline constexpr double EyeRadius = 1.2;

	/**
	 * Where the neck passes from the head's fine mesh to the body's, below the eyes, centimetres.
	 */
	inline constexpr double NeckCut = -13.5;

	/**
	 * How far the crown lies above the eyes, centimetres.
	 */
	inline constexpr double CrownHeight = 11.5;

	/**
	 * How far the upper lid turns about the eyeball to close, degrees.
	 */
	inline constexpr double LidTurn = 41.0;

	/**
	 * The margins of the left eye's lids, from the corner by the nose (0) to the outer one (1): a point on the upper
	 * and one on the lower, on the eyeball's skin.
	 */
	FVector UpperMargin(double Share);

	/**
	 * The lower lid's margin, as the upper's.
	 */
	FVector LowerMargin(double Share);

	/**
	 * How far a point of the face goes with the upper lid as it turns, 0 (not at all) to 1 (as its margin).
	 */
	double LidShare(const FVector& Point);

	/**
	 * How far a point of the face goes with the jaw as it drops, 0 to 1: the chin and the lower lip wholly, the cheeks
	 * less and less up to the ears.
	 */
	double JawShare(const FVector& Point);

	/**
	 * How far a point lies outside a head, centimetres, in the head's own frame: from the middle of the line between
	 * the ear canals, x to the person's left, y the way the face looks, z up to the crown, the eyes at z 0. The neck
	 * ends 22 cm below, inside the chest.
	 */
	double Distance(const FShape& Shape, const FVector& Point);

	/**
	 * How far a point lies outside the ears alone, which hair grows round, in the same frame.
	 */
	double EarDistance(const FShape& Shape, const FVector& Point);

	/**
	 * How far a point of the face lies in the lips, 0 to 1.
	 */
	double LipShare(const FVector& Point);

	/**
	 * How far a point of the face lies in the mouth, 0 to 1: the line between the lips, which a dropped jaw stretches
	 * into the open mouth's dark.
	 */
	double MouthShare(const FVector& Point);

	/**
	 * How thick a beard grows at a point of the face, 0 to 1: the upper lip, the chin, the jaw and the lower cheeks.
	 */
	double BeardShare(const FVector& Point);

	/**
	 * How far a point of the face lies in a brow, 0 to 1.
	 */
	double BrowShare(const FVector& Point);

	/**
	 * How much blood shows through the skin at a point, 0 to 1: the cheeks, the nose's tip, the ears, the chin.
	 */
	double FlushShare(const FVector& Point);

	/**
	 * A point of the left brow's middle line, from its inner end (0) to its outer (1), before the skin.
	 */
	FVector Brow(double Share);

	/**
	 * How far inside the scalp's hairline a point of the head lies, centimetres: positive where hair grows, negative on
	 * the face, the ears and the neck. A receding hairline starts farther up by its centimetres.
	 */
	double ScalpDepth(const FVector& Point, double Receding);
}
