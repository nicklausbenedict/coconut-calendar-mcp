# Security policy

## Report a vulnerability

If you discover a security issue in Coconut Calendar MCP, please report it privately, even though the project is closed to public contributions.

1. Use [GitHub's private vulnerability reporting form](https://github.com/nicklausbenedict/coconut-calendar-mcp/security/advisories/new) if available.
2. If the form is unavailable, contact a maintainer privately. If you have no private contact and issues are enabled, open an issue asking only for a private security contact. Keep all vulnerability details out of public issues, discussions, and pull requests.

Include the affected commit or version, Node.js version, transport, relevant tool names, expected behavior, observed behavior, and potential impact. Provide minimal reproduction steps using synthetic data and a mock or authorized test environment.

Remove credentials, bearer tokens, passwords, tenant identifiers, signed links, and customer data from all examples, logs, and screenshots. Never send an environment file. If credentials were exposed, revoke or rotate them promptly through the appropriate account administrator.

## Operating the server

- Use stdio or a trusted local machine. The HTTP endpoint binds to loopback and has no caller authentication. Do not expose it through a public tunnel or reverse proxy.
- Enable only the tool groups you need. Keep read-only mode enabled unless the agent needs to make changes. Ordinary writes can cancel appointments, change roles, and set passwords even with destructive tools disabled.
- Treat tool results as sensitive. A connected MCP client may send appointment records, contact details, or form-prefill URLs to an AI provider. Review the client's data handling and your authorization before connecting a live tenant.
