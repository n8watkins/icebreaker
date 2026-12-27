# Starts Icebreaker, watches how much memory it uses, and makes sure nothing is left behind.
# Everything it starts lives in one Windows "job". When this window goes away, Windows closes all of it.
param([switch]$Check, [int]$CheckSeconds = 0)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$app = $PSScriptRoot
$dataHome = if ($env:ICEBREAKER_HOME) { $env:ICEBREAKER_HOME } else { Join-Path $env:LOCALAPPDATA 'Icebreaker' }
New-Item -ItemType Directory -Force -Path $dataHome | Out-Null

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
public static class IceJob {
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int c, IntPtr i, uint l);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr j, int c, IntPtr i, uint l, IntPtr r);
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, int pid);
  [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool K32GetProcessMemoryInfo(IntPtr p, IntPtr c, uint l);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool GlobalMemoryStatusEx(IntPtr m);
  static IntPtr job = IntPtr.Zero;
  // Basic limits are 64 bytes on 64-bit Windows, the extended ones 144. The flags sit at byte 16.
  public static void Open() {
    job = CreateJobObject(IntPtr.Zero, null);
    if (job == IntPtr.Zero) throw new System.ComponentModel.Win32Exception();
    IntPtr b = Marshal.AllocHGlobal(144);
    try {
      for (int i = 0; i < 144; i++) Marshal.WriteByte(b, i, 0);
      Marshal.WriteInt32(b, 16, 0x2000);
      if (!SetInformationJobObject(job, 9, b, 144)) throw new System.ComponentModel.Win32Exception();
    } finally { Marshal.FreeHGlobal(b); }
    if (!AssignProcessToJobObject(job, Process.GetCurrentProcess().Handle)) throw new System.ComponentModel.Win32Exception();
  }
  public static int[] Members() {
    int size = 8 + 8 * 1024; IntPtr b = Marshal.AllocHGlobal(size);
    try {
      if (!QueryInformationJobObject(job, 3, b, (uint)size, IntPtr.Zero)) return new int[0];
      int n = Marshal.ReadInt32(b, 4); List<int> l = new List<int>();
      for (int i = 0; i < n; i++) l.Add((int)Marshal.ReadInt64(b, 8 + 8 * i));
      return l.ToArray();
    } finally { Marshal.FreeHGlobal(b); }
  }
  // The number Task Manager shows: memory only this program holds. Older Windows gives the slightly larger working set.
  public static long Memory(int pid) {
    IntPtr p = OpenProcess(0x1000, false, pid); if (p == IntPtr.Zero) return 0;
    IntPtr b = Marshal.AllocHGlobal(96);
    try {
      for (int i = 0; i < 96; i++) Marshal.WriteByte(b, i, 0);
      Marshal.WriteInt32(b, 0, 96); if (K32GetProcessMemoryInfo(p, b, 96)) return Marshal.ReadInt64(b, 80);
      Marshal.WriteInt32(b, 0, 80); if (K32GetProcessMemoryInfo(p, b, 80)) return Marshal.ReadInt64(b, 16);
      return 0;
    } finally { Marshal.FreeHGlobal(b); CloseHandle(p); }
  }
  public static long Free() {
    IntPtr b = Marshal.AllocHGlobal(64);
    try { Marshal.WriteInt32(b, 0, 64); return GlobalMemoryStatusEx(b) ? Marshal.ReadInt64(b, 16) : 0; } finally { Marshal.FreeHGlobal(b); }
  }
}
'@

function Get-Node {
  # Node.js, straight from nodejs.org, checked against its published fingerprint. It is not installed, only kept in our folder.
  $exe = Join-Path $dataHome 'node\node.exe'
  $want = 'f691be7921d1e32d13307f3ed4ef16958d2ea36b69586c5a51043cbd220ca825'
  if ((Test-Path $exe) -and (Get-FileHash $exe -Algorithm SHA256).Hash -eq $want) { return $exe }
  Write-Host 'Getting the small program that runs everything (90 MB)...'
  New-Item -ItemType Directory -Force -Path (Split-Path $exe) | Out-Null
  Invoke-WebRequest -UseBasicParsing -Uri 'https://nodejs.org/dist/v22.24.0/win-x64/node.exe' -OutFile "$exe.new"
  if ((Get-FileHash "$exe.new" -Algorithm SHA256).Hash -ne $want) { Remove-Item "$exe.new"; throw 'That download was damaged. Start again.' }
  Move-Item -Force "$exe.new" $exe
  return $exe
}

