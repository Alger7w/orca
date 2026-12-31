# Windows: the test programs may only reach this machine itself, agents and credentials answer from stand-ins; proven before the first start.
$ErrorActionPreference='Stop'
$d="$env:RUNNER_TEMP\check";$out="$env:RUNNER_TEMP\results";Set-Location $d
foreach($x in 'agents-bin','h','old','out'){[void][IO.Directory]::CreateDirectory("$d\$x")}
$real="$env:RUNNER_TEMP\real\node_modules"
Get-ChildItem $real -Recurse -Filter *.exe|?{$_.FullName -match 'claude-code-win32-x64\\claude\.exe$|\\codex[^\\]*\\.*\\codex[\w-]*\.exe$|codex-win32-x64'}|%{"$($_.Name) $($_.Length)"|Add-Content "$out\builds";Copy-Item $_.FullName "$d\agents-bin\$($_.Name)" -Force}
if(!(Test-Path agents-bin\claude.exe) -or !(Test-Path agents-bin\codex.exe)){Get-ChildItem $real -Recurse -Filter *.exe|%{$_.FullName.Replace($real,'')}|Add-Content "$out\builds";throw 'real programs not found'}
$env:CHECKOUT_NEW=$env:GITHUB_WORKSPACE;$env:CHECKOUT_OLD="$env:RUNNER_TEMP\old";$env:OUT_DIR=$out
node prep.cjs new $env:CHECKOUT_NEW;node prep.cjs old $env:CHECKOUT_OLD
$env:QA_OUTSIDE=$env:USERPROFILE;[void][IO.Directory]::CreateDirectory("$env:USERPROFILE\AppData\Local\agy\bin");Copy-Item C:\Windows\System32\whoami.exe "$env:USERPROFILE\AppData\Local\agy\bin\agy.exe"
$ip=[Net.Dns]::GetHostAddresses('github.com')[0].ToString()
$probe="const s=require('net').connect(443,'$ip');s.on('connect',()=>{console.log('CONNECTED');process.exit()});s.on('error',e=>{console.log(e.code);process.exit()});setTimeout(()=>{console.log('TIMEOUT');process.exit()},5000)"
$before=node -e $probe
# Every program the test can start loses the way out; the machine's own runner keeps its connection.
$t=@((Get-Command node.exe -All|%{$_.Source}),"$env:CHECKOUT_NEW\node_modules\electron\dist\electron.exe","$env:CHECKOUT_OLD\node_modules\electron\dist\electron.exe",'C:\Program Files\nodejs\node.exe','C:\Windows\System32\curl.exe','C:\Windows\System32\cmd.exe','C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe','C:\Program Files\PowerShell\7\pwsh.exe')|%{$_}
$t+=Get-ChildItem 'C:\Program Files\Git' -Recurse -Filter *.exe|?{$_.Name -match '^(git|git-remote-.*|curl|bash|sh|ssh|perl|openssl|env)\.exe$'}|%{$_.FullName}
foreach($e in Get-ChildItem agents-bin -Filter *.exe){$t+=$e.FullName;foreach($b in 'old','new'){foreach($c in $env:WINCASES.Split(' ')){$t+="$d\h\$b-$c\bin\$($e.Name)"};$t+="$d\h\pf2-$b\bin\$($e.Name)"}}
# Rules only hold for a program's real path, and the app is reached through a link.
$t+=$t|?{Test-Path -LiteralPath $_}|%{node -p 'require("fs").realpathSync.native(process.argv[1])' $_}
$i=0;foreach($p in ($t|Sort-Object -Unique)){New-NetFirewallRule -DisplayName "qa-block-$i" -Direction Outbound -Action Block -Program $p -RemoteAddress '0.0.0.1-126.255.255.255','128.0.0.0-255.255.255.255','2000::/3' -ErrorAction Stop|Out-Null;$i++}
Set-NetFirewallProfile -All -Enabled True
$rc=0
try{
 $after=node -e $probe;$env:ELECTRON_RUN_AS_NODE='1';$el=(('CHECKOUT_NEW','CHECKOUT_OLD')|%{& "$([Environment]::GetEnvironmentVariable($_))\node_modules\electron\dist\electron.exe" -e $probe|Out-String}) -join ' ';$cl=curl.exe -s -m 5 -o NUL -w '%{http_code}' https://github.com;Remove-Item Env:ELECTRON_RUN_AS_NODE
 "outside before: $before; for the test programs now: node $after, both apps $($el -replace '\s+',' '), curl $cl; $i programs blocked by the firewall"|Tee-Object -Append "$out\firewall"
 if($before -ne 'CONNECTED' -or $after -eq 'CONNECTED' -or $el -match 'CONNECTED' -or $cl -ne '000' -or !$el.Trim()){throw 'outside not blocked'}
 foreach($b in 'old','new'){node preflight-win.mjs $b 2>&1|Tee-Object -Append "$out\iso.log";if($LASTEXITCODE -ne 0){throw "isolation not proven for $b"}}
 $w=Start-Process pwsh -ArgumentList '-NoProfile','-File',"$d\netwatch.ps1","$out\netwatch",'80' -WindowStyle Hidden -PassThru
 foreach($c in $env:WINCASES.Split(' ')){
  if([DateTimeOffset]::UtcNow.ToUnixTimeSeconds()-[long]$env:STARTED -gt 3900){"SKIPPED $c"|Tee-Object -Append "$out\skipped";continue}
  $p=@();$n=0;foreach($b in 'old','new'){$p+=Start-Process node -ArgumentList 'run-win.mjs',$b,$c,$n -NoNewWindow -PassThru -RedirectStandardOutput "$out\$b-$c.log" -RedirectStandardError "$out\$b-$c.err";$n++}
  $p|Wait-Process -Timeout 1000 -ErrorAction SilentlyContinue;foreach($x in $p){if(!$x.HasExited){taskkill /T /F /PID $x.Id|Out-Null}}
  foreach($b in 'old','new'){"$b $c";Select-String -Path "$out\$b-$c.log" -Pattern '"RESULT"|driverError|stepFailed'|%{$_.Line.Substring(0,[Math]::Min(400,$_.Line.Length))}}}
 New-Item "$d\netwatch.stop"|Out-Null;Start-Sleep 5
}catch{"STOPPED: $_"|Tee-Object -Append "$out\firewall";$rc=1}
finally{Get-NetFirewallRule -DisplayName 'qa-block-*' -ErrorAction SilentlyContinue|Remove-NetFirewallRule}
exit $rc
