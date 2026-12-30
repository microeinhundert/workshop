#include "Screens/ScreenLight.h"

#include "ScreenAtlas.h"
#include "Svg/SvgDrawing.h"

namespace Perihelion::ScreenText
{
// The numbers of the text are HLSL's floats, which C++ reads as doubles.
#pragma clang diagnostic push
#pragma clang diagnostic ignored "-Wimplicit-float-conversion"
#pragma clang diagnostic ignored "-Wshorten-64-to-32"
#include "StageLayer.ush"
#include "StageLimb.ush"
#include "StagePictureFrame.ush"
	using ScreenAtlasLayout::ScreenAtlasTexelsPerMetre;
// The opening's turns stand on the layer's text and the limb's.
#include "StageOpeningTurns.ush"
// The crossings' text stands on the turns' and the frame's.
#include "StageCrossing.ush"
// The layers' text stands on every generator's, and those on the layer's.
#include "StageGeneratorsBars.ush"
#include "StageGeneratorsFlashes.ush"
#include "StageGeneratorsGlitches.ush"
#include "StageGeneratorsGradients.ush"
#include "StageGeneratorsLines.ush"
#include "StageGeneratorsOpening.ush"
#include "StageGeneratorsOrganic.ush"
#include "StageGeneratorsParticles.ush"
#include "StageGeneratorsPatterns.ush"
#include "StageGeneratorsTunnels.ush"
#include "StageGeneratorsWaves.ush"
#include "StageScreenGenerators.ush"
#include "StageScreenLayer.ush"

	namespace
	{
		/**
		 * An SVG with the text that draws it, which reads the arrays below where a shader reads its buffers.
		 */
		struct FDrawingText
		{
			/**
			 * The drawing, in the first element.
			 */
			TConstArrayView<FStageDrawing> StageDrawings;

			/**
			 * The cells of its grid.
			 */
			TConstArrayView<FStageDrawingCell> StageDrawingCells;

			/**
			 * The parts in the cells.
			 */
			TConstArrayView<FStageDrawingEntry> StageDrawingEntries;

			/**
			 * The segments of the cells' parts, by their places among all.
			 */
			TConstArrayView<int32> StageDrawingCellSegments;

			/**
			 * The segments.
			 */
			TConstArrayView<FStageDrawingSegment> StageDrawingSegments;

			/**
			 * The parts.
			 */
			TConstArrayView<FStageDrawingPart> StageDrawingParts;

			/**
			 * The colours of its gradients.
			 */
			TConstArrayView<FStageDrawingStop> StageDrawingStops;

			/**
			 * Its groups that fade as one.
			 */
			TConstArrayView<FStageDrawingGroup> StageDrawingGroups;

			/**
			 * The field its glow is read from.
			 */
			TConstArrayView<FStageDrawingFieldTexel> StageDrawingField;

			/**
			 * How the layer shows it, now and at each picture before that an echo lays over it.
			 */
			TConstArrayView<FStageDrawingLook> StageDrawingLooks;

			/**
			 * What the layer changes on each part, look by look.
			 */
			TConstArrayView<FStageDrawingChange> StageDrawingChanges;

			/**
			 * What fades as one, look by look, where the layer fades any element of several parts.
			 */
			TConstArrayView<FStageDrawingGroup> StageDrawingFades;

#include "StageDrawing.ush"
#include "StageDrawingGradient.ush"
#include "StageDrawingLayer.ush"
		};
	}
#pragma clang diagnostic pop
}

namespace Perihelion::ScreenLight
{
	using namespace ScreenText;

