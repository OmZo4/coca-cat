// Driver helper: keeps a local copy of the Wi-Fi and sound drivers and can
// reinstall them when Windows "forgets" them. Everything stays on this PC
// (in Documents\Coca Cat\Driver backups). Nothing is uploaded anywhere.
const { app, shell } = require('electron');
const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const KINDS = {
  wifi: {
    label: 'Wi-Fi',
    // which installed drivers count as "the Wi-Fi card"
    match: `$_.DeviceClass -eq 'NET' -and ($_.DeviceName -match 'Wi-?Fi|Wireless|WLAN|802\\.11|AX\\d{3}|AC \\d{4}')`,
    classes: "'Net'",
    restartServices: "'WlanSvc'",
  },
  sound: {
    label: 'sound',
    match: `($_.DeviceClass -eq 'MEDIA' -or $_.DeviceClass -eq 'AudioProcessingObject' -or ($_.DeviceClass -eq 'SYSTEM' -and $_.DeviceName -match 'Audio|Sound|SST|Smart Sound'))`,
    classes: "'MEDIA','AudioEndpoint','AudioProcessingObject'",
    restartServices: "'AudioEndpointBuilder','Audiosrv'",
  },
  touchpad: {
    label: 'touchpad',
    match: `(($_.DeviceClass -eq 'MOUSE' -or $_.DeviceClass -eq 'HIDCLASS') -and ($_.DeviceName -match 'Touch ?pad|Precision|Synaptics|ELAN|Alps|I2C HID|Clickpad'))`,
    classes: "'Mouse','HIDClass'",
    restartServices: "'TabletInputService','hidserv'",
  },
};

function backupDir(kind) {
  return path.join(app.getPath('documents'), 'Coca Cat', 'Driver backups', KINDS[kind].label);
}

function hasBackup(kind) {
  try {
    return fs.readdirSync(backupDir(kind), { recursive: true })
      .some((f) => String(f).toLowerCase().endsWith('.inf'));
  } catch {
    return false;
  }
}

function backupScript(kind) {
  return String.raw`
param([string]$Dest, [string]$Result)
$ErrorActionPreference = 'Stop'
try {
  $found = Get-CimInstance Win32_PnPSignedDriver | Where-Object {
    $_.InfName -like 'oem*.inf' -and (${KINDS[kind].match})
  }
  if (-not $found) { throw 'NOT_FOUND' }
  $tmp = "$Dest.new"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  New-Item -ItemType Directory -Force -Path $tmp | Out-Null
  $names = @()
  foreach ($d in $found | Sort-Object InfName -Unique) {
    $out = Join-Path $tmp ($d.InfName -replace '\.inf$','')
    New-Item -ItemType Directory -Force -Path $out | Out-Null
    & pnputil.exe /export-driver $d.InfName $out | Out-Null
  }
  $names = ($found | Select-Object -ExpandProperty DeviceName -Unique) -join ', '
  "Devices: $names" + [Environment]::NewLine + "Saved: $(Get-Date)" | Set-Content (Join-Path $tmp 'info.txt')
  if (Test-Path $Dest) { Remove-Item $Dest -Recurse -Force }
  Move-Item $tmp $Dest
  @{ ok = $true; message = $names } | ConvertTo-Json | Set-Content $Result
} catch {
  @{ ok = $false; message = $_.Exception.Message } | ConvertTo-Json | Set-Content $Result
}
`;
}

function fixScript(kind) {
  return String.raw`
param([string]$Src, [string]$Result)
$ErrorActionPreference = 'Continue'
$used = $false
# 1. Reinstall from our own backup, if we have one.
if (Get-ChildItem $Src -Recurse -Filter *.inf -ErrorAction SilentlyContinue) {
  & pnputil.exe /add-driver (Join-Path $Src '*.inf') /subdirs /install | Out-Null
  $used = $true
}
# 2. Ask Windows to look for hardware again (it reinstalls from its own driver store).
& pnputil.exe /scan-devices | Out-Null
Start-Sleep -Seconds 3
# 3. Restart any of these devices that are in an error state, or have no driver.
$bad = Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object {
  ($_.Class -in @(${KINDS[kind].classes}) -or $_.Class -eq $null -or $_.Class -eq 'Unknown') -and $_.Status -ne 'OK'
}
foreach ($d in $bad) {
  & pnputil.exe /restart-device "$($d.InstanceId)" | Out-Null
  Enable-PnpDevice -InstanceId $d.InstanceId -Confirm:$false -ErrorAction SilentlyContinue
}
# 4. Restart the Windows services behind it.
foreach ($s in @(${KINDS[kind].restartServices})) { Restart-Service $s -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 3
$still = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object {
  $_.Class -in @(${KINDS[kind].classes}) -and $_.Status -ne 'OK' -and $_.Status -ne 'Unknown'
}).Count
@{ ok = ($still -eq 0); usedBackup = $used; stillBroken = $still } | ConvertTo-Json | Set-Content $Result
`;
}

function runElevated(scriptText, arg) {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') {
      resolve({ ok: false, message: 'This only works on Windows.' });
      return;
    }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'coca-'));
    const script = path.join(tmp, 'task.ps1');
    const result = path.join(tmp, 'result.json');
    fs.writeFileSync(script, '﻿' + scriptText, 'utf8');

    const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
    const argList = `-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${script}" "${arg}" "${result}"`;
    const launcher = `Start-Process -FilePath powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList ${q(argList)}`;

    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', launcher],
      { windowsHide: true }, (err) => {
        let res;
        try {
          res = JSON.parse(fs.readFileSync(result, 'utf8').replace(/^﻿/, ''));
        } catch {
          res = { ok: false, cancelled: true, message: err ? 'Cancelled' : 'Something went wrong' };
        }
        fs.rm(tmp, { recursive: true, force: true }, () => {});
        resolve(res);
      });
  });
}

const backup = (kind) => runElevated(backupScript(kind), backupDir(kind));
const fix = (kind) => runElevated(fixScript(kind), backupDir(kind));

function openBackups() {
  const dir = path.join(app.getPath('documents'), 'Coca Cat', 'Driver backups');
  fs.mkdirSync(dir, { recursive: true });
  shell.openPath(dir);
}

function openWindowsUpdate() {
  shell.openExternal('ms-settings:windowsupdate-optionalupdates');
}

// Opens a web search for this exact PC model's driver (e.g. "HP 15-dw touchpad driver").
function findOnline(kind) {
  const what = { wifi: 'wifi', sound: 'audio', touchpad: 'touchpad' }[kind] || kind;
  if (process.platform !== 'win32') return;
  execFile('powershell.exe', ['-NoProfile', '-Command',
    '$c = Get-CimInstance Win32_ComputerSystem; "$($c.Manufacturer) $($c.Model)"'],
  { windowsHide: true }, (err, out) => {
    const model = err ? '' : String(out).replace(/\s+/g, ' ').trim();
    const q = encodeURIComponent(`${model} ${what} driver download official`);
    shell.openExternal(`https://www.google.com/search?q=${q}`);
  });
}

module.exports = { KINDS, findOnline, backup, fix, hasBackup, openBackups, openWindowsUpdate };
