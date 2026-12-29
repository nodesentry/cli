# NodeSentry CLI

The [NodeSentry](https://nodesentry.io) command line for self-hosted n8n.

- Free commands, no account: list the community packages an n8n has installed, look up NodeSentry's risk indicators for them, and print a checksum-pinned `N8N_COMMUNITY_PACKAGES` value.
- The agent, for [NodeSentry Protect](https://nodesentry.io/pricing): it keeps n8n's community nodes to the list you approved in the dashboard. Only approved versions load, and a version that gets a serious risk indicator or is pulled from npm is removed automatically.

Commands are grouped by platform (`nodesentry <platform> <command>`). n8n is the only platform today.

The CLI never installs or runs the packages it looks up. It reads n8n's own list of what it installed, and asks the NodeSentry API about each one.

## Try it

Look up any community package by name. This needs Node.js 26 and no account:

```sh
npx @nodesentry/cli n8n findings n8n-nodes-globals n8n-nodes-evolution-api
```

```text
n8n-nodes-globals@1.1.0  no risk indicators found
n8n-nodes-evolution-api@1.0.4  1 hygiene
  severity 1  hygiene  install-script  package.json

Checked 2: 0 with risk indicators or vulnerabilities, 0 not verified, 2 with none found.
```

A risk indicator is a signal worth a look, not a verdict. Read the package's code before you decide. "No risk indicators found" does not prove that a package is safe.

If n8n runs in Docker, check what it has installed from inside its container:

```sh
docker exec n8n npx -y @nodesentry/cli n8n findings
```

The n8n 3 image has Node.js 26. In an older image, `npx` prints an `EBADENGINE` warning. The CLI is tested only on Node.js 26.

## Limits

- Self-hosted n8n only.
- The agent does not support queue mode. Workers are not given the list or restarted.
- The agent and `allowlist` need n8n 2.21.0 or later.
- The agent restarts n8n to apply a changed list. [Webhooks are down](#how-the-agent-works) for that time.
- The agent does not report which workflows used a package that was removed.
- Only packages that NodeSentry tracks can be looked up. Others are reported as "not tracked".

## Free commands

Run them with `npx @nodesentry/cli n8n <command>` on the machine where n8n keeps its data. They read `~/.n8n/nodes/package.json`. If n8n keeps its data elsewhere, set `N8N_USER_FOLDER` to the folder that holds `.n8n`, as you would for n8n. Every command that takes packages also accepts them as arguments, `<name>` or `<name>@<version>`, up to 100 at a time.

| Command                                   | What it does                                                                                                                                                                                                                                                                         |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `nodesentry n8n inventory`                | Prints each installed community package as `name@version`. Makes no network calls.                                                                                                                                                                                                   |
| `nodesentry n8n findings [<package>...]`  | Prints NodeSentry's risk indicators, vulnerabilities and hygiene findings for each package. A package with no version is looked up at its latest version. Exits 1 if any package has a risk indicator or vulnerability, or could not be verified (not tracked, or not analyzed yet). |
| `nodesentry n8n allowlist [<package>...]` | Prints an `N8N_COMMUNITY_PACKAGES` value that pins each package to an exact version and its SHA-512 checksum, for n8n 2.21.0 and later. Notes and left-out packages go to stderr. Exits 1 if any package was left out.                                                               |

`findings` makes one request per package, two for a package named without a version. The API allows about 60 a minute, so on a larger install it can stop with "rate limited". Run it again a minute later, or name fewer packages.

To pin what an n8n already runs, set both variables in the environment n8n starts from:

```sh
N8N_COMMUNITY_PACKAGES="$(npx @nodesentry/cli n8n allowlist)" &&
  export N8N_COMMUNITY_PACKAGES N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV=true
```

n8n ignores the list without the second variable. With it, n8n removes every community package that is not on the list. If `allowlist` leaves a package out, it exits 1 and neither variable is exported.

## Pushing an inventory

`nodesentry n8n push` sends the installed packages to a NodeSentry instance, so the dashboard can alert you about them. It needs `NODESENTRY_INSTANCE_ID` and `NODESENTRY_INSTANCE_TOKEN`. The agent already does this on every sync. Use `push` before the first start of the agent, or for an n8n that runs without it.

## How the agent works

`nodesentry n8n agent` replaces n8n's entrypoint and starts n8n as its own child process.

1. Every poll (5 minutes by default), it fetches the instance's policy from the NodeSentry API with the instance token.
2. It checks each new pin's checksum against `registry.npmjs.org`. A pin that does not match is left out.
3. When the list changes, it restarts n8n with `N8N_COMMUNITY_PACKAGES` set to that list and `N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV=true`. n8n installs exactly those packages, each verified by checksum, and removes the rest.
4. If n8n exits before it is ready, the agent restarts it with the last list that started cleanly. If n8n did not install a pinned version, the agent leaves that package out and restarts once.
5. Until an approved list has been applied once, the agent never empties an n8n that has community packages. It starts n8n with the packages it already has, reports them to the dashboard so you can approve them, and says so in its log.
6. It reports what n8n installed, and a summary of `n8n audit` (risk, titles and counts only), back to NodeSentry.

The agent passes none of its own `NODESENTRY_*` settings to n8n, so workflows cannot read the token.

A restart takes about 3 seconds when nothing changes, and 9 to 19 seconds while a changed list installs. Webhooks are down for that time. n8n waits up to `N8N_GRACEFUL_SHUTDOWN_TIMEOUT` (30 seconds by default) for running executions, and cuts longer ones.

## Running it with Docker

Download `nodesentry.mjs` from the [latest release](https://github.com/nodesentry/cli/releases/latest) and check it:

```sh
curl -fsSLO https://github.com/nodesentry/cli/releases/latest/download/nodesentry.mjs
curl -fsSLO https://github.com/nodesentry/cli/releases/latest/download/nodesentry.mjs.sha256
sha256sum -c nodesentry.mjs.sha256
```

Register the instance in the [dashboard](https://nodesentry.io/dashboard) to get its id and token.

If n8n already has community packages, run `nodesentry n8n push` first and approve every package you want to keep. After the first approval, the agent removes every package that is not approved.

Then mount the file and make it the entrypoint:

```sh
docker run -d --name n8n \
  -p 5678:5678 \
  -v n8n_data:/home/node/.n8n \
  -v "$PWD/nodesentry.mjs:/nodesentry/nodesentry.mjs:ro" \
  -e NODESENTRY_INSTANCE_ID="<instance id>" \
  -e NODESENTRY_INSTANCE_TOKEN="<instance token>" \
  --entrypoint tini \
  n8nio/n8n:3.6.2 -- node /nodesentry/nodesentry.mjs n8n agent
```

To start n8n some other way, put the command after `--`: `nodesentry n8n agent -- n8n start`. The default is `/docker-entrypoint.sh`, which keeps n8n's custom-certificate handling.

## Settings

| Variable                    | Default                      | What                                                   |
| --------------------------- | ---------------------------- | ------------------------------------------------------ |
| `NODESENTRY_INSTANCE_ID`    | required by `agent`, `push`  | The instance id from the dashboard                     |
| `NODESENTRY_INSTANCE_TOKEN` | required by `agent`, `push`  | The instance token, shown once at registration         |
| `NODESENTRY_POLL_INTERVAL`  | `300`                        | Seconds between policy checks                          |
| `NODESENTRY_AUDIT_INTERVAL` | `3600`                       | Seconds between `n8n audit` runs, and after any change |
| `NODESENTRY_READY_TIMEOUT`  | `600`                        | Seconds to wait for n8n to become ready                |
| `NODESENTRY_N8N_BIN`        | `n8n`                        | The n8n executable used for `n8n audit`                |
| `NODESENTRY_API_URL`        | `https://api.nodesentry.io`  | The NodeSentry API                                     |
| `NODESENTRY_REGISTRY_URL`   | `https://registry.npmjs.org` | Where pins are checked                                 |

Every command reads `NODESENTRY_API_URL` and n8n's own `N8N_USER_FOLDER`. The agent also reads `N8N_PORT` and `N8N_ENDPOINT_HEALTH`. The last list that started cleanly, and whether approvals have been applied before, are kept in `~/.n8n/nodesentry/last-good.json`.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Report a vulnerability privately, as described in [SECURITY.md](SECURITY.md).

## License

MIT