	namespace
	{
		/**
		 * The text that draws a layer's SVG, over that layer's arrays.
		 */
		FDrawingText TextOf(const FScreenLayerDrawing& Layer)
		{
			const FSvgDrawing& Drawing = *Layer.Drawing;

			return {.StageDrawings = MakeConstArrayView(&Drawing.Whole, 1),
				.StageDrawingCells = Drawing.Cells,
				.StageDrawingEntries = Drawing.Entries,
				.StageDrawingCellSegments = Drawing.CellSegments,
				.StageDrawingSegments = Drawing.Segments,
				.StageDrawingParts = Drawing.Parts,
				.StageDrawingStops = Drawing.Stops,
				.StageDrawingGroups = Drawing.Groups,
				.StageDrawingField = Drawing.Field,
				.StageDrawingLooks = Layer.Looks,
				.StageDrawingChanges = Layer.Changes,
				.StageDrawingFades = Layer.Fades};
		}

		/**
		 * The light of a layer over that beneath it at a point of a picture, as though nothing masked it.
		 */
		float3 LayerOver(const float3& Beneath, const FStagePicturePoint& Point, const FScreenLayerDrawing& Layer, const float Phase)
		{
			return Layer.Drawing ? TextOf(Layer).StageDrawingBlended(Beneath, Point, Layer, Phase) : StageBlended(Beneath, StageLayerColour(Point, Layer, Phase), Layer.Blend, Layer.Level);
		}
	}

	FLinearColor ColorAt(const TConstArrayView<FScreenLayerDrawing> Layers, const FStageFaceMap& Face, const FVector2D& Within)
	{
		const FStagePicturePoint Point = StageFacePoint(Face, float2(Within.X, Within.Y));
		float3 Color;

		for (const FScreenLayerDrawing& Layer : Layers)
		{
			if (Layer.Level <= 0.0f)
			{
				continue;
			}

			const float3 Beneath = Color;
			Color = LayerOver(Beneath, Point, Layer, Face.Phase);

			for (const FScreenLayerDrawing& Mask : Layer.Mask)
			{
				Color = TextOf(Mask).StageDrawingMasked(Beneath, Color, Point, Mask, Face.Phase);
			}
		}

		return FLinearColor(Color.x, Color.y, Color.z);
	}

	namespace
	{
		/**
		 * The light of a use's picture at a place of a face.
		 */
		float3 PictureAt(const FScreenUseDrawing& Use, const FStageFaceMap& Face, const float2& Within)
		{
			const FLinearColor Color = ColorAt(Use.Layers, Face, FVector2D(Within.x, Within.y));

			return float3(Color.R, Color.G, Color.B);
		}
	}

	FLinearColor ComposedOver(const FLinearColor& Beneath, const FScreenUseDrawing& Use, const FStageFaceMap& Face, const FVector2D& Within)
	{
		if (Use.Crossed <= 0.0f)
		{
			return Beneath;
		}

		const float2 Place(Within.X, Within.Y);
		const FStageTear Tear = StageTornAt(Face, Place, Use.Tear.Torn, Use.Tear.Step);
		float3 Picture = PictureAt(Use, Face, Tear.Within);

		if (Tear.IsTorn == 1)
		{
			Picture = StageFringed(Picture, PictureAt(Use, Face, Tear.Beside));
		}

		const float3 Composed = StageComposed(float3(Beneath.R, Beneath.G, Beneath.B), Picture, Face, Place, Use.Crossing, Use.Crossed);

		return FLinearColor(Composed.x, Composed.y, Composed.z);
	}

	FLinearColor HeldToWhite(const FLinearColor& Color)
	{
		return FLinearColor(FMath::Clamp(Color.R, 0.0f, 1.0f), FMath::Clamp(Color.G, 0.0f, 1.0f), FMath::Clamp(Color.B, 0.0f, 1.0f));
	}

	FLinearColor ColorAt(const TConstArrayView<FScreenUseDrawing> Uses, const FStageFaceMap& Face, const FVector2D& Within)
	{
		FLinearColor Color = FLinearColor::Black;

		for (const FScreenUseDrawing& Use : Uses)
		{
			Color = ComposedOver(Color, Use, Face, Within);
		}

		return HeldToWhite(Color);
	}
}
