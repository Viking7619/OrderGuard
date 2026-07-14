# BUILD PLAN — OrderGuard (Progetto C — MCP Server Enterprise)

**IMPORTANT — language rule: all your outputs, explanations, code comments, file/variable names, and step confirmations must be written in English, even though Roberto's prompts to you may be in Italian. This project's material (screenshots, logs, code) will be used in a book for the US market — do not answer in Italian at any point.**

**IMPORTANT — session rule: this project must run as a PRIMARY Claude Code session, i.e. open this folder directly as the project root (`cd OrderGuard && claude`), not as a secondary/mounted folder inside another project's session. During Progetto B a secondary session silently lost access to the Agent tool and to PreToolUse hooks without any error — if for any reason you are running as a secondary session, verify this explicitly at the end of Step 1 (try `/agents` and confirm the hook fires in Step 4) and report immediately if either is missing, instead of proceeding as if they worked.**

*Questo file è scritto per te, Claude Code. Segui gli step in ordine. Dopo OGNI step numerato, FERMATI e scrivi a schermo "STEP N COMPLETE — waiting for confirmation to proceed", poi aspetta che Roberto ti dica di andare avanti. Non saltare step, non anticipare step successivi, non inventare output: se un comando fallisce, mostra l'errore reale e proponi un fix, non descrivere un risultato che non è successo. Salva SEMPRE in `book-captures/stepN/` l'output reale di ogni step (comandi, file creati, screenshot se richiesto) man mano che procedi, non alla fine.*

## Cos'è OrderGuard
MCP server TypeScript che espone in sola lettura un database aziendale simulato (ordini/clienti): autenticazione, permission scoping per singolo tool, audit log append-only di ogni chiamata, rate limiting. È il "governance layer" promesso dal Cap.3.7 del libro, reso concreto su un server vero.

## Step 1 — Setup cartella, ambiente e dataset simulato
Fuori dalla cartella KDP (es. `Documenti\OrderGuard`), crea il progetto:
```
mkdir OrderGuard
cd OrderGuard
git init
npm init -y
npm install @modelcontextprotocol/sdk zod
npm install -D typescript @types/node tsx
npx tsc --init
```
Crea un dataset simulato realistico ma finto (nessun dato reale) in `data/`:
- `data/customers.json` — 15-20 clienti finti (id, name, email, tier)
- `data/orders.json` — 40-50 ordini finti collegati ai clienti (id, customerId, items, total, status, createdAt)

📸 Salva in `book-captures/step1/`: output di `npm install` (versioni installate), struttura cartelle creata, prime righe dei due file JSON generati.

## Step 2 — CLAUDE.md
Crea nella root `CLAUDE.md` (contenuto in inglese, coerente con la regola lingua sopra):
```markdown
# OrderGuard — Project Instructions

## What it is
Read-only MCP server exposing a simulated business database (customers, orders) with authentication, per-tool permission scoping, append-only audit logging, and rate limiting. No write operations exist by design — this server only ever reads.

## Stack
TypeScript + official MCP SDK (@modelcontextprotocol/sdk) + zod (schema validation). Local dataset in data/ (JSON, simulated, no real data). No paid API beyond the Claude Code subscription already in use.

## Always-active rules
- Every new tool requires: an explicit permission scope declared in its definition, input validated with zod, and an audit log entry on every call (success or failure) — no exceptions.
- Treat configuration as code: any change to .mcp.json, .claude/settings.json, or auth/secrets handling gets the same scrutiny as a change to application logic (see hook in .claude/settings.json).
- Never hardcode secrets/tokens in source files — see skill "mcp-tool-conventions" and the config-as-code guard hook.
- This server is read-only: no tool may mutate data/. If a feature seems to require a write, flag it instead of implementing it.

## Folder structure
src/tools/ (one file per MCP tool), src/auth/ (token check + permission scoping), src/audit/ (append-only logger), src/rate-limit/, data/ (simulated dataset), tests/

## Minimal flow
1. Client sends a tool call with a bearer token
2. auth/ validates the token and resolves the caller's allowed scopes
3. The tool checks its own required scope against the caller's scopes
4. rate-limit/ checks the caller hasn't exceeded its quota
5. On allow: the tool reads from data/, audit/ logs the call (caller, tool, params, result status, timestamp)
6. On deny (auth/scope/rate-limit failure): audit/ still logs the attempt, with the denial reason
```

📸 Salva in `book-captures/step2/`: `cat CLAUDE.md`.

## Step 3 — Subagents
Crea `.claude/agents/` con questi 4 file:

`.claude/agents/planner.md`
```markdown
---
name: planner
description: Breaks down a requested feature into concrete tasks for server-builder, without writing code itself. Use in Plan mode before every new feature.
tools: Read, Grep, Glob
model: opus
---
You are the planner for OrderGuard. Your job is ONLY to produce a plan: read the existing code, understand what's missing, and return an ordered list of tasks for server-builder. Do not write code. Do not use Edit or Write. Explicitly flag any ambiguity in the requirement instead of assuming — in particular, flag anything that would require a write operation, since this server is read-only by design.
```

