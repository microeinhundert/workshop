#pragma once

#include "CoreMinimal.h"

namespace Perihelion
{
	/** How a material reads a mesh's first texture coordinates. */
	enum class ETextureLayout : uint8
	{
		/** In metres along the surface: one unit a metre, u along the piece's long axis, never mirrored, so the material tiles by physical size. */
		Metres,

		/** Laid out from 0 to 1 across each face, u across and v down, as a screen's content and a lens's iris read. */
		Face,
	};

	/** The material a mesh's polygon group is drawn with: the group's slot name, the material's name as `StageAssets` names it and how it reads the texture coordinates. */
	struct FMeshSlot
	{
		/** The polygon group's material slot name. */
		FName Slot;

		/** The material or material instance, such as `MI_Finish_CoatedBody`. */
		FString Material;

		/** How the material reads the first texture coordinates of the triangles drawn with it. */
		ETextureLayout Layout = ETextureLayout::Metres;
	};
}
