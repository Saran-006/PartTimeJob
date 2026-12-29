param(
    [string]$Region = "eu-north-1",
    [string]$AccountId = "160198386750",
    [string]$Prefix = "parttimejob",
    [string]$Tag = "latest",
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$registry = "$AccountId.dkr.ecr.$Region.amazonaws.com"
$services = @(
    "auth-service",
    "chat-service",
    "market-service",
    "payment-service",
    "frontend"
)

if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
    throw "AWS CLI is not installed. Install AWS CLI v2 and run 'aws configure' first."
}

docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "Docker Desktop is not running. Start Docker Desktop and retry."
}

if (-not $SkipBuild) {
    Write-Host "Building all 5 images locally with tag '$Tag'..."
    & (Join-Path $PSScriptRoot "build-images.ps1") -Tag $Tag
    if ($LASTEXITCODE -ne 0) {
        throw "Local image build failed."
    }
}

Write-Host "Logging in to Amazon ECR ($registry)..."
$password = aws ecr get-login-password --region $Region
if ($LASTEXITCODE -ne 0 -or -not $password) {
    throw "Failed to get ECR login password. Check 'aws configure' / AWS credentials."
}
$password | docker login --username AWS --password-stdin $registry
if ($LASTEXITCODE -ne 0) {
    throw "Docker login to ECR failed."
}

foreach ($service in $services) {
    $localImage = "parttimejob/${service}:$Tag"
    $remoteTag = "$registry/$Prefix/${service}:$Tag"
    $remoteLatest = "$registry/$Prefix/${service}:latest"

    Write-Host "Tagging and pushing $remoteTag"
    docker tag $localImage $remoteTag
    if ($LASTEXITCODE -ne 0) { throw "Failed to tag $remoteTag" }

    docker push $remoteTag
    if ($LASTEXITCODE -ne 0) { throw "Failed to push $remoteTag" }

    if ($Tag -ne "latest") {
        docker tag $localImage $remoteLatest
        if ($LASTEXITCODE -ne 0) { throw "Failed to tag $remoteLatest" }

        docker push $remoteLatest
        if ($LASTEXITCODE -ne 0) { throw "Failed to push $remoteLatest" }
    }
}

Write-Host "All 5 images pushed successfully to $registry/$Prefix/*"
