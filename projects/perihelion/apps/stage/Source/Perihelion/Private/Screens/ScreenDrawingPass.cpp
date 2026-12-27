#include "Screens/ScreenDrawingPass.h"

#include "RenderGraphUtils.h"
#include "ShaderParameterStruct.h"

#include "Screens/ScreenShader.h"
#include "Svg/SvgDrawing.h"

namespace
{
	using namespace Perihelion;

	/**
	 * Draws one layer that shows an SVG, or masks the layer drawn last with one.
	 */
	class FScreenDrawingCS final : public FScreenShader
	{
		DECLARE_GLOBAL_SHADER(FScreenDrawingCS);
		SHADER_USE_PARAMETER_STRUCT(FScreenDrawingCS, FScreenShader);

		/**
		 * Whether it masks.
		 */
		class FIsMask : SHADER_PERMUTATION_BOOL("SCREEN_MASK");

		/**
		 * A shader for each of the two, so one that draws reads no texture.
		 */
		using FPermutationDomain = TShaderPermutationDomain<FIsMask>;

		BEGIN_SHADER_PARAMETER_STRUCT(FParameters, )
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageScreenLayer>, Layers)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageFaceMap>, Faces)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<uint2>, Tiles)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawing>, StageDrawings)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingCell>, StageDrawingCells)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingEntry>, StageDrawingEntries)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<int>, StageDrawingCellSegments)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingSegment>, StageDrawingSegments)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingPart>, StageDrawingParts)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingStop>, StageDrawingStops)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingGroup>, StageDrawingGroups)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingFieldTexel>, StageDrawingField)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingLook>, StageDrawingLooks)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingChange>, StageDrawingChanges)
		SHADER_PARAMETER_RDG_BUFFER_SRV(StructuredBuffer<FStageDrawingGroup>, StageDrawingFades)
		SHADER_PARAMETER_RDG_TEXTURE(Texture2D<float4>, Beneath)
		SHADER_PARAMETER_RDG_TEXTURE_UAV(RWTexture2D<float4>, Stack)
		END_SHADER_PARAMETER_STRUCT()
	};

	/**
	 * A list on the graphics card for this frame, one empty element where it has none: a buffer holds at least one.
	 */
	template <typename TElement> FRDGBuffer* Handed(FRDGBuilder& GraphBuilder, const TCHAR* const Name, const TConstArrayView<TElement> List)
	{
		static const TArray<TElement> Nothing = {TElement{}};

		return CreateStructuredBuffer(GraphBuilder, Name, List.IsEmpty() ? Nothing : TArray<TElement>(List));
	}
}

IMPLEMENT_GLOBAL_SHADER(FScreenDrawingCS, "/Project/Perihelion/ScreenDrawing.usf", "Draw", SF_Compute);

namespace Perihelion
{
	void FScreenDrawingPass::LetGo()
	{
		Kept.RemoveAllSwap([](const FKept& One) {
			return !One.Drawing.IsValid();
		});
	}

	void FScreenDrawingPass::Draw(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const FScreenLayerDrawing& Layer, FRDGTexture& Stack)
	{
		Run(GraphBuilder, Level, Places, Layer, nullptr, Stack);
	}

	void FScreenDrawingPass::Mask(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const FScreenLayerDrawing& Mask, FRDGTexture& Beneath, FRDGTexture& Stack)
	{
		Run(GraphBuilder, Level, Places, Mask, &Beneath, Stack);
	}

