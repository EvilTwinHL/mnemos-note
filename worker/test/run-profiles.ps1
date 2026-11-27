# Повна перевірка профілів на локальній базі: стара схема → міграція 001 → тести на сервері з «підробленим Google».
# Запуск з кореня проєкту: powershell -File worker/test/run-profiles.ps1
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
Set-Location $root
$state = Join-Path $env:TEMP 'mynote-profiles-test'
if (Test-Path $state) { Remove-Item $state -Recurse -Force }
New-Item -ItemType Directory $state | Out-Null

# Стара схема (до профілів) і трохи старих даних
$old = @'
CREATE TABLE notes (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, server_ts INTEGER NOT NULL);
CREATE INDEX notes_server_ts ON notes (server_ts);
CREATE TABLE collections (id TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL, server_ts INTEGER NOT NULL);
CREATE INDEX collections_server_ts ON collections (server_ts);
CREATE TABLE tombstones (id TEXT PRIMARY KEY, kind TEXT NOT NULL, at INTEGER NOT NULL, server_ts INTEGER NOT NULL);
CREATE INDEX tombstones_server_ts ON tombstones (server_ts);
CREATE TABLE devices (id TEXT PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, name TEXT NOT NULL, created INTEGER NOT NULL, last_seen INTEGER NOT NULL);
CREATE TABLE pair_codes (code TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE TABLE device_requests (code_hash TEXT PRIMARY KEY, user_code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL, token TEXT);
CREATE TABLE rate_limits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, reset INTEGER NOT NULL);
CREATE TABLE note_versions (id INTEGER PRIMARY KEY AUTOINCREMENT, note_id TEXT NOT NULL, saved INTEGER NOT NULL, title TEXT NOT NULL, len INTEGER NOT NULL, preview TEXT NOT NULL, text TEXT NOT NULL);
CREATE INDEX note_versions_note ON note_versions (note_id, saved);
CREATE TABLE files (id TEXT PRIMARY KEY, mime TEXT NOT NULL, size INTEGER NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL);
CREATE TABLE shares (token TEXT PRIMARY KEY, note_id TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER);
CREATE INDEX shares_note ON shares (note_id);
'@
$hash = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes('old-device-token'))).Replace('-', '').ToLower()
$seed = @"
INSERT INTO notes (id, data, updated, server_ts) VALUES ('legacy-note-1', '{"id":"legacy-note-1","title":"Стара","text":"old","created":1,"updated":1000,"collectionId":"inbox"}', 1000, 1000);
INSERT INTO collections (id, data, updated, server_ts) VALUES ('inbox', '{"id":"inbox","name":"Без теки","parentId":null,"created":1,"updated":1000}', 1000, 1000);
INSERT INTO devices (id, token_hash, name, created, last_seen) VALUES ('old-dev', '$hash', 'Старий пристрій', 1, 1);
"@
Set-Content (Join-Path $state 'old.sql') $old -Encoding UTF8
Set-Content (Join-Path $state 'seed.sql') $seed -Encoding UTF8
$cfg = 'worker/wrangler.jsonc'
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file (Join-Path $state 'old.sql') | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file (Join-Path $state 'seed.sql') | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file worker/migrations/001-profiles.sql | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file worker/migrations/002-push.sql | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file worker/migrations/003-e2e.sql | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file worker/migrations/004-share-files.sql | Out-Null
npx wrangler d1 execute mynote --local --persist-to $state --config $cfg --file worker/migrations/005-ai.sql | Out-Null
Write-Host 'Міграція застосована'

$server = Start-Process -FilePath npx.cmd -ArgumentList @('wrangler', 'dev', '--local', '--port', '8787', '--persist-to', $state, '--config', $cfg,
  '--var', 'SYNC_TOKEN:test-master', '--var', 'GOOGLE_CLIENT_ID:test-client', '--var', 'ALLOWED_EMAILS:owner@example.com', '--var', 'GOOGLE_JWKS_URL:http://localhost:8790/jwks') -PassThru -WindowStyle Hidden
try {
  for ($i = 0; $i -lt 60; $i++) { try { Invoke-WebRequest http://localhost:8787/health -UseBasicParsing | Out-Null; break } catch { Start-Sleep 1 } }
  node worker/test/profiles-test.mjs
  $code = $LASTEXITCODE
} finally {
  Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'wrangler|workerd' -and $_.CommandLine -match [regex]::Escape($state) } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}
exit $code
