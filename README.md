# NodeSentry CLI

The NodeSentry agent for self-hosted n8n. It keeps n8n's community nodes to the list you approved in the [NodeSentry](https://nodesentry.io) dashboard: only approved versions load, and a version that gets a serious risk indicator or is pulled from npm is removed automatically.

## How it works

`nodesentry n8n agent` replaces n8n's entrypoint and starts n8n as its own child process.

Commands are grouped by platform (`nodesentry <platform> <command>`). n8n is the only platform today.

1. Every poll (5 minutes by default), it fetches the instance's policy from the NodeSentry API with the instance token.
2. It checks each new pin's checksum against `registry.npmjs.org`. A pin that does not match is left out.
3. When the list changes, it restarts n8n with `N8N_COMMUNITY_PACKAGES` set to that list and `N8N_COMMUNITY_PACKAGES_MANAGED_BY_ENV=true`. n8n installs exactly those packages, each verified by checksum, and removes the rest.
4. If n8n exits before it is ready, the agent restarts it with the last list that started cleanly. If n8n did not install a pinned version, the agent leaves that package out and restarts once.
5. It reports what n8n installed, and a summary of `n8n audit` (risk, titles and counts only), back to NodeSentry.

The agent passes none of its own `NODESENTRY_*` settings to n8n, so workflows cannot read the token.

A restart takes about 3 seconds when nothing changes, and 9 to 19 seconds while a changed list installs. Webhooks are down for that time. n8n waits up to `N8N_GRACEFUL_SHUTDOWN_TIMEOUT` (30 seconds by default) for running executions, and cuts longer ones.

## Running it with Docker

Register the instance in the dashboard to get its id and token. Mount `nodesentry.mjs` from a release and make it the entrypoint:

```sh
docker run -d --name n8n \
  -v n8n_data:/home/node/.n8n \
  -v "$PWD/nodesentry.mjs:/nodesentry/nodesentry.mjs:ro" \
  -e NODESENTRY_INSTANCE_ID=<instance id> \
  -e NODESENTRY_INSTANCE_TOKEN=<instance token> \
  --entrypoint tini \
  n8nio/n8n:3.6.2 -- node /nodesentry/nodesentry.mjs n8n agent
```

To start n8n some other way, put the command after `--`: `nodesentry n8n agent -- n8n start`. The default is `/docker-entrypoint.sh`, which keeps n8n's custom-certificate handling.

## Settings

| Variable                    | Default                      | What                                                   |
| --------------------------- | ---------------------------- | ------------------------------------------------------ |
| `NODESENTRY_INSTANCE_ID`    | required                     | The instance id from the dashboard                     |
| `NODESENTRY_INSTANCE_TOKEN` | required                     | The instance token, shown once at registration         |
| `NODESENTRY_POLL_INTERVAL`  | `300`                        | Seconds between policy checks                          |
| `NODESENTRY_AUDIT_INTERVAL` | `3600`                       | Seconds between `n8n audit` runs, and after any change |
| `NODESENTRY_READY_TIMEOUT`  | `600`                        | Seconds to wait for n8n to become ready                |
| `NODESENTRY_N8N_BIN`        | `n8n`                        | The n8n executable used for `n8n audit`                |
| `NODESENTRY_API_URL`        | `https://api.nodesentry.io`  | The NodeSentry API                                     |
| `NODESENTRY_REGISTRY_URL`   | `https://registry.npmjs.org` | Where pins are checked                                 |

It also reads n8n's own `N8N_USER_FOLDER`, `N8N_PORT` and `N8N_ENDPOINT_HEALTH`. The last list that started cleanly is kept in `~/.n8n/nodesentry/last-good.json`.

## Not supported yet

- Queue mode. Workers are not given the list or restarted.
- Reporting which workflows used a package that was removed.

## License

MIT