	void FScreenDrawingPass::Run(FRDGBuilder& GraphBuilder, const ERHIFeatureLevel::Type Level, const FScreenPlaces& Places, const FScreenLayerDrawing& Layer, FRDGTexture* const Beneath, FRDGTexture& Stack)
	{
		const FKept& Drawing = KeptOf(GraphBuilder, Layer.Drawing);
		/**
		 * A kept list as the shader reads it.
		 */
		const auto Read = [&GraphBuilder](const TRefCountPtr<FRDGPooledBuffer>& Buffer) {
			return GraphBuilder.CreateSRV(GraphBuilder.RegisterExternalBuffer(Buffer));
		};
		const ScreenText::FStageScreenLayer& Drawn = Layer;

		FScreenDrawingCS::FParameters* const Parameters = GraphBuilder.AllocParameters<FScreenDrawingCS::FParameters>();
		Parameters->Layers = GraphBuilder.CreateSRV(Handed(GraphBuilder, TEXT("Perihelion.Screens.Layer"), MakeConstArrayView(&Drawn, 1)));
		Parameters->Faces = Places.Faces;
		Parameters->Tiles = Places.Tiles;
		Parameters->StageDrawings = Read(Drawing.Whole);
		Parameters->StageDrawingCells = Read(Drawing.Cells);
		Parameters->StageDrawingEntries = Read(Drawing.Entries);
		Parameters->StageDrawingCellSegments = Read(Drawing.CellSegments);
		Parameters->StageDrawingSegments = Read(Drawing.Segments);
		Parameters->StageDrawingParts = Read(Drawing.Parts);
		Parameters->StageDrawingStops = Read(Drawing.Stops);
		Parameters->StageDrawingGroups = Read(Drawing.Groups);
		Parameters->StageDrawingField = Read(Drawing.Field);
		Parameters->StageDrawingLooks = GraphBuilder.CreateSRV(Handed(GraphBuilder, TEXT("Perihelion.Screens.Drawing.Look"), MakeConstArrayView(Layer.Looks)));
		Parameters->StageDrawingChanges = GraphBuilder.CreateSRV(Handed(GraphBuilder, TEXT("Perihelion.Screens.Drawing.Changes"), MakeConstArrayView(Layer.Changes)));
		Parameters->StageDrawingFades = GraphBuilder.CreateSRV(Handed(GraphBuilder, TEXT("Perihelion.Screens.Drawing.Fades"), MakeConstArrayView(Layer.Fades)));
		Parameters->Beneath = Beneath;
		Parameters->Stack = GraphBuilder.CreateUAV(&Stack);
		FScreenDrawingCS::FPermutationDomain Permutation;
		Permutation.Set<FScreenDrawingCS::FIsMask>(Beneath != nullptr);
		FComputeShaderUtils::AddPass(GraphBuilder, RDG_EVENT_NAME("%s of %d parts", Beneath ? TEXT("Mask") : TEXT("Drawing"), Layer.Drawing->Parts.Num()), TShaderMapRef<FScreenDrawingCS>(GetGlobalShaderMap(Level), Permutation), Parameters, Places.Groups);
	}

	const FScreenDrawingPass::FKept& FScreenDrawingPass::KeptOf(FRDGBuilder& GraphBuilder, const TSharedPtr<const FSvgDrawing>& Drawing)
	{
		const FKept* const Found = Kept.FindByPredicate([&Drawing](const FKept& One) {
			return One.Drawing == Drawing;
		});

		if (Found)
		{
			return *Found;
		}

		/**
		 * A list that stays on the graphics card.
		 */
		const auto Keep = [&GraphBuilder](const TCHAR* const Name, const auto& List) {
			return GraphBuilder.ConvertToExternalBuffer(Handed(GraphBuilder, Name, MakeConstArrayView(List)));
		};

		return Kept.Add_GetRef({.Drawing = Drawing,
			.Whole = GraphBuilder.ConvertToExternalBuffer(Handed(GraphBuilder, TEXT("Perihelion.Screens.Drawing"), MakeConstArrayView(&Drawing->Whole, 1))),
			.Cells = Keep(TEXT("Perihelion.Screens.Drawing.Cells"), Drawing->Cells),
			.Entries = Keep(TEXT("Perihelion.Screens.Drawing.Entries"), Drawing->Entries),
			.CellSegments = Keep(TEXT("Perihelion.Screens.Drawing.CellSegments"), Drawing->CellSegments),
			.Segments = Keep(TEXT("Perihelion.Screens.Drawing.Segments"), Drawing->Segments),
			.Parts = Keep(TEXT("Perihelion.Screens.Drawing.Parts"), Drawing->Parts),
			.Stops = Keep(TEXT("Perihelion.Screens.Drawing.Stops"), Drawing->Stops),
			.Groups = Keep(TEXT("Perihelion.Screens.Drawing.Groups"), Drawing->Groups),
			.Field = Keep(TEXT("Perihelion.Screens.Drawing.Field"), Drawing->Field)});
	}
}
