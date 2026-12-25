#pragma once

#include "CoreMinimal.h"
#include "DynamicMesh/DynamicMesh3.h"

namespace Perihelion
{
	/**
	 * The materials a person is drawn with, by the mesh's material ids.
	 */
	enum class EPersonSurface : uint8
	{
		/**
		 * Skin, with the lips and the scalp.
		 */
		Skin,

		/**
		 * The eyeballs.
		 */
		Eyes,

		/**
		 * Hair, brows, lashes and beard.
		 */
		Hair,

		/**
		 * Clothes, shoes, headwear, frames and a phone.
		 */
		Clothes,

		/**
		 * The lenses of glasses.
		 */
		Lenses,

		/**
		 * The hair of a person farther off, as solid locks: cut out to their strands, the cards of a whole crowd would
		 * cost more than everything else on the stage.
		 */
		Locks,
	};

	/**
	 * The surfaces of `EPersonSurface`.
	 */
	inline constexpr int32 PersonSurfaceCount = static_cast<int32>(EPersonSurface::Locks) + 1;

	/**
	 * The parts of a person their look colours apart, written into the second texture coordinate's u as
	 * `(Region + 0.5) / PersonRegionScale`.
	 */
	enum class EPersonRegion : uint8
	{
		/**
		 * Skin.
		 */
		Skin,

		/**
		 * Hair.
		 */
		Hair,

		/**
		 * The top.
		 */
		Top,

		/**
		 * The trousers.
		 */
		Bottom,

		/**
		 * Shoes.
		 */
		Shoes,

		/**
		 * A cap or a beanie.
		 */
		Headwear,

		/**
		 * Glossy plastic: a frame, headphones.
		 */
		Plastic,

		/**
		 * A phone's screen.
		 */
		PhoneScreen,

		/**
		 * The rest of the phone.
		 */
		PhoneBody,
	};

	/**
	 * What the second texture coordinate's u is multiplied by to give the region.
	 */
	inline constexpr float PersonRegionScale = 16.0f;

	/**
	 * What the materials read of a vertex.
	 */
	struct FPersonMark
	{
		/**
		 * Four shares whose meaning is the surface's: on skin the blood, the beard's shadow, the lips (from 1 to 2 the
		 * mouth between them) and the scalp (from 1 to 2 its hair, where no strand is drawn over it); on
		 * hair its draw, its depth and its place along the lock; on clothes nothing.
		 */
		FVector4f Shares = FVector4f(0.0f, 0.0f, 0.0f, 0.0f);

		/**
		 * How much of the light round it reaches it, 0 to 1.
		 */
		float Open = 1.0f;
	};

	/**
	 * The bones a vertex follows, by name, with their shares.
	 */
	using FBoneShares = TArray<TPair<FName, float>, TInlineAllocator<4>>;

	/**
	 * Which of a person's two meshes a part joins.
	 */
	enum class EPersonDetail : uint8
	{
		/**
		 * Both, thinned in the crowd's.
		 */
		Both,

		/**
		 * The one a person near the lens is drawn with.
		 */
		Near,

		/**
		 * The one the crowd's instances are drawn with.
		 */
		Crowd,
	};

	/**
	 * One part of a person before it joins them, in component space, centimetres.
	 */
	struct FPersonPart
	{
		/**
		 * Its mesh with normals; its first texture coordinate where the part lays itself out.
		 */
		UE::Geometry::FDynamicMesh3 Mesh;

		/**
		 * What it is drawn with.
		 */
		EPersonSurface Surface = EPersonSurface::Skin;

		/**
		 * Which part of the look colours it.
		 */
		EPersonRegion Region = EPersonRegion::Skin;

		/**
		 * Which mesh it joins.
		 */
		EPersonDetail Detail = EPersonDetail::Both;

		/**
		 * Whether it brings its own texture layout; without one it is laid out in metres over its faces.
		 */
		bool bIsLaidOut = false;

		/**
		 * What the materials read at each vertex, or nothing for the plain mark. It may ask the measures the part was
		 * built from, which outlive it.
		 */
		TFunction<FPersonMark(int32 Vertex, const FVector& Point, const FVector& Normal)> Mark;

		/**
		 * What a vertex follows beside what the body's skin gives it: the shares it returns are taken, the rest stays
		 * the skin's; nothing for the skin's alone. It may ask the measures as `Mark` may.
		 */
		TFunction<FBoneShares(int32 Vertex, const FVector& Point)> Follows;

		/**
		 * How much of what the arms' bones give a vertex it keeps, 0 to 1, the trunk taking the rest; nothing for all
		 * of it. A garment hangs close to both, and where its side followed the arm it would open like a wing as the
		 * arm goes up.
		 */
		TFunction<double(const FVector& Point)> OnArms;

		/**
		 * How far a vertex stays with the forearm whatever the hand does, 0 to 1; nothing for a part whose wrists are
		 * bare. A cuff and the skin in it that each followed the hand by a share of their own came apart as it bent.
		 */
		TFunction<double(const FVector& Point)> OffHand;

		/**
		 * How far a vertex belongs to the hand alone, 0 to 1, whose bones then take what the forearm's give it; nothing
		 * for a part without hands. The edge of a palm held by the forearm stood out as a thorn from a bent wrist.
		 */
		TFunction<double(const FVector& Point)> InHand;
	};

	/**
	 * The parts of a person in the order they join, each on its own: a mesh's layers point at the mesh, so it cannot
	 * lie in an array, which moves its elements without telling them.
	 */
	class FPersonParts
	{
	public:
		/**
		 * Adds a part of a mesh and returns it, to say more of it.
		 */
		FPersonPart& Add(UE::Geometry::FDynamicMesh3&& Mesh, const EPersonSurface Surface, const EPersonRegion Region)
		{
			FPersonPart& Part = *Made.Add_GetRef(MakeUnique<FPersonPart>());
			Part.Mesh = MoveTemp(Mesh);
			Part.Surface = Surface;
			Part.Region = Region;

			return Part;
		}

		/**
		 * The parts so far.
		 */
		TConstArrayView<TUniquePtr<FPersonPart>> All() const
		{
			return Made;
		}

	private:
		/**
		 * The parts.
		 */
		TArray<TUniquePtr<FPersonPart>> Made;
	};
}
