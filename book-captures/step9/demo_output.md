# Step 9 — MCP Inspector verification (before any Claude Code live connection)

Used the MCP Inspector's `--cli` mode (non-interactive, scriptable) against
the real compiled server (`dist/server.js`) over stdio — this is the correct
order per Cap.3 Figure 3.1: verify with the Inspector before wiring into a
live Claude Code session.

## `tools/list` — both declared tools with real zod-derived JSON schemas

Full output in `inspector_tools_list.txt`. Both tools present:
- `get_customer` — requires `token` + `id`, both `minLength: 1`.
- `list_orders` — requires `token`; optional `status` restricted to the enum
  `pending | processing | shipped | delivered | cancelled`.

## `tools/call get_customer` — real invocation, real success

Full output in `inspector_call_get_customer.txt`. Called with a
`customers:read`-scoped demo token and `id=cust_003`:
```json
{"content":[{"type":"text","text":"{\"id\":\"cust_003\",\"name\":\"Sophia Chen\",\"email\":\"sophia.chen@example.com\",\"tier\":\"platinum\"}"}],"isError":false}
```

## `tools/call list_orders` — real invocation, real success

Full output in `inspector_call_list_orders.txt`. Called with an
`orders:read`-scoped demo token and `status=shipped`: returned 6 matching
orders (ord_0002, ord_0023, ord_0024, ord_0027, ord_0032, ord_0035),
`isError:false`.

Both calls exercised the full live auth -> scope -> rate-limit -> read ->
audit flow against the real dataset, through the Inspector, not simulated.