function Get-Browser {
  $roots = @($env:ProgramFiles, ${env:ProgramFiles(x86)}, $env:LOCALAPPDATA) | Where-Object { $_ }
  foreach ($rel in 'Google\Chrome\Application\chrome.exe', 'Microsoft\Edge\Application\msedge.exe') {
    foreach ($r in $roots) { $f = Join-Path $r $rel; if (Test-Path $f) { return $f } }
  }
  throw 'Google Chrome was not found. Install it and start again.'
}

function Get-CardMemory([int[]]$ids) {
  # What our programs hold on the graphics card, and what the card borrowed from normal memory. Nothing back means it could not be read.
  try {
    $c = @((Get-Counter -Counter '\GPU Process Memory(*)\Dedicated Usage', '\GPU Process Memory(*)\Shared Usage' -ErrorAction SilentlyContinue).CounterSamples | Where-Object { $_ -and $_.Status -eq 0 })
    if (-not $c.Count) { return $null }
    $d = 0; $s = 0
    foreach ($x in $c) { if ($x.InstanceName -match '^pid_(\d+)_' -and $ids -contains [int]$Matches[1]) { if ($x.Path -like '*dedicated usage') { $d += $x.CookedValue } else { $s += $x.CookedValue } } }
    return @([math]::Round($d / 1MB), [math]::Round($s / 1MB))
  } catch { return $null }
}

