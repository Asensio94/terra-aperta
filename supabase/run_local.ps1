<#
.SYNOPSIS
    First real run of the second engine (PostgreSQL/PostGIS + Supabase Auth + Storage) on a local Supabase stack.

.DESCRIPTION
    Runs, in this order and from the root of the candidate:

        npx supabase start      the local stack (Docker); applies the five migrations and the seed
        npx supabase db reset   the same from scratch, so a stack left over from another day does not count
        npx supabase test db    pgTAP: supabase/tests/*.test.sql
        npx supabase status     the address and the two keys of the local stack, kept in memory only
        node tests/fin_de_semana.mjs supabase
        npx supabase stop       always, whatever happened before

    Nothing is installed globally: the CLI comes through npx (npm's cache) and the services are Docker images. The
    first run downloads both. Docker must be running; this script does not start, repair or install it.

    The output of every step is kept in informe/supabase-ejecucion/<date-time>/NN-step.log, with a summary in
    resumen.txt. Keys are never written: the logs are filtered, and the keys of the local stack live only in the
    environment of this process while the runner needs them.

    Windows PowerShell 5.1. From the root of the candidate:

        powershell -NoProfile -ExecutionPolicy Bypass -File supabase\run_local.ps1

    Exit code: 0 everything passed and nothing is pending; 1 a step failed; 2 Docker or Node is not available (nothing
    was started); 3 no failure, but the runner left checks pending (the engine is still not accredited).

.PARAMETER CliVersion
    Version of the supabase package to ask npx for (for instance 2.20.0). Empty: the latest one.

.PARAMETER NoBackup
    Stop the stack with --no-backup, which also deletes its local data volumes.
#>
[CmdletBinding()]
param(
    [string]$CliVersion = '',
    [switch]$NoBackup
)

Set-StrictMode -Version 2
# 'Stop' would turn the first line a native program writes to stderr into a terminating error (Windows PowerShell 5.1).
$ErrorActionPreference = 'Continue'

$Root = Split-Path -Parent $PSScriptRoot
$Npx = 'npx.cmd'                      # not npx.ps1: that one needs an execution policy that allows scripts
$Package = 'supabase'
if ($CliVersion -ne '') { $Package = 'supabase@' + $CliVersion }

$Stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$OutDir = Join-Path (Join-Path (Join-Path $Root 'informe') 'supabase-ejecucion') $Stamp
$Summary = Join-Path $OutDir 'resumen.txt'
$Steps = New-Object System.Collections.ArrayList
$KeyNames = @('SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY')

function Protect-Line {
    # Keys never reach a log or the screen: tokens shaped like a JWT, Supabase API keys, and any long value on a line
    # that speaks of a key or a secret (supabase start and status print the keys of the local stack).
    param([string]$Line)
    $out = $Line -replace 'eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}', '<clave omitida>'
    $out = $out -replace 'sb_(secret|publishable)_[A-Za-z0-9_-]+', '<clave omitida>'
    if ($out -match '(?i)secret|key|password') {
        $out = $out -replace '[A-Za-z0-9+/=_-]{32,}', '<valor omitido>'
    }
    return $out
}

function Write-Log {
    param([string]$Path, [string]$Line)
    Add-Content -LiteralPath $Path -Value $Line -Encoding UTF8
}

function Add-StepResult {
    param([string]$Name, [string]$Command, [int]$Code, [datetime]$Started, [string]$Note)
    $seconds = [int]((Get-Date) - $Started).TotalSeconds
    $state = 'CORRECTO'
    if ($Code -ne 0) { $state = 'FALLO' }
    [void]$Steps.Add([pscustomobject]@{ Name = $Name; Command = $Command; Code = $Code; Seconds = $seconds; State = $state; Note = $Note })
    Write-Host ('--- {0}: {1} (salida {2}, {3} s) {4}' -f $Name, $state, $Code, $seconds, $Note)
}

function Invoke-Step {
    # Runs one native command, shows its output and keeps it in <OutDir>\<Name>.log. Returns the exit code.
    param([string]$Name, [string]$Exe, [string[]]$Arguments)
    $log = Join-Path $OutDir ($Name + '.log')
    $shown = $Exe + ' ' + ($Arguments -join ' ')
    $started = Get-Date
    Write-Host ''
    Write-Host ('=== {0}: {1}' -f $Name, $shown)
    Write-Log $log ('# {0}' -f $shown)
    Write-Log $log ('# inicio: {0}' -f $started.ToString('s'))
    $code = -1
    try {
        & $Exe @Arguments 2>&1 | ForEach-Object {
            $line = Protect-Line ([string]$_)
            Write-Host $line
            Write-Log $log $line
        }
        $code = $LASTEXITCODE
        if ($null -eq $code) { $code = -1 }
    } catch {
        $message = 'no se pudo ejecutar: ' + $_.Exception.Message
        Write-Host $message
        Write-Log $log $message
        $code = -1
    }
    Write-Log $log ('# fin: {0} - codigo de salida {1}' -f (Get-Date).ToString('s'), $code)
    Add-StepResult $Name $shown $code $started ''
    return $code
}

function Read-StackEnvironment {
    # The address and the two keys of the local stack, as a table name -> value. Never logged, never written.
    param([string[]]$Arguments)
    $table = @{}
    $lines = & $Npx @Arguments 2>$null
    if ($LASTEXITCODE -ne 0 -or $null -eq $lines) { return $table }
    foreach ($line in $lines) {
        if ([string]$line -match '^\s*([A-Za-z0-9_]+)\s*=\s*"?([^"]*)"?\s*$') { $table[$Matches[1]] = $Matches[2] }
    }
    return $table
}

$exitCode = 1
$stackTouched = $false
$savedEnv = @{}
foreach ($name in ($KeyNames + 'SUPABASE_SCANNER_BUFFER_SIZE')) { $savedEnv[$name] = [Environment]::GetEnvironmentVariable($name, 'Process') }
$savedEncoding = [Console]::OutputEncoding

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
Push-Location $Root
try {
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8

    # The seed carries one geometry of about 250 KiB in a single statement, and the CLI reads SQL statement by statement
    # with a buffer of 256 KiB unless this variable says otherwise (supabase/generate.py keeps every statement under
    # that size; this is the margin for the day a geometry grows).
    $env:SUPABASE_SCANNER_BUFFER_SIZE = '5mb'

    # Step 0. What is installed. Without a running Docker engine or without Node nothing else is attempted.
    $docker = Invoke-Step '00-docker' 'docker' @('info', '--format', '{{.ServerVersion}}')
    $node = Invoke-Step '00-node' 'node' @('--version')
    if ($docker -ne 0 -or $node -ne 0) {
        Write-Host ''
        Write-Host 'El motor de Docker no responde o falta Node: no se ha arrancado nada. Vea 00-docker.log y 00-node.log.'
        $exitCode = 2
    } else {
        [void](Invoke-Step '00-cli' $Npx @('--yes', $Package, '--version'))

        $stackTouched = $true
        $start = Invoke-Step '01-start' $Npx @('--yes', $Package, 'start')
        $reset = -1
        $pgtap = -1
        $weekend = -1
        $pending = 0
        if ($start -eq 0) {
            $reset = Invoke-Step '02-db-reset' $Npx @('--yes', $Package, 'db', 'reset')
        }
        if ($reset -eq 0) {
            $pgtap = Invoke-Step '03-test-db' $Npx @('--yes', $Package, 'test', 'db')

            # Step 4. Address and keys, in memory. Only the names found are written down.
            $started = Get-Date
            $statusLog = Join-Path $OutDir '04-status.log'
            $table = Read-StackEnvironment @('--yes', $Package, 'status', '-o', 'env',
                                             '--override-name', 'api.url=SUPABASE_URL',
                                             '--override-name', 'auth.anon_key=SUPABASE_ANON_KEY',
                                             '--override-name', 'auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY')
            if (-not $table.ContainsKey('SUPABASE_URL')) {
                $plain = Read-StackEnvironment @('--yes', $Package, 'status', '-o', 'env')
                if ($plain.ContainsKey('API_URL')) { $table['SUPABASE_URL'] = $plain['API_URL'] }
                if ($plain.ContainsKey('ANON_KEY')) { $table['SUPABASE_ANON_KEY'] = $plain['ANON_KEY'] }
                if ($plain.ContainsKey('SERVICE_ROLE_KEY')) { $table['SUPABASE_SERVICE_ROLE_KEY'] = $plain['SERVICE_ROLE_KEY'] }
            }
            $missing = @($KeyNames | Where-Object { -not $table.ContainsKey($_) -or [string]$table[$_] -eq '' })
            Write-Log $statusLog '# npx supabase status -o env (los valores no se guardan)'
            foreach ($name in $KeyNames) {
                $found = 'ausente'
                if ($missing -notcontains $name) { $found = 'presente' }
                Write-Log $statusLog ('{0}: {1}' -f $name, $found)
            }
            if ($table.ContainsKey('SUPABASE_URL')) { Write-Log $statusLog ('direccion: {0}' -f $table['SUPABASE_URL']) }
            $statusCode = $missing.Count
            Add-StepResult '04-status' 'npx supabase status -o env' $statusCode $started ''

            if ($statusCode -eq 0) {
                foreach ($name in $KeyNames) { [Environment]::SetEnvironmentVariable($name, [string]$table[$name], 'Process') }
                $weekend = Invoke-Step '05-fin-de-semana' 'node' @('tests/fin_de_semana.mjs', 'supabase')
                # The runner answers 0 when it could not start («pendiente»): its result file says what really happened.
                $resultFile = Join-Path (Join-Path $Root 'tests') 'resultado-fin-de-semana-supabase.json'
                if (Test-Path -LiteralPath $resultFile) {
                    Copy-Item -LiteralPath $resultFile -Destination (Join-Path $OutDir '05-resultado-fin-de-semana-supabase.json') -Force
                    try {
                        $result = Get-Content -LiteralPath $resultFile -Raw -Encoding UTF8 | ConvertFrom-Json
                        $pending = [int]$result.pendientes
                        if ($result.estado -ne 'ejecutada') { $weekend = 1 }
                        if ([int]$result.fallidas -gt 0) { $weekend = 1 }
                        Write-Host ('Fin de semana: estado {0}; {1} superadas, {2} fallidas, {3} pendientes' -f $result.estado, $result.superadas, $result.fallidas, $result.pendientes)
                    } catch {
                        Write-Host 'No se pudo leer el resultado del fin de semana.'
                        $weekend = 1
                    }
                } else {
                    $weekend = 1
                }
            }
        }

        if ($start -eq 0 -and $reset -eq 0 -and $pgtap -eq 0 -and $weekend -eq 0) {
            if ($pending -gt 0) { $exitCode = 3 } else { $exitCode = 0 }
        } else {
            $exitCode = 1
        }
    }
} finally {
    # Always: the keys leave the environment and the stack stops, even after an error or Ctrl+C.
    foreach ($name in $KeyNames) { [Environment]::SetEnvironmentVariable($name, $savedEnv[$name], 'Process') }
    if ($stackTouched) {
        $stopArguments = @('--yes', $Package, 'stop')
        if ($NoBackup) { $stopArguments += '--no-backup' }
        [void](Invoke-Step '06-stop' $Npx $stopArguments)
    }
    [Environment]::SetEnvironmentVariable('SUPABASE_SCANNER_BUFFER_SIZE', $savedEnv['SUPABASE_SCANNER_BUFFER_SIZE'], 'Process')

    $verdict = 'FALLO: al menos un paso no pasó. El motor sigue sin acreditar.'
    if ($exitCode -eq 0) { $verdict = 'CORRECTO: migraciones, semilla, pgTAP y fin de semana pasaron en la pila local.' }
    if ($exitCode -eq 2) { $verdict = 'NO EJECUTADO: Docker o Node no están disponibles. No se arrancó nada.' }
    if ($exitCode -eq 3) { $verdict = 'INCOMPLETO: ningún fallo, pero el fin de semana deja comprobaciones pendientes. El motor sigue sin acreditar del todo.' }
    Write-Log $Summary ('Ejecución local del segundo motor - {0}' -f $Stamp)
    Write-Log $Summary $verdict
    Write-Log $Summary ''
    foreach ($step in $Steps) {
        Write-Log $Summary ('{0,-18} {1,-9} salida {2,-4} {3,5} s   {4}' -f $step.Name, $step.State, $step.Code, $step.Seconds, $step.Command)
    }
    Write-Log $Summary ''
    Write-Log $Summary 'Los pasos que faltan en esta lista no se intentaron porque dependían de uno anterior que falló.'
    Write-Host ''
    Write-Host $verdict
    Write-Host ('Salida por pasos: {0}' -f $OutDir)

    [Console]::OutputEncoding = $savedEncoding
    Pop-Location
}
exit $exitCode
