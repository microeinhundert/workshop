#pragma once

#include "CoreMinimal.h"

#include "Crowd/People/PersonDesign.h"
#include "Crowd/People/PersonPart.h"

namespace Perihelion
{
	/**
	 * A design on the crowd's skeleton as its parts are built from it: where the skin, the clothes and a hat lie, what
	 * the clothes hide, what a vertex of the skin is marked with and which bones the head's skin follows. All in
	 * component space, centimetres.
	 */
	class FPersonMeasures
	{
	public:
		/**
		 * Measures a design on a skeleton's joints; both have to outlive the measures.
		 */
		FPersonMeasures(const FPersonDesign& InDesign, const BodyForm::FJoints& InJoints);

		/**
		 * A point folded onto the body's left.
		 */
		static FVector Left(const FVector& Point);

		/**
		 * How far a point lies past a hand's width above the wrist, toward the fingers.
		 */
		double PastWrist(const FVector& Point) const;

		/**
		 * How far a point lies outside the skin.
		 */
		double SkinDistance(const FVector& Point) const;

		/**
		 * How far a point lies outside the clothed trunk and arms.
		 */
		double ClothedDistance(const FVector& Point) const;

		/**
		 * How far the top's cut stands off the body, centimetres.
		 */
		double Ease() const;

		/**
		 * Whether an arm rather than the trunk is what a point lies at, as a distance: positive on the arm's side.
		 */
		double OnArm(const FVector& Point) const;

		/**
		 * The top's hem over the floor, centimetres.
		 */
		double Hem() const;

		/**
		 * What the top's cut leaves away: over the collar, past the sleeves' ends, under the hem.
		 */
		double TopCut(const FVector& Point) const;

		/**
		 * How deep under the top a point of the body lies, from the nearest of its edges, centimetres; 0 on the head,
		 * which no top reaches.
		 */
		double UnderTop(const FVector& Point) const;

		/**
		 * How far a point belongs to a forearm in a long sleeve, 0 to 1: its skin and its cuff stay with the forearm
		 * together, and only the hand past the cuff bends.
		 */
		double InCuff(const FVector& Point) const;

		/**
		 * How much of the arms' hold on a point of the top it keeps, 0 to 1: all of it on a sleeve, none on the trunk.
		 */
		double ArmHold(const FVector& Point) const;

		/**
		 * Whether a point lies by the armhole of a tank top, where a strap ends on the shoulder.
		 */
		bool IsByArmhole(const FVector& Point) const;

		/**
		 * Whether the clothes hide a point of the skin, deep enough that no move bares it.
		 */
		bool IsHidden(const FVector& Point) const;

		/**
		 * How much of the light round a point reaches it, from how near the person's own form comes along its way
		 * out.
		 */
		float Openness(const FVector& Point, const FVector& Normal) const;

		/**
		 * What the material reads of the skin.
		 */
		FPersonMark SkinMark(const FVector& Point, const FVector& Normal) const;

		/**
		 * What of a point of the head follows the skull, the jaw and the lids; the rest is the neck's.
		 */
		FBoneShares HeadShares(const FVector& Point) const;

		/**
		 * How far a point of the head's frame lies outside what a hat covers.
		 */
		double HatDistance(const FVector& Point) const;

		/**
		 * How far a point lies outside the trousers, or the shorts, with the creases of their cloth.
		 */
		double TrousersDistance(const FVector& Point) const;

		/**
		 * The design built.
		 */
		const FPersonDesign& GetDesign() const
		{
			return Design;
		}

		/**
		 * The skeleton's joints.
		 */
		const BodyForm::FJoints& GetJoints() const
		{
			return Joints;
		}

		/**
		 * Where the head's frame (`HeadForm`) has its origin.
		 */
		const FVector& GetOrigin() const
		{
			return Origin;
		}

	private:
		/**
		 * The design built, which its owner keeps.
		 */
		const FPersonDesign& Design;

		/**
		 * The skeleton's joints, which their owner keeps.
		 */
		const BodyForm::FJoints& Joints;

		/**
		 * Where the head's frame has its origin.
		 */
		const FVector Origin;

		/**
		 * The way from the shoulder to the elbow.
		 */
		const FVector Down;

		/**
		 * The way from the elbow to the wrist.
		 */
		const FVector Out;
	};
}
