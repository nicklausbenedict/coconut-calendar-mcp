# Coconut Calendar MCP

This is an independent, unofficial integration. Coconut Software does not sponsor, endorse, or support this project. You need your own authorized API credentials and must follow the applicable [Coconut API terms](https://www.coconutsoftware.com/api-terms-of-use/).

A local, stateless [MCP TypeScript SDK v2](https://github.com/modelcontextprotocol/typescript-sdk) server for Coconut Software Enterprise Scheduling. It supports stdio and Streamable HTTP with the same [146 individual tools](docs/tools.md) for Core, Nested and Admin Core resources. Operators choose which groups to expose. Startup, health checks, and MCP discovery make no calls to Coconut.

## Quick start

Use Node.js 24 LTS and npm. In PowerShell, use `npm.cmd` and `npx.cmd` if your execution policy blocks the PowerShell wrappers.

```sh
npm ci
npm run build
```

Copy `.env.example` to `.env` in the project directory. Use `Copy-Item .env.example .env` in PowerShell or `cp .env.example .env` in a POSIX shell. The example values suffice for discovery and health checks. Replace them with your tenant settings before making Coconut requests. Keep credentials out of source control.

Set `COCONUT_TOOL_GROUPS=appointments` in `.env` to start with four read-only tools for appointments and attendees. Leaving it blank preserves the empty catalog.

```sh
npm run start:http
```

Connect an MCP client to `http://127.0.0.1:3000/mcp`. To check the process independently, open [the health endpoint](http://127.0.0.1:3000/health) and expect `{"status":"ok"}`. This checks the local process only. Stop the server with Ctrl+C.

## Configuration

The process reads an optional `.env` from the working directory. Existing environment variables take precedence. The `--transport stdio|http` flag overrides `MCP_TRANSPORT`.

| Variable                    | Default     | Meaning                                                                                                       |
| --------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------- |
| `COCONUT_SUBDOMAIN`         | Required    | One DNS label, such as `acme` for `acme.coconutcalendar.com`                                                  |
| `COCONUT_API_KEY`           | Required    | Coconut API key                                                                                               |
| `COCONUT_API_SECRET`        | Required    | Corresponding Coconut API secret                                                                              |
| `COCONUT_TOOL_GROUPS`       | Empty       | Comma-separated groups, with nested resources included under the parent                                       |
| `COCONUT_READ_ONLY`         | `true`      | Hide and deny all mutations, overriding the destructive switch                                                |
| `COCONUT_ALLOW_DESTRUCTIVE` | `false`     | With writes enabled, also allow deletes, archives, removals, disassociation and full relationship replacement |
| `MCP_TRANSPORT`             | `stdio`     | `stdio` or `http`                                                                                             |
| `MCP_HOST`                  | `127.0.0.1` | `127.0.0.1`, `localhost` (mapped to IPv4 loopback), or `::1`                                                  |
| `MCP_PORT`                  | `3000`      | TCP port from 1 to 65535                                                                                      |
| `LOG_LEVEL`                 | `info`      | `debug`, `info`, `warn`, or `error`                                                                           |

One server process uses one tenant and one set of Coconut credentials. **HTTP is for trusted local use only.** The server validates Host and Origin and binds to loopback. It has no inbound caller authentication. Other local clients can connect. Do not publish or tunnel this endpoint to a network.

### Select tools

Use the group names in the [generated catalog](docs/tools.md). A group includes all its own nested relationships. For example, `categories` includes category-to-client operations without enabling core client management. Either direction of a role relationship can change the same membership when enabled. Group selection controls tools, not record-level authorization. Unknown names and flag values other than `true` and `false` fail startup. Restart after configuration changes.

| Example deployment       | `COCONUT_TOOL_GROUPS`                     | Read only | Allow destructive | Tools |
| ------------------------ | ----------------------------------------- | --------- | ----------------- | ----: |
| Scheduling               | `appointments,locations,services,users`   | true      | false             |    22 |
| Booking                  | `appointments,clients,services,locations` | false     | false             |    28 |
| Administrative reporting | `admin_appointments,notification_logs`    | true      | false             |     5 |
| All standard reads       | `*`                                       | true      | false             |    63 |
| Full access              | `*,admin_appointments`                    | false     | true              |   146 |

The wildcard excludes Admin. A write-only resource such as `form_prefills` contributes no tools in read-only mode.

**Ordinary writes include creates, updates, restores and additive associations.** They can change user roles or passwords, deactivate accounts, cancel an appointment through status 4, or send notifications. Grant write access only to trusted callers. A replace operation overwrites the complete relationship set for its parent. MCP annotations describe behavior while the server enforces both settings at discovery and invocation.

For user creation and updates, supply an operator-defined alias in `passwordRef`, for example `ONBOARDING`. Provision `COCONUT_USER_PASSWORD_ONBOARDING` in the server environment through your secret manager. Only uppercase letters, digits and underscores are allowed in the alias. Raw passwords, arbitrary environment variable names, and missing references are rejected. Any caller with user write access can use configured aliases. Treat generated form-prefill URLs and detailed records as sensitive.

## Connect an MCP client

### stdio

Have the client launch Node directly. Use an absolute path to the compiled entry point. The following example uses placeholders. Prefer your client's secret storage or environment injection when supplying real credentials.

```json
{
  "mcpServers": {
    "coconut-calendar": {
      "command": "node",
      "args": ["/absolute/path/to/dist/index.js", "--transport", "stdio"],
      "env": {
        "COCONUT_SUBDOMAIN": "your-organization",
        "COCONUT_API_KEY": "your-api-key",
        "COCONUT_API_SECRET": "your-api-secret",
        "COCONUT_TOOL_GROUPS": "appointments"
      }
    }
  }
}
```

On Windows, forward slashes work in JSON paths such as `C:/repos/coconut-calendar-mcp/dist/index.js`. If your client launches in another directory, you can pass `--env-file=/absolute/path/to/.env` before the script path instead of supplying an `env` block. Log messages go to stderr. Reserve stdout for MCP messages and avoid npm script banners when launching from a client.

### Streamable HTTP

Start the server separately with `npm run start:http`. This example uses a client that accepts an `mcpServers` configuration.

```json
{
  "mcpServers": {
    "coconut-calendar": {
      "url": "http://127.0.0.1:3000/mcp"
    }
  }
}
```

### MCP Inspector

With the project built and the default stdio configuration, run the [Inspector CLI](https://github.com/modelcontextprotocol/inspector/tree/main/clients/cli) from the project directory. The second command expects a running HTTP server. Check the [Inspector's Node requirements](https://github.com/modelcontextprotocol/inspector#quick-start-development) before using the latest version.

```sh
npx @modelcontextprotocol/inspector --cli node dist/index.js --method tools/list
npx @modelcontextprotocol/inspector --cli http://127.0.0.1:3000/mcp --method tools/list
```

With the quick-start configuration, both should list four read-only tools. With no selected groups they return zero.

## Calling tools

Use string IDs and camelCase fields. For example, pass these arguments to `coconut_list_appointments` to find bookings in a window.

```json
{
  "locationId": "12",
  "startFrom": "2027-01-01T00:00:00-05:00",
  "startTo": "2027-02-01T00:00:00-05:00",
  "sort": ["start", "-staffId"],
  "page": 1,
  "limit": 25
}
```

- Use ISO 8601 timestamps with a UTC offset. A range includes `From` and excludes `To`. For more control, use a comparison object such as `"created": {"gt":"2027-01-01T00:00:00Z"}`. The operators are `gt`, `gte`, `lt`, `lte` and `eq`. Use one style per field.
- Supported filters vary by tool. For example, appointment `staffId` accepts a string, an array of IDs, `{"notIn":["3","4"]}` or `{"empty":true}`. See the [Coconut sorting and filtering guide](https://developers.coconutsoftware.com/docs/v2/api/sorting-and-filtering).
- Paginated reads return one page with a default of 25 records and a maximum of 100. Repeat the same request with `pagination.nextPage` when present. This value comes from [Coconut's Link header](https://developers.coconutsoftware.com/docs/v2/api/pagination). List tools summarize records. Use the get tools for details.
- For nested tools, pass the parent ID separately, such as `appointmentId`. Use `id` for a specific child or `ids` for multiple related records. User assignments instead take an `assignments` array of service and location ID pairs. Appointment and attendee writes support `notify` with `client` and `user` flags.
- Admin tools support `include` and `fields`, for example `{"fields":{"appointments":["staffId","status"]}}`. The [Admin reference](https://developers.coconutsoftware.com/docs/v2/admin/appointments) mixes route prefixes. This implementation follows its explicit definitions, using `admin/appointments` for the collection and `appointments/{id}` or `appointments/{email}` for lookups. It never tries alternate routes automatically.

The contract suite uses mocked Coconut responses. Verify tenant-specific behavior, especially Admin paths, permissions, time zones, and notification delivery, in a test tenant before enabling writes. Agents coordinate individual operations. Bulk, auditing, Client View/Open, and integration APIs are outside this catalog.

## Development

| Command                            | Purpose                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run dev` / `npm run dev:http` | Run TypeScript directly with tsx over stdio or HTTP                                                    |
| `npm run build`                    | Compile production code with source maps into `dist/`                                                  |
| `npm start` / `npm run start:http` | Run the build with the configured transport (stdio by default) or force HTTP                           |
| `npm run typecheck`                | Check source and test types                                                                            |
| `npm run lint` / `npm run format`  | Check with ESLint or format with Prettier                                                              |
| `npm test`                         | Compile source and tests to `.test-dist/` and run Jest                                                 |
| `npm run test:coverage`            | Generate V8 text, HTML, and LCOV reports under `coverage/`                                             |
| `npm run tools:report`             | Measure serialized SDK definitions offline by group and example profile using the o200k_base tokenizer |
| `npm run tools:catalog`            | Regenerate `docs/tools.md` with routes, inputs, permissions and token estimates                        |

Tests use mocked Coconut responses, a local ephemeral HTTP port, and a child process for stdio. They need no live credentials. Jest runs compiled ESM using Node's experimental VM modules flag, so an experimental warning is expected. The npm overrides keep Jest's transitive `glob` and `minimatch` dependencies on patched releases.

## License and contributions

The [MIT License](LICENSE) covers this project's code. It grants no rights to Coconut's API, trademarks, or customer data.

This project is [closed to public contributions](CONTRIBUTING.md). Please follow the [security policy](SECURITY.md) to report vulnerabilities privately or review precautions for connecting an AI client to a live tenant.

## Extending the catalog for maintainers and forks

1. Define Zod fields in `src/schemas/` and the resource contract in `src/coconut/resources/catalog.ts`. The resource layer maps filters, payloads, pagination, and validated summaries independently of MCP.
2. Reuse the CRUD and relationship factories or add a specialized definition to `src/tools/registry.ts`. Give each operation a unique name, group, explicit access class, description, and endpoint. The registry selects tools at startup and rechecks permissions at invocation.
3. Add fixtures to the independent action inventory under `tests/tools/`. Update the expected group counts, run the transport tests, and regenerate the catalog.

The shared server factory runs once per HTTP request and once per stdio connection. Keep registration free of I/O. There is no MCP session store or client-specific state.

The client [exchanges credentials](https://developers.coconutsoftware.com/docs/v2/api/authentication) at `https://{subdomain}.coconutcalendar.com/auth/token` on first use. It shares an in-memory bearer token and concurrent refreshes within the process. API requests stay under `https://{subdomain}.coconutcalendar.com/api/v2/` and have a 30-second timeout per HTTP attempt. A 401 invalidates the token. Only GET requests retry once. Rate-limit errors carry the upstream `Retry-After` value when present. Keep credentials, tokens, request bodies, and responses out of logs.
