# Requires PowerShell 7, .NET 10, and a disposable PostgreSQL instance.
$ErrorActionPreference = 'Stop'
if ([string]::IsNullOrWhiteSpace($env:WAREHOUSE_TEST_POSTGRES)) {
    throw 'Set WAREHOUSE_TEST_POSTGRES to a disposable PostgreSQL instance before collecting coverage.'
}

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$results = Join-Path $PSScriptRoot "TestResults/coverage-$([Guid]::NewGuid().ToString('N'))"
$output = Join-Path $repo 'docs/test-coverage'
Push-Location $repo
try {
    dotnet tool restore --configfile NuGet.Config
    if ($LASTEXITCODE -ne 0) { throw 'Tool restore failed.' }
    dotnet restore WarehouseRobotSimulator.sln --configfile NuGet.Config
    if ($LASTEXITCODE -ne 0) { throw 'Dependency restore failed.' }
    dotnet test WarehouseRobotSimulator.sln -c Debug --no-restore --collect 'XPlat Code Coverage' --results-directory $results --logger trx
    if ($LASTEXITCODE -ne 0) { throw 'Test run failed. Coverage reports were not replaced.' }

    $testLogs = @(Get-ChildItem -LiteralPath $results -Filter '*.trx' -Recurse)
    foreach ($log in $testLogs) {
        [xml] $run = Get-Content -LiteralPath $log.FullName -Raw
        $counters = $run.TestRun.ResultSummary.Counters
        if ([int] $counters.total -lt 1 -or [int] $counters.passed -ne [int] $counters.total) {
            throw "At least one test failed or was skipped in $($log.Name)."
        }
    }

    # VSTest also copies attachments into the TRX log folders. Read each
    # collector's original attachment from its GUID-named directory once.
    $coverage = @(Get-ChildItem -LiteralPath $results -Directory | Where-Object {
        $_.Name -match '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    } | ForEach-Object {
        Get-ChildItem -LiteralPath $_.FullName -Filter 'coverage.cobertura.xml' -File
    })
    if ($testLogs.Count -ne 2 -or $coverage.Count -ne 2) {
        throw 'Expected test and coverage results from both backend test projects.'
    }
    $inputs = $coverage.FullName -join ';'
    $complete = Join-Path $results 'complete'
    $handwritten = Join-Path $results 'handwritten'
    dotnet reportgenerator "-reports:$inputs" "-targetdir:$complete" '-reporttypes:Html;Cobertura;TextSummary'
    if ($LASTEXITCODE -ne 0) { throw 'Unfiltered report generation failed.' }
    $filters = '-filefilters:-*OpenApiXmlCommentSupport.generated.cs;-*.Designer.cs;-*WarehouseDbContextModelSnapshot.cs'
    dotnet reportgenerator "-reports:$inputs" "-targetdir:$handwritten" '-reporttypes:TextSummary' $filters
    if ($LASTEXITCODE -ne 0) { throw 'Handwritten summary generation failed.' }

    # Keep exported source paths portable without changing coverage counts.
    $xmlPath = Join-Path $complete 'Cobertura.xml'
    $report = [xml] (Get-Content -LiteralPath $xmlPath -Raw)
    foreach ($class in $report.SelectNodes('//class[@filename]')) {
        $filename = $class.GetAttribute('filename')
        if ([IO.Path]::IsPathRooted($filename)) {
            $class.SetAttribute('filename', [IO.Path]::GetRelativePath($repo, $filename).Replace('\', '/'))
        }
    }
    $sources = $report.SelectSingleNode('/coverage/sources')
    $sources.RemoveAll()
    $source = $report.CreateElement('source')
    $source.InnerText = '.'
    [void] $sources.AppendChild($source)
    $report.Save($xmlPath)

    $prefix = [Net.WebUtility]::HtmlEncode($repo + [IO.Path]::DirectorySeparatorChar)
    $anchorPrefix = $repo -replace '[^a-zA-Z0-9]', ''
    foreach ($page in Get-ChildItem -LiteralPath $complete -Filter '*.html') {
        $content = Get-Content -LiteralPath $page.FullName -Raw
        $content = $content.Replace($prefix, '').Replace($anchorPrefix, '')
        Set-Content -LiteralPath $page.FullName -Value $content -NoNewline -Encoding utf8
    }

    # Preserve the existing .htm entry point as an alias.
    Copy-Item -LiteralPath (Join-Path $complete 'index.html') -Destination (Join-Path $complete 'index.htm')
    New-Item -Path $output -ItemType Directory -Force | Out-Null
    Get-ChildItem -LiteralPath $complete -File | Copy-Item -Destination $output
    Copy-Item -LiteralPath (Join-Path $handwritten 'Summary.txt') -Destination (Join-Path $output 'Summary.Handwritten.txt')
    Write-Output "Coverage reports written to $output"
}
finally {
    Pop-Location
}
