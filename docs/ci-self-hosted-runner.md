# CI on a self-hosted runner

_Parent: [docs](README.md)_

A private repo on GitHub's free plan has a monthly cap on hosted CI minutes, and a busy loop can use it
up in days. Self-hosted runners don't count against it. GitHub still starts the workflow and shows the checks;
only the jobs run on your machine.

**Private repos only.** A runner executes whatever the workflow says, with that user's access to the
machine. Never add one to a public repo or one that accepts fork PRs, and keep *Settings → Actions →
General → Run workflows from fork pull requests* off.

## Switching

Every job has `runs-on: ${{ vars.CI_RUNNER || 'ubuntu-latest' }}`.

```bash
gh variable set CI_RUNNER --body self-hosted   # your machines
gh variable delete CI_RUNNER                   # back to GitHub's
```

With no runner online the checks stay queued, and GitHub cancels jobs that wait more than 24 hours.
One runner takes one job at a time; for more, register a second in its own folder with another name.

## macOS

1. Repo *Settings → Actions → Runners → New self-hosted runner* shows the commands and a one-hour
   token. Run them in `~/actions-runner`, not under a folder iCloud syncs.
2. `./svc.sh install && ./svc.sh start`. The service runs while you are logged in; keep the machine awake.

## Windows

1. Install Git for Windows. The steps use `shell: bash`, and the service finds bash on the machine
   PATH, where WSL's `System32\bash.exe` comes first and fails every step. Put Git's `bin` first, in an
   admin PowerShell:
   ```powershell
   [Environment]::SetEnvironmentVariable('Path', 'C:\Program Files\Git\bin;' + [Environment]::GetEnvironmentVariable('Path','Machine'), 'Machine')
   ```
2. Extract the latest `actions-runner-win-x64` into `C:\actions-runner`, and in an admin PowerShell register
   it as a service under your own account (the default account can't write what `setup-python` needs):
   ```powershell
   .\config.cmd --unattended --url https://github.com/OWNER/REPO --token (gh api -X POST repos/OWNER/REPO/actions/runners/registration-token --jq .token) --name windows-runner --runasservice --windowslogonaccount "<PC>\<user>" --windowslogonpassword (Read-Host "Password")
   ```
   If you change the account later, delete `_work`: Git rejects a checkout another account owns.
3. npm scripts written for a Unix shell (`TZ=… jest`) need this in `C:\actions-runner\.env`, then a
   service restart:
   ```
   npm_config_script_shell=C:\Program Files\Git\bin\bash.exe
   ```
4. Several runners on one machine share one tool cache. Give each `.env` the same
   `RUNNER_TOOL_CACHE` and `AGENT_TOOLSDIRECTORY`.

When the runner is also the machine running the loops, CI and local tests compete for the CPU: slower,
but both finish.
