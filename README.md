# OPS//MATE

OPS//MATE is a portfolio-grade autonomous SRE incident intelligence frontend. It demonstrates an operational SaaS experience for incident investigation, least-privilege permissioning, knowledge access, integrations, audit history, and multi-turn agent conversations.

> Current status: frontend-only demo. Every incident, response, evidence item, integration, permission decision, and execution result is simulated.

## Technology stack

- React 19
- TypeScript
- Vite
- React Router
- Framer Motion
- Lucide React
- Recharts
- Browser localStorage

## Run locally

Requirements:

- Node.js 20 or later
- npm

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, normally `http://127.0.0.1:5173/`.

Build and preview:

```bash
npm run build
npm run preview
```

The production output is written to `dist/`.

## Implemented routes

- `/` Command Center
- `/agent` Agent Workspace
- `/incidents` Incident Center
- `/permissions` Permission Center
- `/knowledge` Knowledge Base
- `/integrations` Integrations
- `/audit` Audit Logs
- `/settings` Settings

## Main capabilities

- Persistent sidebar, breadcrumbs, environment selector, notifications, and theme switching
- Responsive desktop and mobile layouts
- Simulated operational dashboard with KPIs and charts
- Incident filtering and incident detail context
- Permission review, approval, denial, and confirmation modal
- Knowledge document library and upload previews
- Integration connection/configuration demonstrations
- Audit filtering and result records
- Profile, workspace, appearance, security, and policy settings
- Persistent multi-investigation agent conversations
- Typing indicator, duplicate-send prevention, Enter/Shift+Enter behavior, archive confirmation

## Agent conversation architecture

The conversation UI uses typed `ConversationSession` records in `src/types.ts`.

The replaceable mock service in `src/services.ts` provides:

- `list()`
- `getActive()`
- `setActive()`
- `updateContext()`
- `create()`
- `send()`
- `archive()`

Browser storage keys:

- `ops-mate-conversations-v1`: complete sessions and messages
- `ops-mate-active-conversation-v1`: active investigation ID

This provides persistence across refreshes and route navigation without a database or backend.

## Public demo tunnel

A temporary Cloudflare tunnel can expose the local Vite server:

```powershell
& "C:\Program Files (x86)\cloudflared\cloudflared.exe" tunnel --url http://127.0.0.1:5175
```

Quick `trycloudflare.com` URLs are temporary and can change or expire. They are suitable for demonstration, not production hosting.

Vite accepts tunnel hostnames through `server.allowedHosts: true` in `vite.config.ts`. This setting is appropriate for temporary development exposure only.

For stable public access, use a deployed build behind a hosting provider or a named Cloudflare tunnel with DNS and HTTPS.

## Verification evidence

Verified successfully:

- `npm run build`
- Multi-turn browser test with five consecutive user messages
- Original plus ten chronological message records remained visible
- Conversation content remained visible after refresh
- Conversation content remained visible after leaving and returning to `/agent`
- Production TypeScript and Vite compilation

Expected residual result:

- Chart bundle size warning is informational
- No real infrastructure operations are possible
- No real model, credentials, or backend is connected

## Security and demo boundaries

- No credentials are collected or stored
- No shell commands execute in the browser
- No Kubernetes, AWS, database, or rollback operations execute
- Confidence scores and evidence are explicitly simulated
- Approval actions only update frontend demo state

## Recommended next phase

1. FastAPI backend with typed REST and WebSocket endpoints
2. PostgreSQL persistence for users, incidents, conversations, findings, and audit records
3. LangGraph investigation workflow with explicit state nodes
4. Ollama or hosted model integration behind server-side configuration
5. pgvector knowledge retrieval and source citations
6. Kubernetes, AWS, Prometheus, Grafana, and GitHub read-only connectors
7. OAuth/OIDC authentication and workspace authorization
8. Least-privilege tool policies and human approval enforcement
9. Secure incident tool execution with audit, rollback, expiry, and validation
10. CI/CD, container image, health checks, metrics, logs, and production deployment
