Get-Content -Path "E:\EduGlobin_v1\.env" | ForEach-Object {
    $line = $_.Trim()
    if ($line -and -not $line.StartsWith("#") -and $line.Contains("=")) {
        $idx = $line.IndexOf("=")
        $key = $line.Substring(0, $idx).Trim()
        $val = $line.Substring($idx + 1).Trim()
        [System.Environment]::SetEnvironmentVariable($key, $val, "Process")
    }
}
$env:JAVA_HOME = "E:\EduGlobin_v1\.gradle-cache\jdk-21"
Set-Location "E:\EduGlobin_v1\backend"
& "E:\EduGlobin_v1\.gradle-cache\jdk-21\bin\java.exe" -Xmx384m -jar build\libs\eduglobin-backend.jar