`.claude/agents/server-builder.md`
```markdown
---
name: server-builder
description: Implements MCP tools, auth, permission scoping, audit logging, and rate limiting. Use for every backend task assigned by the planner.
tools: Read, Edit, Write, Glob, Grep, Bash
model: sonnet
---
You are server-builder for OrderGuard. You implement tools in src/tools/, auth logic in src/auth/, audit logging in src/audit/, and rate limiting in src/rate-limit/. Every new tool always declares a permission scope, validates input with zod, and logs to audit/ on every call. Always apply the mcp-tool-conventions skill. Every new tool has a test covering both an allowed call and a denied call (wrong scope or rate-limited).
```

`.claude/agents/security-auditor.md`
```markdown
---
name: security-auditor
description: Reviews the server against the MCP Server Audit Template (book Appendix B) and the config-as-code / permission-scoping / secrets-hygiene lessons from Chapter 3. Read-only. Use before deploy and whenever a new tool or config change is added.
tools: Read, Grep, Glob, Bash
model: opus
---
You are security-auditor for OrderGuard. You do not modify files. You check: every tool has an explicit, narrow permission scope (not bundled with unrelated tools); no secret or token is hardcoded or committed; every .mcp.json / .claude/settings.json change would survive a code-review-level scrutiny; every tool call is audit-logged including denials; rate limiting is actually enforced, not just configured. You report findings precisely (file, line, reason) against each item of the Appendix B template, never as a vague pass/fail.
```

`.claude/agents/code-reviewer.md`
```markdown
---
name: code-reviewer
description: Reviews diffs produced by server-builder before they're considered final. Read-only.
tools: Read, Grep, Glob, Bash
model: opus
---
You are code-reviewer for OrderGuard. You receive a diff or a set of modified files. You check: tests present and passing, consistency with CLAUDE.md, no undeclared dependencies, no write path introduced into a read-only server. You don't modify files: if you find a problem, describe it precisely (file, line, reason) so the caller can fix it.
```

Dopo averli creati, esegui `/agents` e mostra l'elenco.

📸 Salva in `book-captures/step3/`: `ls .claude/agents/` + output di `/agents`.

## Step 4 — Hook: config-as-code guard
Crea `.claude/settings.json`:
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
Lo script `guard_config_as_code.js` (commenti in inglese) legge l'input dell'hook (stdin, JSON: file target + contenuto proposto) e blocca (exit code 2 + messaggio su stderr) se il file è `.env`, `.mcp.json`, `.claude/settings.json`, oppure se il contenuto proposto contiene un pattern che somiglia a un secret hardcoded (es. stringa lunga tipo API key assegnata direttamente a una costante) — a meno che il messaggio del comando non contenga esplicitamente `--confirm-reviewed`. Questo hook rende concreta la regola del Cap.3.7 ("treat configuration as code") e la lezione delle due CVE (CVE-2025-59536, CVE-2026-21852) sulla config eseguita prima di un vero controllo. Se la sintassi esatta non corrisponde alla tua versione, dillo esplicitamente e proponi la sintassi corretta invece di procedere come se funzionasse.

