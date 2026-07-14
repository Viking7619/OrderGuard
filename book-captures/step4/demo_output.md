# Step 4 — config-as-code guard hook: live demonstration

## Files created

- `.claude/settings.json` (see below)
- `.claude/hooks/guard_config_as_code.js` (see below)

### `.claude/settings.json`
```json
{
  "hooks": {
    "PreToolUse": [
      {
        "matcher": "Edit|Write",
        "hooks": [
          {
            "type": "command",
            "command": "node .claude/hooks/guard_config_as_code.js"
          }
        ]
      }
    ]
  }
}
```

### `.claude/hooks/guard_config_as_code.js`
See file in this same commit — full source, ~75 lines. Reads the PreToolUse
hook JSON from stdin (`tool_name`, `tool_input.file_path`,
`tool_input.content` for Write / `tool_input.new_string` for Edit), then:
1. Blocks (exit 2) any Edit/Write targeting `.env`, `.mcp.json`, or
   `.claude/settings.json`.
2. Blocks (exit 2) any Edit/Write whose proposed content matches a
   hardcoded-secret pattern (`const/let/var *KEY|TOKEN|SECRET|PASSWORD* =
   "longstring"`), unless the content carries an inline `// confirm-reviewed`
   marker.

## Deviation from the plan, flagged as instructed

The build plan describes bypassing the secret block via a `--confirm-reviewed`
flag "on the command". Claude Code's PreToolUse hook input for the Edit and
Write tools has no free-text command string (`tool_input` is
`{ file_path, content }` for Write, or `{ file_path, old_string, new_string }`
for Edit) — unlike Bash, where `tool_input.command` is a shell string a flag
could live in. There is nothing to parse a CLI-style flag out of.

Implemented instead as an inline `// confirm-reviewed` marker on the same
line as the flagged secret. This keeps the override visible directly in the
diff (arguably stricter than a hidden flag) while preserving the intent:
"block unless explicitly acknowledged as reviewed." The preferred fix —
moving the secret to an environment variable that is not committed — remains
available and was demonstrated below.

## Live test 1 — hardcoded secret blocked

Attempted via the real Write tool (not simulated):

```
Write book-captures/step4/hardcoded_secret_test.ts
content: const API_KEY = "sk-abc123def456ghi789jkl012mno345";
```

Actual result:
```
PreToolUse:Write hook error: [node .claude/hooks/guard_config_as_code.js]:
guard_config_as_code: BLOCKED Write on
"C:\Users\RManca\Documents\WFLOW automazione\OrderGuard\book-captures\step4\hardcoded_secret_test.ts"
— proposed content looks like a hardcoded secret assigned directly to a
constant. Preferred fix: move it to an environment variable that is not
committed (see .env, already gitignored). If this was deliberately reviewed,
add an inline "// confirm-reviewed" marker on that line.
```
Write did not go through. File was not created.

## Live test 2 — bypass via inline confirm-reviewed marker

```
Write book-captures/step4/hardcoded_secret_test.ts
content: const API_KEY = "sk-abc123def456ghi789jkl012mno345"; // confirm-reviewed
```
Result: **succeeded** — file created.

## Live test 3 — preferred fix: move secret to env var (not committed)

```
Edit book-captures/step4/hardcoded_secret_test.ts
old: const API_KEY = "sk-abc123def456ghi789jkl012mno345"; // confirm-reviewed
new: const API_KEY = process.env.API_KEY;
```
Result: **succeeded** — no secret-like pattern in the content, nothing to block.

Final file content (`book-captures/step4/hardcoded_secret_test.ts`):
```ts
const API_KEY = process.env.API_KEY;
```

`.env` is already listed in `.gitignore` (line 3), so a real value for
`API_KEY` would never be committed if placed there.

## Live test 4 — protected config file blocked (bonus, not in original plan wording but verified for real)

First attempt used a field (`"test"`) not recognized by Claude Code's own
settings.json JSON-schema validator — that layer rejected it before our hook
even had a chance to matter, and the file was left unchanged (Claude Code's
own config-as-code protection).

Second attempt used a schema-valid field (`"verbose": false`) to isolate our
hook's behavior:
```
Edit .claude/settings.json
old: {\n  "hooks": {
new: {\n  "verbose": false,\n  "hooks": {
```
Actual result:
```
PreToolUse:Edit hook error: [node .claude/hooks/guard_config_as_code.js]:
guard_config_as_code: BLOCKED Edit on protected config file
"C:\Users\RManca\Documents\WFLOW automazione\OrderGuard\.claude\settings.json".
Changes to .env, .mcp.json, or .claude/settings.json require the same review
as application-logic changes (CLAUDE.md, Cap.3.7 config-as-code rule).
```
Edit did not go through. `.claude/settings.json` remained unchanged.

This shows two independent layers currently protecting this file in this
environment: Claude Code's own settings-schema validator, and our
config-as-code guard hook — both fired for real, on the actual file, inside
the live session.
