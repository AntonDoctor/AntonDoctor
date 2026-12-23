#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "JawGame.generated.h"

class APlayerController;
class UAudioComponent;
class UCameraComponent;
class UDirectionalLightComponent;
class UExponentialHeightFogComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UProceduralMeshComponent;
class USkyAtmosphereComponent;
class USkyLightComponent;
class USoundWaveProcedural;
class UVolumetricCloudComponent;

UCLASS()
class AJawGameMode : public AGameModeBase
{
	GENERATED_BODY()

public:
	AJawGameMode();
	virtual void StartPlay() override;
};

/** Builds the whole scene in code and runs the game. The rules live in Core/JawSim. */
UCLASS()
class AJawWorld : public AActor
{
	GENERATED_BODY()

public:
	AJawWorld();
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
	virtual void Tick(float DeltaSeconds) override;

private:
	UPROPERTY() TObjectPtr<USceneComponent> Base;
	UPROPERTY() TObjectPtr<UCameraComponent> Camera;
	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY() TObjectPtr<USkyAtmosphereComponent> Atmosphere;
	UPROPERTY() TObjectPtr<USkyLightComponent> SkyLight;
	UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Haze;
	UPROPERTY() TObjectPtr<UVolumetricCloudComponent> Clouds;
	UPROPERTY() TObjectPtr<UAudioComponent> Speaker;
	UPROPERTY() TObjectPtr<USoundWaveProcedural> Stream;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> WaterMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SprayMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> SheetMat;
	UPROPERTY() TObjectPtr<UMaterialInstanceDynamic> LensMat;
	UPROPERTY() TArray<TObjectPtr<UMaterialInstanceDynamic>> SharkMats;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> WaveMesh;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> SprayMesh;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> SheetMesh;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> SurferParts;
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> Boards;     // one bite, two bites, whole
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> SharkParts; // body, throat, upper jaw, lower jaw for each shark
	UPROPERTY() TArray<TObjectPtr<UProceduralMeshComponent>> GullParts;  // two wings and a body for each gull
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> SpareBoard;
	UPROPERTY() TObjectPtr<UProceduralMeshComponent> SpareRing;

	TSharedPtr<struct FJawCore> Core;

	UProceduralMeshComponent* AddMesh(UMaterialInterface* Material, bool bShadow);
	UMaterialInstanceDynamic* LoadMaterial(const TCHAR* Name);
	void ReadInput(APlayerController& Player);
	void StartRide();
	void TogglePause();
	void FeedSound(float Seconds);
	void Show(float Seconds, APlayerController* Player);
	void ShowWater();
	void ShowSpray();
};
