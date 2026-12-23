param([string]$BaseUrl = 'http://127.0.0.1:5278')
$ErrorActionPreference = 'Stop'
$url = "$BaseUrl/api/world/save"
$first = Invoke-RestMethod $url -SessionVariable playerA
$second = Invoke-RestMethod $url -SessionVariable playerB
if ($first.runId -eq $second.runId) { throw 'Two browsers shared a run' }
function Write-TestProgress($state, $client) {
    $state.snapshot = @{version=1; game=@{story=@{ledger='surrendered'}}}
    $response = Invoke-WebRequest $url -Method Put -WebSession $client -ContentType 'application/json' `
        -Body (ConvertTo-Json $state -Depth 8) -SkipHttpErrorCheck
    return $response.StatusCode
}
if ((Write-TestProgress $first $playerA) -ne 200) { throw 'Failed first save' }
if ((Write-TestProgress $first $playerB) -ne 409) { throw 'Wrong owner allowed' }
if ((Write-TestProgress $first $playerA) -ne 409) { throw 'Stale tab allowed' }
$latest = Invoke-RestMethod $url -WebSession $playerA
if ($latest.snapshot.game.story.ledger -ne 'surrendered') { throw 'Missing ledger' }
if ((Write-TestProgress $second $playerB) -ne 200) { throw 'Independent save failed' }
$reset = Invoke-RestMethod "$url/reset" -Method Post -WebSession $playerA -ContentType 'application/json' `
    -Body (ConvertTo-Json $latest -Depth 8)
if ($reset.runId -eq $first.runId -or $null -ne $reset.snapshot) { throw 'Reset failed' }
if ((Write-TestProgress $latest $playerA) -ne 409) { throw 'Old run accepted' }
if ((Invoke-RestMethod $url -WebSession $playerB).revision -ne 1) { throw 'Cross reset' }
'PASS save, reload, isolation, ownership, stale tab, reset'
