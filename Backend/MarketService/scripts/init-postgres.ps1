param(
    [string]$PsqlPath = "D:\myapp\psql\bin\psql.exe",
    [string]$HostName = "127.0.0.1",
    [int]$Port = 5005,
    [string]$UserName = "postgres",
    [string]$Password = "psql123",
    [string]$DatabaseName = "market_db"
)

$ErrorActionPreference = "Stop"
$env:PGPASSWORD = $Password

if (-not (Test-Path $PsqlPath)) {
    throw "psql.exe was not found at $PsqlPath"
}

function Invoke-Sql {
    param([string]$Sql)

    & $PsqlPath `
        --host=$HostName `
        --port=$Port `
        --username=$UserName `
        --dbname=postgres `
        --set=ON_ERROR_STOP=1 `
        --command=$Sql

    if ($LASTEXITCODE -ne 0) {
        throw "PostgreSQL command failed"
    }
}

& $PsqlPath `
    --host=$HostName `
    --port=$Port `
    --username=$UserName `
    --dbname=postgres `
    --set=ON_ERROR_STOP=1 `
    --command="SELECT 1"

if ($LASTEXITCODE -ne 0) {
    throw "Could not connect to PostgreSQL"
}

$databaseExists = & $PsqlPath `
    --host=$HostName `
    --port=$Port `
    --username=$UserName `
    --dbname=postgres `
    --tuples-only `
    --no-align `
    --command="SELECT 1 FROM pg_database WHERE datname = '$DatabaseName'"

if ($databaseExists -ne "1") {
    Invoke-Sql "CREATE DATABASE $DatabaseName;"
    Write-Host "Created database '$DatabaseName'."
} else {
    Write-Host "Database '$DatabaseName' already exists."
}