$code = 0; $server = $null; $window = $null; $first = $false
$only = New-Object Threading.Mutex($true, 'Local\Icebreaker', [ref]$first)
try {
  if (-not $first) { throw 'Icebreaker is already running. Look for its window.' }
  $lost = @('msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll' | Where-Object { -not (Test-Path (Join-Path $env:SystemRoot "System32\$_")) })
  if ($lost.Count) { throw 'Your PC misses a free Microsoft part that her programs need. Install it from https://aka.ms/vs/17/release/vc_redist.x64.exe and start again.' }
  Write-Host ''
  Write-Host '  Icebreaker is starting. Keep this black window open. Closing it closes everything.' -ForegroundColor Cyan
  Write-Host ''
  $node = Get-Node; $browser = Get-Browser
  $freeBefore = [IceJob]::Free()
  [IceJob]::Open()

  $info = Join-Path $dataHome 'window.json'; $memFile = Join-Path $dataHome 'memory.json'
  Remove-Item $info, $memFile -ErrorAction SilentlyContinue
  $env:ICEBREAKER_HOME = $dataHome
  if ($Check) { $env:ICEBREAKER_CHECK = '1'; $env:ICEBREAKER_CPU = '1' }
  $server = Start-Process -FilePath $node -ArgumentList ('"{0}"' -f (Join-Path $app 'server\main.mjs')) -NoNewWindow -PassThru
  $null = $server.Handle
  for ($i = 0; -not (Test-Path $info); $i++) { if ($server.HasExited -or $i -gt 150) { throw 'Icebreaker could not start.' }; Start-Sleep -Milliseconds 200 }
  Start-Sleep -Milliseconds 200
  $w = Get-Content -Raw $info | ConvertFrom-Json

  # Its own Chrome window with its own settings, so it ends when you close it and never touches your normal Chrome.
  $flags = @("--app=http://127.0.0.1:$($w.port)/#$($w.key)", ('--user-data-dir="{0}"' -f (Join-Path $dataHome 'chrome')), '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-mode', '--disable-component-update', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--window-size=1280,860')
  if ($Check) { $flags += @('--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--remote-debugging-port=9333') }
  $window = Start-Process -FilePath $browser -ArgumentList $flags -PassThru
  $null = $window.Handle

  $most = 0; $card = 0; $shared = 0; $borrowed = 0; $measured = $false; $n = 0; $began = Get-Date
  while (-not $window.HasExited) {
    if ($server.HasExited) { throw 'Icebreaker stopped by itself. The reason may be a few lines up.' }
    if ($CheckSeconds -and ((Get-Date) - $began).TotalSeconds -gt $CheckSeconds) { $null = $window.CloseMainWindow(); Start-Sleep 3; if (-not $window.HasExited) { $window.Kill() }; break }
    $ids = [IceJob]::Members(); $sum = 0; foreach ($id in $ids) { $sum += [IceJob]::Memory($id) }
    $now = [math]::Round($sum / 1MB)
    if ($n % 5 -eq 0) { $g = Get-CardMemory $ids; if ($g) { $measured = $true; $card = [math]::Max($card, $g[0]); $shared = $g[1]; $borrowed = [math]::Max($borrowed, $shared) } }
    $most = [math]::Max($most, $now + $shared); $n++
    $text = @{ now_mb = $now + $shared; most_mb = $most; card_mb = $card; card_borrowed_mb = $borrowed; card_measured = $measured } | ConvertTo-Json -Compress
    try { [IO.File]::WriteAllText("$memFile.new", $text); Move-Item -Force "$memFile.new" $memFile } catch { } # the page may be reading it, the next round writes it
    Start-Sleep -Seconds 2
  }

  Write-Host '  Closing her...'
  try { $null = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:$($w.port)/api/quit" -Headers @{ 'X-Icebreaker' = $w.key } -TimeoutSec 5 } catch { }
  $null = $server.WaitForExit(12000)
  $left = @()
  for ($i = 0; $i -lt 20; $i++) {
    $left = @([IceJob]::Members() | Where-Object { $_ -ne $PID } | ForEach-Object { Get-Process -Id $_ -ErrorAction SilentlyContinue } | Where-Object { $_.ProcessName -notin 'conhost', 'OpenConsole' })
    if (-not $left.Count) { break }; Start-Sleep -Milliseconds 500
  }
  $names = ($left | ForEach-Object { $_.ProcessName }) -join ', '
  $left | Stop-Process -Force -ErrorAction SilentlyContinue
  Start-Sleep -Seconds 3
  $diff = [math]::Round(($freeBefore - [IceJob]::Free()) / 1MB)
  Write-Host ''
  Write-Host ("  Most memory she used: {0:N1} GB (goal: under 4 GB)" -f ($most / 1000))
  if (-not $measured) { Write-Host '  The graphics card could not be measured, so that number may be too low.' -ForegroundColor Yellow }
  if ($card) { Write-Host ("  On the graphics card: {0:N1} GB" -f ($card / 1000)) }
  if ($names) { Write-Host "  These did not close by themselves, so I closed them: $names" -ForegroundColor Yellow } else { Write-Host '  Everything closed by itself. Nothing is left running.' -ForegroundColor Green }
  if ($diff -gt 300) { Write-Host "  Your PC has $diff MB less free memory than before. Other programs may explain that." -ForegroundColor Yellow } else { Write-Host '  Your PC has its memory back.' -ForegroundColor Green }
  [IO.File]::WriteAllText((Join-Path $dataHome 'closing.json'), (@{ most_mb = $most; card_mb = $card; closed_late = $names; memory_not_back_mb = $diff } | ConvertTo-Json -Compress))
  Write-Host ''
} catch {
  $code = 3
  Write-Host ''
  Write-Host "  $($_.Exception.Message)" -ForegroundColor Red
  Write-Host ''
}
if ($first) { $only.ReleaseMutex() }; $only.Dispose()
if (-not $Check) { Read-Host '  Press Enter to close this window' | Out-Null }
# Ends every program that is still in the job, this one last.
[Environment]::Exit($code)
