param([Parameter(Mandatory)][ValidatePattern('^\d{4}-\d{2}-\d{2}-(06|18)$')][string]$Slot)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$folder = "$PSScriptRoot\outputs\DNS-Almaty-$Slot"
$z = [IO.Compression.ZipFile]::OpenRead("$folder.zip")
try {
    if ($z.Entries.Count -ne 2) {throw "Wrong archive contents"}
    foreach ($file in 'Алматы.csv','Проверка.csv') {
        $stream = $z.GetEntry($file).Open()
        try {
            if ((Get-FileHash -InputStream $stream).Hash -ne (Get-FileHash -LiteralPath "$folder\$file").Hash) {throw "Hash mismatch $file"}
        } finally {$stream.Dispose()}
    }
} finally {$z.Dispose()}
$items = Import-Csv "$folder\Алматы.csv" -Delimiter ';' -Encoding UTF8
$audit = Import-Csv "$folder\Проверка.csv" -Delimiter ';' -Encoding UTF8
$ids = @{}
$urls = @{}
foreach ($row in $items) {
    if ($ids.ContainsKey($row.uid) -or $row.uid -notmatch '^[a-f0-9]{16}$' -or $row.price_kzt -notmatch '^[1-9][0-9]*$' -or $row.city -ne 'Алматы' -or $row.date -ne $Slot.Substring(0,10) -or !$row.name) {throw "Invalid product $($row.uid)"}
    $ids[$row.uid] = $row.price_kzt
}
foreach ($row in $audit) {
    if ($urls.ContainsKey($row.url) -or $row.url -match '/markdown/' -or $row.valid_prices -ne $row.dns_count -or [int]$row.dns_count -lt 1) {throw "Invalid list $($row.url)"}
    $urls[$row.url] = $row.valid_prices
}
if ($ids.Count -lt 40000 -or $urls.Count -lt 900) {throw "Catalogue too small"}
[pscustomobject]@{Products=$ids.Count;Lists=$urls.Count;ZIP=(Get-Item "$folder.zip").Length;SHA256=(Get-FileHash "$folder.zip").Hash} | Format-List
