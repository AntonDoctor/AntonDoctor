using UnrealBuildTool;

public class Jawbreak : ModuleRules
{
	public Jawbreak(ReadOnlyTargetRules Target) : base(Target)
	{
		PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
		bUseUnity = false; // the files in Core are plain C++ and stand on their own
		PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "InputCore", "Slate", "SlateCore", "ProceduralMeshComponent" });
		PrivateIncludePaths.Add(ModuleDirectory);
	}
}
