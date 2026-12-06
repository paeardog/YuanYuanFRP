param(
    # `-File` mode rejects a repeated parameter name, so the directories come
    # in one value separated by `|` (not a legal character in Windows paths).
    [Parameter(Mandatory = $true)][string]$TargetPath,
    [switch]$Elevated
)

$ErrorActionPreference = 'Stop'

$paths = @($TargetPath -split '\|' | Where-Object { -not [string]::IsNullOrWhiteSpace($_) } | ForEach-Object { $_.Trim() })
if ($paths.Count -eq 0) { exit 2 }

# A per-user uninstall may need elevation to remove legacy exclusions.
$isAdmin = $false
try {
    $principal = New-Object Security.Principal.WindowsPrincipal([Security.Principal.WindowsIdentity]::GetCurrent())
    $isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
} catch {}

if (-not $Elevated -and -not $isAdmin) {
    # Re-launch the same script through UAC. Declining the prompt is not an
    # error for the caller: it only means the exclusions are left untouched.
    try {
        $powerShell = Join-Path $PSHOME 'powershell.exe'
        $arguments = @(
            '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
            '-File', ('"{0}"' -f $PSCommandPath),
            '-TargetPath', ('"{0}"' -f ($paths -join '|')),
            '-Elevated'
        )
        $process = Start-Process -FilePath $powerShell -ArgumentList $arguments -Verb RunAs -Wait -PassThru -WindowStyle Hidden
        exit $process.ExitCode
    } catch {
        exit 1
    }
}

foreach ($path in $paths) {
    try {
        Remove-MpPreference -ExclusionPath $path -ErrorAction Stop
    } catch {
        # A missing exclusion or unavailable Defender service does not block uninstall.
    }
}
exit 0
