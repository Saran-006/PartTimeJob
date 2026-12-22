param(
    [int]$Port = 8088
)

$docsPath = $PSScriptRoot
Write-Host "Swagger documentation: http://localhost:$Port/swagger-ui.html"

$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $requestPath = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath)
        if ($requestPath -eq '/') {
            $requestPath = '/swagger-ui.html'
        }

        $fileName = [System.IO.Path]::GetFileName($requestPath)
        $filePath = Join-Path $docsPath $fileName

        if ((Test-Path -LiteralPath $filePath -PathType Leaf)) {
            $bytes = [System.IO.File]::ReadAllBytes($filePath)
            if ($fileName -like '*.html') {
                $context.Response.ContentType = 'text/html; charset=utf-8'
            } elseif ($fileName -like '*.yaml') {
                $context.Response.ContentType = 'application/yaml; charset=utf-8'
            }
            $context.Response.StatusCode = 200
            $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
        } else {
            $context.Response.StatusCode = 404
        }
        $context.Response.Close()
    }
} finally {
    $listener.Stop()
}
