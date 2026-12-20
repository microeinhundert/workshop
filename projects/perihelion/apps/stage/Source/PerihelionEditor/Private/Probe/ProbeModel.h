#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	class FTransientDynamicMesh;

	/**
	 * The probe scene's meshes, modelled with Geometry Script in Unreal's axes and centimetres from their design sizes in metres, each triangle in its finish's material id: they prove the path
	 * from Geometry Script to a Nanite mesh with a slot per finish until the stage's own meshes replace them.
	 */
	namespace ProbeModel
	{
		/** The hall's floor: a matte deck slab 60 m across, 50 m deep and 0.2 m thick, its edges bevelled by 2 cm, its top at its origin's height plus its thickness. */
		void Deck(const FTransientDynamicMesh& Mesh);

		/** The LED wall: a screen 26 m wide and 17 m high, centred on its origin and facing the audience. */
		void LedWall(const FTransientDynamicMesh& Mesh);

		/** A brushed aluminium pillar 0.8 m across and 6 m high, standing on its origin, its rims bevelled by 1 cm. */
		void Pillar(const FTransientDynamicMesh& Mesh);

		/**
		 * A loudspeaker cabinet 1.6 m across, 3 m high and 2 m deep, standing on its origin, its edges rounded by 4 cm, with a perforated grille set 2 cm deep into a slot in its front, 10 cm in
		 * from its sides and 15 cm from its top and bottom.
		 */
		void Speaker(const FTransientDynamicMesh& Mesh);

		/**
		 * A 24 m box truss of round aluminium tube, centred on its origin and running across the stage: four chords 72 mm thick at 0.52 m up and 0.56 m deep between their axes, braced by
		 * 38 mm diagonals in a zigzag on every face, one bay per metre, closed by a frame at each end and joined to it by a coupler sleeve on every chord; every member is welded to the ones it
		 * meets.
		 */
		void Truss(const FTransientDynamicMesh& Mesh);
	}
}
