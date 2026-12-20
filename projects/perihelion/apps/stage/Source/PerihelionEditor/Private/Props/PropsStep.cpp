#include "Engine/StaticMesh.h"
#include "HAL/PlatformTime.h"
#include "Logging/StructuredLog.h"
#include "UDynamicMesh.h"

#include "Kernel/GeneratorStep.h"
#include "PerihelionGenerateLog.h"
#include "Props/PropsMeshAsset.h"
#include "Props/PropsMeshes.h"

PERIHELION_GENERATOR_STEP(Props, Perihelion::StepOrder::Meshes)
{
	using namespace Perihelion;

	const double Start = FPlatformTime::Seconds();
	int32 Triangles = 0;

	for (const PropsMeshes::FPropsMesh& Mesh : PropsMeshes::Catalogue())
	{
		const double MeshStart = FPlatformTime::Seconds();
		const FPropsModel Model = Mesh.Model();
		const TValueOrError<UStaticMesh*, FString> Written = PropsMeshAsset::Write(Context, Mesh.Name, Model.Mesh(), Mesh.Slots, Mesh.Settings);

		if (Written.HasError())
		{
			return MakeError(Written.GetError());
		}

		const int32 MeshTriangles = Model.Mesh().GetTriangleCount();
		Triangles += MeshTriangles;
		UE_LOGFMT(LogPerihelionGenerate, Display, "Props: {Mesh} has {Triangles} triangles, modelled and written in {Seconds} s.", Mesh.Name, MeshTriangles, FString::Printf(TEXT("%.2f"), FPlatformTime::Seconds() - MeshStart));
	}

	UE_LOGFMT(LogPerihelionGenerate, Display, "Props: {Triangles} triangles in all, in {Seconds} s.", Triangles, FString::Printf(TEXT("%.2f"), FPlatformTime::Seconds() - Start));
	return MakeValue();
}
