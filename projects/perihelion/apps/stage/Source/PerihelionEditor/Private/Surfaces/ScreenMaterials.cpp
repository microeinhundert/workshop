#include "Engine/Texture.h"
#include "MaterialEditingLibrary.h"
#include "Materials/Material.h"
#include "Materials/MaterialExpressionTextureObjectParameter.h"
#include "Materials/MaterialInstanceConstant.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "Kernel/SurfaceLayout.h"
#include "PixelLines.h"
#include "ScreenAtlas.h"
#include "ScreenLuminance.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "StrobeField.h"
#include "Surfaces/MaterialSets.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::ScreenMaterials
{
	namespace
	{
		/**
		 * The LED wall's panel, the one product of every LED wall surface (the wall, the wings, the booth's front, the
		 * rail's and the battens' screens): a coarse-pitch creative LED panel with diodes you can see, each a
		 * three-in-one SMD package under a small lens, on a black carrier.
		 */
		namespace WallPanel
		{
			/**
			 * How wide and high a tile is, metres.
			 */
			constexpr double Tile = 0.5;

			/**
			 * How far apart the diodes sit, metres: 22 across a tile (22.7 mm, 44 a metre), so a tile's edge falls
			 * between two diodes.
			 */
			constexpr double Pitch = Tile / 22.0;

			/**
			 * The radius of a diode's lens, metres.
			 */
			constexpr double LensRadius = 0.003;

			/**
			 * The radius of a die's image in the lens, metres.
			 */
			constexpr double CoreRadius = 0.0006;

			/**
			 * The radius of the flare the lens spreads around that image, metres.
			 */
			constexpr double FlareRadius = 0.0018;

			/**
			 * How far apart the red, green and blue dies sit, metres.
			 */
			constexpr double DieSpacing = 0.0009;
		}

		/**
		 * How far apart the wall's panels may be calibrated, as a share of their light: a freshly calibrated touring
		 * wall's 3%.
		 */
		constexpr double PanelCalibrationSpread = 0.03;

		/**
		 * The share of a canopy dot's pitch its 30 mm dome covers at six dots a metre: π (0.015 / 0.1667)².
		 */
		constexpr double CanopyDotFill = 0.0254;

		/**
		 * The canopy's dots a metre.
		 */
		constexpr double CanopyDotsPerMetre = 6.0;

		/**
		 * The settings of a screen: opaque and lit, so its face catches the stage's light, its content emitted on top;
		 * its meshes are not Nanite.
		 */
		FMaterialSettings ScreenSettings()
		{
			return {.Usages = {MATUSAGE_InstancedStaticMeshes}};
		}

		/**
		 * The black face of a fixture's diffuser or a screen's mask when it is dark.
		 */
		void ConnectFace(FMaterialGraph& Graph, const float Roughness)
		{
			Graph.Connect(MP_BaseColor, Graph.Colour(TEXT("BaseColor"), FLinearColor(ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo)));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Scalar(TEXT("Roughness"), Roughness));
		}

		/**
		 * A light source whose content one function of `StageScreens.ush` computes from the given inputs, emitted at
		 * `Nits` on a black face.
		 */
		TValueOrError<void, FString> BuildContentScreen(FMaterialGraph& Graph, const TCHAR* Function, const TConstArrayView<TPair<FName, FGraphValue>> Inputs, const float Nits)
		{
			TArray<FString> Arguments;

			for (const TPair<FName, FGraphValue>& Input : Inputs)
			{
				Arguments.Add(Input.Key.ToString());
			}
			Arguments.Add(TEXT("Show"));

			const FString Body = FString::Printf(TEXT("return %s(%s);"), Function, *FString::Join(Arguments, TEXT(", ")));
			const FGraphValue Content = Graph.Custom(Function, CMOT_Float3, Body, Inputs, {TEXT("StageScreens.ush")});

			ConnectFace(Graph, 0.35f);
			Graph.Connect(MP_EmissiveColor, Content * Graph.Scalar(TEXT("Nits"), Nits));

			return MakeValue();
		}

		/**
		 * How many cycles of a pattern one pixel spans, from the screen derivatives of the pattern's coordinates.
		 */
		FGraphValue CyclesPerPixel(FMaterialGraph& Graph, const FGraphValue& Coordinates)
		{
			return Graph.Max(Graph.Length(Graph.Ddx(Coordinates)), Graph.Length(Graph.Ddy(Coordinates)));
		}

		/**
		 * The LED wall: every LED wall surface of the stage shows its own rectangle of the texture the screens' content
		 * is drawn into (`ScreenAtlas`), which its mesh's third texture coordinates lay on it; the screens of a kind of
		 * carrier share a mesh, so each adds how far its own rectangle lies from the first's. Each diode shows the
		 * picture at its middle. The diodes and the tiles' seams are laid on the mesh's own frame, so they ride with
		 * it. Up close each diode is a hot die in its lens with a flare around it and its colours a little apart, on
		 * the dark carrier; with distance the dots merge to the picture and their peaks bloom in the camera. The light
		 * falls off and shifts colour off the panel's axis, each tile is calibrated a little apart, and the desk's
		 * master sets the level of the whole wall (`ShowParameters::WallLevel`).
		 */
		TValueOrError<void, FString> BuildLed(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TCHAR* const Names[] = {ScreenAtlas::Texture, SurfaceTextures::LedModule};
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, Names);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const TArray<UTexture*>& Textures = Found.GetValue();
			const FGraphValue Pitch = Graph.Scalar(TEXT("DiodePitch"), WallPanel::Pitch);
			const FGraphValue LensRadius = Graph.Scalar(TEXT("LensRadius"), WallPanel::LensRadius);

			// The face of the panel in metres, across and down from its top left corner (the meshes lay an LED face out
			// so), so a wall starts and ends on a whole tile.
			const FGraphValue Face = Graph.TextureCoordinate(SurfaceGraph::MetresChannel);
			const FGraphValue Cell = Face / Pitch;
			const FGraphValue Footprint = CyclesPerPixel(Graph, Cell);
			const FGraphValue Unresolved = Graph.SmoothStep(0.35, 1.0, Footprint);

			// Where the diode under the pixel sits, or the pixel itself once the diodes are finer than it, so the
			// picture never steps finer than the pixel can hold.
			const FGraphValue DiodeCentre = (Graph.Floor(Cell) + 0.5) * Pitch;
			const FGraphValue Shift = Graph.Lerp(DiodeCentre, Face, Unresolved) - Face;
			const FVector2D Stretch = FVector2D(ScreenAtlasLayout::ScreenAtlasTexelsPerMetre) / FVector2D(ScreenAtlas::Size);

			// The place under the pixel, whose change across the pixel picks the mip: the diode's middle steps from one
			// to the next, which would read as an endlessly fine picture at every edge between two.
			const FGraphValue Window = Graph.Append(Graph.CustomData(ScreenAtlas::CarrierOffsetData), Graph.CustomData(ScreenAtlas::CarrierOffsetData + 1));
			const FGraphValue Place = Graph.TextureCoordinate(SurfaceLayout::AtlasLayer) + Window;
			const FTextureDerivatives Derivatives{.AlongX = Graph.Ddx(Place), .AlongY = Graph.Ddy(Place)};
			const FGraphValue Content = Graph.Texture(TEXT("Screens"), *Textures[0], SAMPLERTYPE_LinearColor, Place + Shift * Graph.Append(Graph.Constant(Stretch.X), Graph.Constant(Stretch.Y)), Derivatives);

			// The processor clips each channel at the wall's full white; the desk's master scales it.
			const FGraphValue Signal = Graph.Saturate(Content) * Graph.ShowScalar(ShowParameters::WallLevel) * Graph.Scalar(TEXT("Nits"), ScreenLuminance::LedWall);

			const TPair<FName, FGraphValue> DiodeInputs[] = {
				{TEXT("Cell"), Cell},
				{TEXT("Footprint"), Footprint},
				{TEXT("Pitch"), Pitch},
				{TEXT("CoreRadius"), Graph.Scalar(TEXT("LensCoreRadius"), WallPanel::CoreRadius)},
				{TEXT("FlareRadius"), Graph.Scalar(TEXT("LensFlareRadius"), WallPanel::FlareRadius)},
				{TEXT("DieSpacing"), Graph.Scalar(TEXT("DieSpacing"), WallPanel::DieSpacing)},
			};
			const FGraphValue Diodes = Graph.Custom(TEXT("Diodes"), CMOT_Float3, TEXT("return StageDiodes(Cell, Footprint, Pitch, CoreRadius, FlareRadius, DieSpacing);"), DiodeInputs, {TEXT("StageLed.ush")});

			const FGraphValue Tile = Face / WallPanel::Tile;
			const FGraphValue Seams = Graph.Texture(TEXT("Module"), *Textures[1], SAMPLERTYPE_LinearGrayscale, Tile).Channel(TextureChannel::Red);
			const TPair<FName, FGraphValue> TileInputs[] = {{TEXT("Tile"), Graph.Floor(Tile)}};
			const FGraphValue Calibration = 1.0 + (Graph.Custom(TEXT("TileCalibration"), CMOT_Float1, TEXT("return PerihelionHash(Tile);"), TileInputs, {}) - 0.5) * PanelCalibrationSpread;

			// A lensed SMD diode keeps half its light 70 degrees off its axis, its red falling first.
			const FGraphValue Facing = Graph.Saturate(Graph.Dot(Graph.CameraVector(), Graph.VertexNormal()));
			const FGraphValue OffAxis = Graph.Power(Graph.Max(Facing, Graph.Constant(0.001)), 0.5);
			const FGraphValue Tint = Graph.Lerp(Graph.Constant(FLinearColor::White), Graph.Colour(TEXT("OffAxisTint"), FLinearColor(0.88f, 1.0f, 1.02f)), Graph.Power(1.0 - Facing, 2.0));

			Graph.Connect(MP_EmissiveColor, Signal * Diodes * Seams * Calibration * OffAxis * Tint);

			// Dark, the wall shows its black carrier, the clear lenses of its diodes, and the seams between its tiles;
			// past the pixel the lenses merge to the share of the carrier they cover.
			const FGraphValue Radius = Graph.Length((Graph.Frac(Cell) - 0.5) * Pitch);
			const FGraphValue Coverage = (LensRadius * LensRadius) * UE_PI / (Pitch * Pitch);
			const FGraphValue Lens = Graph.Lerp(1.0 - Graph.Saturate((Radius - LensRadius * 0.85) / (LensRadius * 0.15)), Coverage, Unresolved);
			const FGraphValue Carrier = Graph.Colour(TEXT("BaseColor"), FLinearColor(ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo));
			const FGraphValue LensColour = Graph.Colour(TEXT("LensColor"), FLinearColor(0.06f, 0.06f, 0.06f));
			Graph.Connect(MP_BaseColor, Graph.Lerp(Carrier, LensColour, Lens) * Graph.Lerp(Graph.Constant(0.3), Graph.Constant(1.0), Seams));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Scalar(TEXT("Roughness"), 0.7f), Graph.Scalar(TEXT("LensRoughness"), 0.08f), Lens));

			return MakeValue();
		}

		/**
		 * The canopy over the hall: diffused pixel dots, six a metre in the plan's across and toward, lit at the act's
		 * canopy level and fading to their mean where they are finer than the pixel.
		 */
		TValueOrError<void, FString> BuildCanopy(FMaterialGraph& Graph)
		{
			const FGraphValue Point = SurfaceGraph::PlanPoint(Graph);
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Point"), Point}};
			const FGraphValue Content = Graph.Custom(TEXT("Canopy"), CMOT_Float3, TEXT("return StageCanopy(Point, Show);"), Inputs, {TEXT("StageScreens.ush")});

			const FGraphValue Dots = Graph.Mask(Point, true, false, true) * CanopyDotsPerMetre;
			const FGraphValue Radius = Graph.Length(Graph.Frac(Dots) - 0.5) / CanopyDotsPerMetre;
			const FGraphValue Dome = 1.0 - Graph.SmoothStep(0.013, 0.016, Radius);
			const FGraphValue Lit = Graph.Lerp(Dome, Graph.Constant(CanopyDotFill), Graph.SmoothStep(0.2, 0.6, CyclesPerPixel(Graph, Dots)));

			ConnectFace(Graph, 0.6f);
			Graph.Connect(MP_EmissiveColor, Content * Lit * Graph.Scalar(TEXT("Nits"), ScreenLuminance::Canopy));

			return MakeValue();
		}

		/**
		 * The LED strips: the act's two colours mixed, lifted by a fifth with every kick. They are the kick's one home
		 * on the stage: nothing else follows it.
		 */
		TValueOrError<void, FString> BuildStrip(FMaterialGraph& Graph)
		{
			const FGraphValue Mixed = Graph.ShowColour(ShowParameters::Primary) * 0.32 + Graph.ShowColour(ShowParameters::Secondary) * 0.23;
			const FGraphValue Pump = Graph.ShowScalar(ShowParameters::Pulse) * 0.1 + 0.5;

			ConnectFace(Graph, 0.35f);
			Graph.Connect(MP_EmissiveColor, Mixed * Pump * Graph.Scalar(TEXT("Nits"), ScreenLuminance::Strip));

			return MakeValue();
		}

		/**
		 * How far apart the cells of a strobe's plates sit, metres, about: whole cells fill a plate.
		 */
		constexpr double StrobeCellPitch = 0.007;

		/**
		 * The radius of the lens over such a cell, metres.
		 */
		constexpr double StrobeCellRadius = 0.0022;

		/**
		 * The face of a strobe: a bar of twelve white segments behind a clear pane, between two black plates of colour
		 * cells. What it gives is the instance's own (`StrobeField::FaceDataFloats`): the bar's level, the plates'
		 * colour by theirs and which segments burn. From afar the segments and the cells merge to their mean, so the
		 * face gives the same light at any distance.
		 */
		TValueOrError<void, FString> BuildStrobeFace(FMaterialGraph& Graph)
		{
			using namespace StrobeField;

			const FGraphValue Size = Graph.Append(Graph.Constant(FaceWidth), Graph.Constant(FaceDepth));
			const FGraphValue Place = (Graph.TextureCoordinate(SurfaceGraph::MetresChannel) - 0.5) * Size;
			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("Place"), Place},
				{TEXT("Footprint"), CyclesPerPixel(Graph, Place)},
				{TEXT("BarSize"), Graph.Append(Graph.Constant(BarWidth), Graph.Constant(BarDepth))},
				{TEXT("PlateSize"), Graph.Append(Graph.Constant(BarWidth), Graph.Constant(PlateDepth))},
				{TEXT("PlateOffset"), Graph.Constant((BarDepth + PlateDepth) / 2.0 + BezelDepth)},
				{TEXT("CellPitch"), Graph.Scalar(TEXT("CellPitch"), StrobeCellPitch)},
				{TEXT("CellRadius"), Graph.Scalar(TEXT("CellRadius"), StrobeCellRadius)},
				{TEXT("Segments"), Graph.PerInstanceCustomData(FaceSegmentsData, AllStrobeSegments)},
				{TEXT("SegmentCount"), Graph.Constant(StrobeSegmentCount)},
			};
			const FString Body =
				TEXT("const FStageStrobeFace Face = StageStrobeFace(Place, Footprint, BarSize, PlateSize, PlateOffset, CellPitch, CellRadius, int(round(Segments)), int(SegmentCount)); return float4(Face.Bar, Face.Lit, Face.Cells, Face.Segments);");
			const FGraphValue Face = Graph.Custom(TEXT("StrobeFace"), CMOT_Float4, Body, Inputs, {TEXT("StageStrobe.ush")});
			const FGraphValue Bar = Face.X();
			const FGraphValue Cells = Face.Z();
			const FGraphValue Phosphor = Graph.Mask(Face, false, false, false, true);

			// Dark, the segments' phosphor is a pale yellow behind their pane and the plates' lenses are specks on
			// black.
			const FGraphValue Black = Graph.Colour(TEXT("BaseColor"), FLinearColor(ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo));
			const FGraphValue Board = Graph.Lerp(Black, Graph.Colour(TEXT("LensColor"), FLinearColor(0.09f, 0.09f, 0.09f)), Graph.Saturate(Cells));
			Graph.Connect(MP_BaseColor, Graph.Lerp(Board, Graph.Colour(TEXT("PhosphorColor"), FLinearColor(0.42f, 0.36f, 0.14f)), Phosphor));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Scalar(TEXT("Roughness"), 0.45f), Graph.Scalar(TEXT("PaneRoughness"), 0.08f), Bar));

			const FGraphValue Lamp = Graph.Colour(TEXT("White"), StrobeField::White());
			const FGraphValue BarLight = Lamp * Face.Y() * Graph.PerInstanceCustomData(FaceBarData, 0.0f) * Graph.Scalar(TEXT("BarNits"), BarNits);
			const FGraphValue PlateLight = Graph.PerInstanceCustomData3(FacePlatesData, FLinearColor::Black) * Cells * Graph.Scalar(TEXT("PlateNits"), PlateNits);
			const TPair<FName, FGraphValue> Shining[] = {{TEXT("Light"), BarLight + PlateLight}};
			Graph.Connect(MP_EmissiveColor, Graph.Custom(TEXT("StrobeHeld"), CMOT_Float3, TEXT("return StageStrobeHeld(Light);"), Shining, {TEXT("StageStrobe.ush")}));

			return MakeValue();
		}

		/**
		 * The diffuser of a pixel line's tubes: opal, so that a pixel is a soft bead of light from near and a line of
		 * light from afar. The pixels are the desk's, which the lines' part writes into a texture; where a tube carries
		 * the screens' picture the material reads the LED wall's rectangle of `ScreenAtlas`, at the tube's place under
		 * the roof.
		 */
		TValueOrError<void, FString> BuildPixelTubeFace(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			TValueOrError<UTexture*, FString> Screens = SurfaceGraph::FindTexture(Context, ScreenAtlas::Texture);

			if (Screens.HasError())
			{
				return MakeError(Screens.StealError());
			}

			UMaterialExpressionTextureObjectParameter& Pixels = *CastChecked<UMaterialExpressionTextureObjectParameter>(UMaterialEditingLibrary::CreateMaterialExpression(&Graph.GetMaterial(), UMaterialExpressionTextureObjectParameter::StaticClass()));
			Pixels.ParameterName = StageAssets::PixelsParameter;
			Pixels.Texture = LoadObject<UTexture>(nullptr, TEXT("/Engine/EngineResources/Black.Black"));
			Pixels.AutoSetSampleType();

			const FGraphValue Point = SurfaceGraph::PlanPoint(Graph);
			const FGraphValue Along = Point.Z() - PixelLines::FirstZ;
			const FVector2D WallMiddle = ScreenAtlas::Coordinates(ScreenAtlas::Faces()[0]).GetCenter();
			const TPair<FName, FGraphValue> Inputs[] = {
				{TEXT("Along"), Along},
				{TEXT("Line"), Point.X() / PixelLines::LineSpacing + (PixelLineCount - 1) / 2.0},
				{TEXT("Footprint"), CyclesPerPixel(Graph, Along)},
				{TEXT("Pixels"), FGraphValue{.Graph = &Graph, .Expression = &Pixels}},
				{TEXT("Screens"), Graph.TextureObject(*Screens.GetValue())},
				{TEXT("WallMiddle"), Graph.Append(Graph.Constant(WallMiddle.X), Graph.Constant(WallMiddle.Y))},
			};
			const FGraphValue Light = Graph.Custom(TEXT("PixelLineLight"), CMOT_Float3, TEXT("return StagePixelLineLight(Along, int(round(Line)), Footprint, Pixels, Screens, ScreensSampler, WallMiddle);"), Inputs, {TEXT("StagePixelLine.ush")});

			Graph.Connect(MP_BaseColor, Graph.Colour(TEXT("BaseColor"), FLinearColor(0.42f, 0.42f, 0.42f)));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Scalar(TEXT("Roughness"), 0.4f));
			Graph.Connect(MP_EmissiveColor, Light * Graph.Scalar(TEXT("Nits"), PixelLines::FullNits));

			return MakeValue();
		}

		/**
		 * The exit signs: the escape pictogram and its arrow in white on green, lit from inside at one level whatever
		 * the show does.
		 */
		TValueOrError<void, FString> BuildExitSign(FGeneratorContext& Context, FMaterialGraph& Graph)
		{
			const TCHAR* const Names[] = {SurfaceTextures::ExitSignFace};
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, Names);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const FGraphValue White = Graph.Texture(TEXT("Face"), *Found.GetValue()[0], SAMPLERTYPE_LinearGrayscale, Graph.TextureCoordinate(SurfaceGraph::MetresChannel)).Channel(TextureChannel::Red);
			// The safety green of ISO 3864 (sRGB 0, 132, 80) as light of one nit.
			const FGraphValue Green = Graph.Colour(TEXT("Green"), FLinearColor(0.0f, 1.351f, 0.469f)) * Graph.Scalar(TEXT("GreenNits"), ScreenLuminance::ExitSignGreen);
			const FGraphValue Lit = Graph.Constant(FLinearColor::White) * Graph.Scalar(TEXT("WhiteNits"), ScreenLuminance::ExitSignWhite);

			ConnectFace(Graph, 0.25f);
			Graph.Connect(MP_EmissiveColor, Graph.Lerp(Green, Lit, White));

			return MakeValue();
		}

		/**
		 * A light source drawn as a screen.
		 */
		struct FScreen
		{
			/**
			 * Its material's name, one of `StageAssets`.
			 */
			const TCHAR* Name;

			/**
			 * Builds the material's graph, failing with the reason.
			 */
			TFunction<TValueOrError<void, FString>(FMaterialGraph&)> Build;
		};
	}

	TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written)
	{
		const FScreen Screens[] = {
			{StageAssets::LedMaterial,
				[&Context](FMaterialGraph& Graph) {
			return BuildLed(Context, Graph);
		}},
			{StageAssets::EdgeLightMaterial,
				[](FMaterialGraph& Graph) {
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Point"), SurfaceGraph::PlanPoint(Graph)}};
			return BuildContentScreen(Graph, TEXT("StageEdgeLight"), Inputs, ScreenLuminance::EdgeLight);
		}},
			{StageAssets::SpineLedMaterial,
				[](FMaterialGraph& Graph) {
			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Point"), SurfaceGraph::PlanPoint(Graph)}};
			return BuildContentScreen(Graph, TEXT("StageSpineLed"), Inputs, ScreenLuminance::SpineLed);
		}},
			{StageAssets::CanopyMaterial, &BuildCanopy},
			{StageAssets::StripMaterial, &BuildStrip},
			{StageAssets::StrobeFaceMaterial, &BuildStrobeFace},
			{StageAssets::PixelTubeFaceMaterial,
				[&Context](FMaterialGraph& Graph) {
			return BuildPixelTubeFace(Context, Graph);
		}},
			{StageAssets::ExitSignMaterial,
				[&Context](FMaterialGraph& Graph) {
			return BuildExitSign(Context, Graph);
		}},
		};

		for (const FScreen& Screen : Screens)
		{
			TValueOrError<UMaterial*, FString> Material = MaterialAssetWriter::WriteGraphMaterial(Context, Screen.Name, ScreenSettings(), Screen.Build);

			if (Material.HasError())
			{
				return MakeError(Material.StealError());
			}

			Written.Add(Material.GetValue());
		}

		return MakeValue();
	}
}
