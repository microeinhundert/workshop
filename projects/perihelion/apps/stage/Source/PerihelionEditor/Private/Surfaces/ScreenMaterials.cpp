#include "Materials/Material.h"

#include "Kernel/GeneratorContext.h"
#include "Kernel/MaterialAssetWriter.h"
#include "ShowParameters.h"
#include "StageAssets.h"
#include "Surfaces/MaterialSets.h"
#include "Surfaces/ScreenLuminance.h"
#include "Surfaces/SurfaceGraph.h"
#include "Surfaces/SurfaceTextures.h"

namespace Perihelion::ScreenMaterials
{
	namespace
	{
		/** A kind of LED panel on the canvas: its pixel pitch and its panel's size across and up, metres. */
		struct FCanvasPanel
		{
			double Pitch;
			double PanelAcross;
			double PanelUp;
		};

		/** The wall's, the wings', the rail's and the booth's panels: touring 2.84 mm black-face panels, 500 mm square, 176 pixels a side (`ScreenLuminance::LedWall`'s product class). */
		constexpr FCanvasPanel TouringPanel = {.Pitch = 0.00284, .PanelAcross = 0.5, .PanelUp = 0.5};

		/**
		 * The battens' ribbons: open-frame LED mesh for flown ribbons, 8 mm pitch in 500 by 1,000 mm tiles (the class of ROE Visual's Vanish V8T), its strips of diodes on a black frame. Its
		 * processor is calibrated to the wall's white, as a canvas of mixed panels is, so the picture keeps its level across them.
		 */
		constexpr FCanvasPanel RibbonPanel = {.Pitch = 0.008, .PanelAcross = 0.5, .PanelUp = 1.0};

		/** How far apart the wall's panels may be calibrated, as a share of their light: a freshly calibrated touring wall's 3%. */
		constexpr double PanelCalibrationSpread = 0.03;

		/** The share of a canopy dot's pitch its 30 mm dome covers at six dots a metre: π (0.015 / 0.1667)². */
		constexpr double CanopyDotFill = 0.0254;

		/** The canopy's dots a metre. */
		constexpr double CanopyDotsPerMetre = 6.0;

		/** The settings of a screen: opaque and lit, so its face catches the stage's light, its content emitted on top; its meshes are not Nanite. */
		FMaterialSettings ScreenSettings()
		{
			return {.Usages = {MATUSAGE_InstancedStaticMeshes}};
		}

		/** The black face of a fixture's diffuser or a screen's mask when it is dark. */
		void ConnectFace(FMaterialGraph& Graph, const float Roughness)
		{
			Graph.Connect(MP_BaseColor, Graph.Colour(TEXT("BaseColor"), FLinearColor(ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo)));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Scalar(TEXT("Roughness"), Roughness));
		}

		/** A light source whose content one function of `StageScreens.ush` computes from the given inputs, emitted at `Nits` on a black face. */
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

		/** How many cycles of a pattern one pixel spans, from the screen derivatives of the pattern's coordinates. */
		FGraphValue CyclesPerPixel(FMaterialGraph& Graph, const FGraphValue& Coordinates)
		{
			return Graph.Max(Graph.Length(Graph.Ddx(Coordinates)), Graph.Length(Graph.Ddy(Coordinates)));
		}

