# Smoke tests against a running stack (default: API on http://127.0.0.1:3000).
# Run after: docker compose up --build
# Usage: .\scripts\smoke-docker.ps1 [-ApiBase http://127.0.0.1:3000] [-ApiKey ""]

param(
  [string]$ApiBase = "http://127.0.0.1:3000",
  [string]$ApiKey = ""
)

$ErrorActionPreference = "Stop"
$base = $ApiBase.TrimEnd("/")

$headers = @{ "Content-Type" = "application/json" }
if ($ApiKey -ne "") { $headers["X-API-Key"] = $ApiKey }

Write-Host "GET $base/api/v1/health"
$h = Invoke-RestMethod -Uri "$base/api/v1/health" -Method Get
$h | ConvertTo-Json -Depth 5

Write-Host "`nGET $base/api/v1/health/model"
Invoke-RestMethod -Uri "$base/api/v1/health/model" -Method Get | ConvertTo-Json

$body = @{ task = "Love the new onboarding! Please add dark mode and keyboard shortcuts — high priority for our team." } | ConvertTo-Json

Write-Host "`nPOST $base/api/v1/task"
$r = Invoke-RestMethod -Uri "$base/api/v1/task" -Method Post -Headers $headers -Body $body
$r | ConvertTo-Json -Depth 5

$tid = $r.task_id
if (-not $tid) { throw "No task_id in response" }

Write-Host "`nGET $base/api/v1/tasks/$tid"
Invoke-RestMethod -Uri "$base/api/v1/tasks/$tid" -Method Get -Headers $headers | ConvertTo-Json -Depth 6

Write-Host "`nGET $base/api/v1/tasks/$tid/debug"
Invoke-RestMethod -Uri "$base/api/v1/tasks/$tid/debug" -Method Get -Headers $headers | ConvertTo-Json -Depth 8

Write-Host "`nGET $base/api/v1/feedback"
Invoke-RestMethod -Uri "$base/api/v1/feedback" -Method Get -Headers $headers | ConvertTo-Json -Depth 6

Write-Host "`nDone."
