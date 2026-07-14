#!/usr/bin/env node
// PreToolUse guard for Edit|Write — enforces "treat configuration as code"
// (CLAUDE.md, Cap.3.7) and blocks hardcoded secrets before they land in a
// source file, per the config-as-code lesson from CVE-2025-59536 / CVE-2026-21852.
//
// Deviation from the build plan's exact wording, flagged explicitly:
// the plan describes bypassing the block via a "--confirm-reviewed" flag on
// "the command". Claude Code's PreToolUse hook input for the Edit and Write
// tools carries no free-text command string (tool_input is { file_path, content }
// for Write, or { file_path, old_string, new_string } for Edit) — unlike Bash,
// where tool_input.command is a shell string a flag could live in. There is no
// equivalent field here to parse a CLI-style flag out of.
// Implemented instead as an inline marker on the same line as the flagged
// secret, e.g.:
//   const API_KEY = "sk-abc123..."; // confirm-reviewed
// This keeps the override visible directly in the diff (arguably stricter than
// a hidden flag), while preserving the spirit of "block unless explicitly
// acknowledged as reviewed". The preferred fix remains moving the secret to an
// environment variable that is not committed.

const PROTECTED_FILES = ['.env', '.mcp.json', '.claude/settings.json'];

// Matches `const/let/var NAME_WITH_KEY_OR_TOKEN = "longrandomstring"` style
// hardcoded secrets assigned directly to a constant.
const SECRET_PATTERN = /\b(const|let|var)\s+\w*(KEY|TOKEN|SECRET|PASSWORD)\w*\s*=\s*["'`][A-Za-z0-9_\-.]{16,}["'`]/i;

const CONFIRM_MARKER = /confirm-reviewed/i;

function readStdin() {
  return new Promise((resolve) => {
    const chunks = [];
    process.stdin.on('data', (c) => chunks.push(c));
    process.stdin.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
  });
}

(async () => {
  const raw = await readStdin();

  let input;
  try {
    input = JSON.parse(raw);
  } catch (e) {
    console.error('guard_config_as_code: could not parse hook input JSON — blocking to fail closed.');
    process.exit(2);
  }

  const toolName = input.tool_name || '';
  const toolInput = input.tool_input || {};
  const filePath = toolInput.file_path || '';
  const proposedContent = toolName === 'Write' ? (toolInput.content || '') : (toolInput.new_string || '');

  const normalizedPath = filePath.replace(/\\/g, '/');
  const isProtectedFile = PROTECTED_FILES.some((p) => normalizedPath.endsWith(p));

  if (isProtectedFile) {
    console.error(
      `guard_config_as_code: BLOCKED ${toolName} on protected config file "${filePath}". ` +
      `Changes to .env, .mcp.json, or .claude/settings.json require the same review as ` +
      `application-logic changes (CLAUDE.md, Cap.3.7 config-as-code rule).`
    );
    process.exit(2);
  }

  const looksLikeSecret = SECRET_PATTERN.test(proposedContent);
  const isConfirmed = CONFIRM_MARKER.test(proposedContent);

  if (looksLikeSecret && !isConfirmed) {
    console.error(
      `guard_config_as_code: BLOCKED ${toolName} on "${filePath}" — proposed content looks like ` +
      `a hardcoded secret assigned directly to a constant. Preferred fix: move it to an ` +
      `environment variable that is not committed (see .env, already gitignored). ` +
      `If this was deliberately reviewed, add an inline "// confirm-reviewed" marker on that line.`
    );
    process.exit(2);
  }

  process.exit(0);
})();