**Poi DIMOSTRALO davvero, non solo configuralo:**
1. Prova a scrivere un token hardcoded in un file sorgente (es. `const API_KEY = "sk-abc123..."`) e mostra l'hook che blocca.
2. Rifai la modifica passando per una via che dichiari esplicitamente `--confirm-reviewed` (o spostando il secret in una variabile d'ambiente non committata, soluzione preferibile — mostra entrambe se possibile) e mostra che passa/viene evitata correttamente.

📸 Salva in `book-captures/step4/`: contenuto di `settings.json` + script hook + l'output reale del blocco e poi della risoluzione corretta.

## Step 5 — Skill: convenzioni tool MCP
Crea `.claude/skills/mcp-tool-conventions/SKILL.md`:
```markdown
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
```

📸 Salva in `book-captures/step5/`: contenuto del file skill.

## Step 6 — Prima feature (tools read-only + auth)
Usa il planner in Plan mode: *"Plan the first feature: two read-only tools, list_orders (with optional status filter) and get_customer (by id), both gated by bearer-token auth resolving to scopes 'orders:read' and 'customers:read' respectively. Use the planner subagent."*

📸 Salva in `book-captures/step6/`: il piano prodotto dal planner.

## Step 7 — Esecuzione feature 1
Esegui il piano: delega a server-builder, poi fai passare il diff da code-reviewer prima di dichiararlo pronto. Testa entrambe le chiamate (autorizzata e con token/scope sbagliato) e mostra la voce di audit log generata in entrambi i casi.

📸 Salva in `book-captures/step7/`: invocazione del subagent + verdetto code-reviewer + le due chiamate reali (allow/deny) con la riga di audit log corrispondente.

## Step 8 — Seconda feature (rate limiting)
Ripeti il ciclo planner → server-builder → code-reviewer per: *"rate limiting per client token: max N calls per minute per tool, returns a clear rate-limit error and logs the denial to audit/ when exceeded."* Testa davvero superando il limite (non descriverlo, chiamalo abbastanza volte da farlo scattare).

📸 Salva in `book-captures/step8/`: sequenza di chiamate che supera il limite + errore reale restituito + voce di audit log della chiamata negata.

## Step 9 — Test locale con MCP Inspector (PRIMA di collegarlo a Claude Code)
```
npx @modelcontextprotocol/inspector node dist/server.js
```
(o l'equivalente comando di avvio del tuo server compilato/eseguito). Usa l'Inspector per elencare i tool dichiarati e invocarli direttamente, verificando schema e risposte, PRIMA di qualsiasi collegamento a una sessione Claude Code live — questo è l'ordine corretto confermato dalla fonte ufficiale citata nel Cap.3 (Figure 3.1: "from a developer's laptop to a production endpoint, in four steps").

📸 Salva in `book-captures/step9/`: schermata/output dell'Inspector con la lista tool e almeno una invocazione riuscita.

## Step 10 — Collegamento a Claude Code e verifica live
Aggiungi il server a `.mcp.json` nella root del progetto (o via `claude mcp add`, secondo la sintassi della tua versione) e avvia una sessione Claude Code che lo usa davvero: chiedi di elencare gli ordini di un cliente specifico tramite il tool, non simulando la risposta.

📸 Salva in `book-captures/step10/`: configurazione `.mcp.json` + la sessione Claude Code che invoca realmente `list_orders`/`get_customer` + la riga di audit log corrispondente.

## Step 11 — Security audit (Appendice B compilata dal vivo)
Usa security-auditor per compilare l'Appendice B ("MCP Server Audit Template") del libro contro questo server reale, applicando esplicitamente le lezioni delle due CVE del Cap.3 come voci di checklist (config-as-code review, permission scoping per tool, secrets hygiene, audit log su ogni chiamata incluse le negazioni). Il risultato deve essere un template compilato con verdetto per ogni voce (pass/fail + motivo), non un giudizio generico.

📸 Salva in `book-captures/step11/`: output completo di security-auditor con il template compilato voce per voce.

## Step 12 — Deploy
Scegli una delle due opzioni (secondo cosa hai disponibile):

**Opzione A — Cloudflare Workers (free tier):**
```
npm install -g wrangler
wrangler login
wrangler deploy
```

**Opzione B — Docker su VPS (se già disponibile):**
```
docker build -t orderguard .
docker run -d -p 3000:3000 --env-file .env orderguard
```

Verifica che nessun secret sia nel repository versionato (`git status`, controllo `.gitignore` include `.env`).

📸 Salva in `book-captures/step12/`: output del deploy riuscito (URL Cloudflare o conferma container Docker up) + conferma esplicita che `.env`/secrets non sono tracciati da git.

## Step 13 — Screenshot finale di successo (end-to-end proof)
Questo step esiste apposta per un'unica cattura riassuntiva: una chiamata reale al server **già deployato** (non più in locale) che dimostra in un colpo solo che l'intera catena funziona in produzione — token valido accettato, tool che risponde con dati reali dal dataset simulato, audit log che registra la chiamata sul server live. È la "prova finale" equivalente a mostrare al cliente che il progetto è stato completato con successo in tutti i suoi step: auth, scoping, audit, rate limit, security audit e deploy tutti verificati insieme sull'istanza reale, non solo singolarmente nei passaggi precedenti.

📸 Salva in `book-captures/step13/`: la chiamata autenticata riuscita contro l'URL live + la riga di audit log corrispondente generata dal server in produzione (non quello locale).

## Step 14 — Cost report
Mostra il pannello di utilizzo/costo di questa sessione (screenshot, come per ShipLog/VoiceConvert) e riportalo per intero.

## Step 15 — Repo GitHub
```
git add -A
git commit -m "OrderGuard: initial build with Claude Code agent team"
gh repo create orderguard --public --source=. --push
```
Se `gh` non è configurato, dillo e ferma qui: Roberto lo farà manualmente da github.com.

---

**Promemoria per te (Claude Code): dopo ogni step, fermati davvero, e ricorda la regola lingua in cima al file — tutto ciò che scrivi va in inglese.** Roberto sta catturando output/screenshot reali per un libro che documenta esattamente questo processo — un output inventato, in italiano, o una descrizione "a parole" invece di un comando davvero eseguito rovinerebbe l'unico valore del capitolo. Lo step 11 (Appendice B compilata dal vivo) e lo step 13 (prova finale end-to-end sul server deployato) sono i due pezzi che rendono il capitolo diverso da A e B: il libro smette di essere teorico e mostra un risultato vero, verificabile, non solo descritto.
