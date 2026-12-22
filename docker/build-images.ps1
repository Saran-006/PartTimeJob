param(
    [string]$Tag = "latest"
)

$ErrorActionPreference = "Stop"
$repositoryRoot = Split-Path -Parent $PSScriptRoot

$images = @(
    @{ Name = "auth-service"; Dockerfile = "Dockerfile.auth" },
    @{ Name = "chat-service"; Dockerfile = "Dockerfile.chat" },
    @{ Name = "market-service"; Dockerfile = "Dockerfile.market" },
    @{ Name = "payment-service"; Dockerfile = "Dockerfile.payment" },
    @{ Name = "frontend"; Dockerfile = "Dockerfile.frontend" }
)

docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) {
    throw "Docker daemon is unavailable. Start Docker Desktop and retry."
}

foreach ($image in $images) {
    $imageTag = "parttimejob/$($image.Name):$Tag"
    Write-Host "Building $imageTag"
    $dockerfilePath = Join-Path $PSScriptRoot $image.Dockerfile
    if ($image.Name -eq "frontend") {
        $frontendDirectory = Get-ChildItem -LiteralPath $repositoryRoot -Directory |
            Where-Object {
                $_.Name -ieq "frontend" -and
                (Test-Path -LiteralPath (Join-Path $_.FullName "package.json"))
            } |
            Select-Object -First 1
        if (-not $frontendDirectory) {
            throw "Could not find the frontend directory containing package.json."
        }
        docker build --tag $imageTag --file $dockerfilePath --build-arg "FRONTEND_DIR=$($frontendDirectory.Name)" $repositoryRoot
    } else {
        docker build --tag $imageTag --file $dockerfilePath $repositoryRoot
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Docker build failed for $imageTag"
    }
}
