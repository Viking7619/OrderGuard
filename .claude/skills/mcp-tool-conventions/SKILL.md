---
name: mcp-tool-conventions
description: Conventions for every new MCP tool exposed by OrderGuard — scoping, validation, logging.
---
Every tool:
- Declares an explicit permission scope (e.g. "orders:read", "customers:read") — never a bundled/generic scope
- Validates all input with a zod schema before touching data/
- Logs every call to audit/ (caller, tool, params with PII redacted, result status, timestamp), including denied calls
- Is read-only: no tool writes to data/ under any circumstance
- Has a test covering one allowed call and one denied call