		/**
		 * A panel of the LED canvas: the wall, its wings, the rail's and the booth's screens and the battens' ribbons are one picture, as a media server maps one image over every panel of a show.
		 * Each cell shows the picture at its place in the plan seen from the audience (across and up, metres: its position along the audience's axis left out), so the picture carries on from the
		 * wall onto a truss's panels and a panel that rises, falls or tilts moves its window with it; the stage supplies nothing but the panel's transform. The diodes and the panels' seams are
		 * laid on the mesh's own frame at the panel's own pitch, so they ride with it. Up close each diode shows its own colour on the black mask; as the pixel grows past the pitch the diodes
		 * fade to their mean. The light falls off and shifts colour off the panel's axis, each panel is calibrated a little apart, and the desk's master sets the level of the whole canvas
		 * (`ShowParameters::WallLevel`).
		 */
		TValueOrError<void, FString> BuildCanvasPanel(FGeneratorContext& Context, FMaterialGraph& Graph, const FCanvasPanel& Kind)
		{
			const TCHAR* const Names[] = {SurfaceTextures::Turbulence, SurfaceTextures::LedDiode, SurfaceTextures::LedModule};
			TValueOrError<TArray<UTexture*>, FString> Found = SurfaceGraph::FindTextures(Context, Names);

			if (Found.HasError())
			{
				return MakeError(Found.StealError());
			}

			const TArray<UTexture*>& Textures = Found.GetValue();

			// The face of the panel in metres, across and down, in the mesh's own frame: its y across and its z up, as the plan's screens stand.
			const FGraphValue Local = Graph.LocalPosition();
			const FGraphValue Face = Graph.Append(Local.Y(), -Local.Z()) * 0.01;
			const FGraphValue DiodeCoordinates = Face / Kind.Pitch;
			const FGraphValue Unresolved = Graph.SmoothStep(0.4, 1.0, CyclesPerPixel(Graph, DiodeCoordinates));

			// Where the diode under the pixel sits, or the pixel itself once the diodes are finer than it, so the content never steps finer than the pixel can hold.
			const FGraphValue DiodeCentre = (Graph.Floor(DiodeCoordinates) + 0.5) * Kind.Pitch;
			const FGraphValue Shift = (Graph.Lerp(DiodeCentre, Face, Unresolved) - Face) * 100.0;
			const FGraphValue SampleWorld = Graph.WorldPosition() + Graph.InstanceToWorld(Graph.Append(Graph.Constant(0.0), Graph.Append(Shift.X(), -Shift.Y())));
			const FGraphValue Point = Graph.Mask(SampleWorld, false, true, true) * 0.01;

			const TPair<FName, FGraphValue> Inputs[] = {{TEXT("Point"), Point}, {TEXT("PixelPoint"), SurfaceGraph::PlanFacingAudience(Graph)}, {TEXT("Turbulence"), Graph.TextureObject(*Textures[0])}};
			const FGraphValue Content = Graph.Custom(TEXT("LedContent"), CMOT_Float3, TEXT("return StageLedContent(Point, PixelPoint, Turbulence, TurbulenceSampler, Show);"), Inputs, {TEXT("StageLed.ush")});

			// The processor clips each channel at the canvas's full white, the wall's, whatever the panel; the desk's master scales it.
			const FGraphValue Signal = Graph.Saturate(Content) * Graph.ShowScalar(ShowParameters::WallLevel) * Graph.Scalar(TEXT("Nits"), ScreenLuminance::LedWall);

			const FGraphValue Diode = Graph.Texture(TEXT("Diode"), *Textures[1], SAMPLERTYPE_LinearGrayscale, DiodeCoordinates).Channel(TextureChannel::Red);
			const FGraphValue Panel = Face / Graph.Constant(FVector2D(Kind.PanelAcross, Kind.PanelUp));
			const FGraphValue Seams = Graph.Texture(TEXT("Module"), *Textures[2], SAMPLERTYPE_LinearGrayscale, Panel).Channel(TextureChannel::Red);
			const FGraphValue Diodes = Graph.Lerp(Diode / SurfaceTextures::LedDiodeFill(), Graph.Constant(1.0), Unresolved);

			const TPair<FName, FGraphValue> PanelInputs[] = {{TEXT("Panel"), Graph.Floor(Panel)}};
			const FGraphValue Calibration = 1.0 + (Graph.Custom(TEXT("PanelCalibration"), CMOT_Float1, TEXT("return PerihelionHash(Panel);"), PanelInputs, {}) - 0.5) * PanelCalibrationSpread;

			// An SMD diode keeps half its light 80 degrees off its axis, its red falling first.
			const FGraphValue Facing = Graph.Saturate(Graph.Dot(Graph.CameraVector(), Graph.VertexNormal()));
			const FGraphValue OffAxis = Graph.Power(Graph.Max(Facing, Graph.Constant(0.001)), 0.4);
			const FGraphValue Tint = Graph.Lerp(Graph.Constant(FLinearColor::White), Graph.Colour(TEXT("OffAxisTint"), FLinearColor(0.88f, 1.0f, 1.02f)), Graph.Power(1.0 - Facing, 2.0));

			Graph.Connect(MP_EmissiveColor, Signal * Diodes * Seams * Calibration * OffAxis * Tint);

			// Dark, the wall shows its black louvred mask and the glossy black packages of its diodes, and the seams between its panels.
			const FGraphValue Mask = Graph.Colour(TEXT("BaseColor"), FLinearColor(ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo, ScreenLuminance::BlackFaceAlbedo));
			const FGraphValue Packages = Graph.Colour(TEXT("PackageColor"), FLinearColor(0.05f, 0.05f, 0.05f));
			Graph.Connect(MP_BaseColor, Graph.Lerp(Mask, Packages, Diode) * Graph.Lerp(Graph.Constant(0.3), Graph.Constant(1.0), Seams));
			Graph.Connect(MP_Metallic, Graph.Scalar(TEXT("Metallic"), 0.0f));
			Graph.Connect(MP_Roughness, Graph.Lerp(Graph.Scalar(TEXT("Roughness"), 0.7f), Graph.Scalar(TEXT("PackageRoughness"), 0.25f), Diode));

			return MakeValue();
		}

		/** The canopy over the hall: diffused pixel dots, six a metre in the plan's across and toward, lit at the act's canopy level and fading to their mean where they are finer than the pixel. */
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

		/** The LED strips: the act's two colours mixed, pumping with the kick. */
		TValueOrError<void, FString> BuildStrip(FMaterialGraph& Graph)
		{
			const FGraphValue Mixed = Graph.ShowColour(ShowParameters::Primary) * 0.32 + Graph.ShowColour(ShowParameters::Secondary) * 0.23;
			const FGraphValue Pump = Graph.ShowScalar(ShowParameters::Pulse) + 0.35;

			ConnectFace(Graph, 0.35f);
			Graph.Connect(MP_EmissiveColor, Mixed * Pump * Graph.Scalar(TEXT("Nits"), ScreenLuminance::Strip));

			return MakeValue();
		}

		/** A screen material's name and the function that builds it. */
		struct FScreen
		{
			const TCHAR* Name;
			TFunction<TValueOrError<void, FString>(FMaterialGraph&)> Build;
		};
	}

	TValueOrError<void, FString> Write(FGeneratorContext& Context, FWrittenMaterials& Written)
	{
		const FScreen Screens[] = {
			{StageAssets::LedMaterial,
				[&Context](FMaterialGraph& Graph) {
			return BuildCanvasPanel(Context, Graph, TouringPanel);
		}},
			{StageAssets::RibbonMaterial,
				[&Context](FMaterialGraph& Graph) {
			return BuildCanvasPanel(Context, Graph, RibbonPanel);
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
