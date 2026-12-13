import {
  auditEvents as defaultAuditEvents,
  defaultSettings,
  incidents as defaultIncidents,
  integrations as defaultIntegrations,
  knowledgeDocs as defaultKnowledgeDocs,
  permissions as defaultPermissions,
} from './mocks'
import type {
  AuditEvent,
  ConversationMessage,
  ConversationSession,
  EvidenceCardItem,
  HypothesisItem,
  Incident,
  IncidentStatus,
  IntegrationItem,
  InvestigationContext,
  KnowledgeDoc,
  PermissionRequest,
  PermissionStatus,
  WorkspaceSettings,
} from './types'

/**
 * Backend integration boundary:
 * Set `VITE_API_BASE_URL` when connecting your FastAPI / database backend.
 * Until then, all services persist state cleanly in browser localStorage.
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) || ''
export const IS_REMOTE_BACKEND = Boolean(API_BASE_URL)

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  if (!API_BASE_URL) {
    throw new Error('Remote backend URL is not configured (running in local demo mode).')
  }
  const res = await fetch(`${API_BASE_URL}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  })
  if (!res.ok) {
    throw new Error(`Backend request failed (${res.status} ${res.statusText})`)
  }
  return (await res.json()) as T
}

const KEYS = {
  conversations: 'ops-mate-conversations-v1',
  activeConversation: 'ops-mate-active-conversation-v1',
  incidents: 'ops-mate-incidents-v1',
  permissions: 'ops-mate-permissions-v1',
  audit: 'ops-mate-audit-v1',
  knowledge: 'ops-mate-knowledge-v1',
  integrations: 'ops-mate-integrations-v1',
  settings: 'ops-mate-settings-v1',
} as const

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWrite<T>(key: string, value: T) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota errors in restricted/incognito environments
  }
}

export function makeId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`
}

function utcTimestampNow() {
  return new Date().toISOString().slice(11, 19) + ' UTC'
}

function getActorName(): string {
  return settingsService.get().displayName || 'Maya Chen'
}

// ============================================================================
// Audit Service
// ============================================================================
export const auditService = {
  list(): AuditEvent[] {
    const items = safeRead<AuditEvent[]>(KEYS.audit, [])
    if (!items.length) {
      safeWrite(KEYS.audit, defaultAuditEvents)
      return defaultAuditEvents
    }
    return items
  },
  append(input: Omit<AuditEvent, 'id' | 'timestamp'>): AuditEvent[] {
    const current = this.list()
    const maxNum = current.reduce((max, item) => {
      const m = item.id.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 7742)
    const nextEvent: AuditEvent = {
      id: `AUD-${maxNum + 1}`,
      timestamp: utcTimestampNow(),
      ...input,
    }
    const next = [nextEvent, ...current]
    safeWrite(KEYS.audit, next)
    return next
  },
  toCsv(events: AuditEvent[]): string {
    const header = ['ID', 'Timestamp', 'Actor', 'Action', 'Resource', 'Incident', 'Result']
    const escape = (val: string) => `"${val.replaceAll('"', '""')}"`
    const rows = events.map((e) =>
      [e.id, e.timestamp, e.actor, e.action, e.resource, e.incident, e.result].map(escape).join(','),
    )
    return [header.join(','), ...rows].join('\n')
  },
}

// ============================================================================
// Incident Service
// ============================================================================
export const incidentService = {
  list(): Incident[] {
    const items = safeRead<Incident[]>(KEYS.incidents, [])
    if (!items.length) {
      safeWrite(KEYS.incidents, defaultIncidents)
      return defaultIncidents
    }
    return items
  },
  create(
    input: Pick<Incident, 'title' | 'service' | 'environment' | 'platform' | 'severity'> & {
      evidenceSummary?: string
    },
  ): Incident[] {
    const current = this.list()
    const maxNum = current.reduce((max, item) => {
      const m = item.id.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 14)
    const id = `INC-${new Date().getFullYear()}-${String(maxNum + 1).padStart(3, '0')}`
    const created: Incident = {
      id,
      title: input.title.trim(),
      service: input.service.trim() || 'api-gateway',
      environment: input.environment,
      platform: input.platform,
      severity: input.severity,
      status: 'Open',
      detected: utcTimestampNow().slice(0, 9),
      owner: getActorName(),
      hypothesis: 'Initial triage in progress',
      confidence: 45,
      evidenceSummary:
        input.evidenceSummary?.trim() ||
        `Incident opened for ${input.service} in ${input.environment} (${input.platform}).`,
      suggestedResolution: 'Open Agent Workspace to analyze logs and rank root-cause hypotheses.',
      timeline: [
        {
          time: utcTimestampNow().slice(0, 9),
          title: 'Incident created',
          detail: `${getActorName()} reported ${input.severity} issue on ${input.service}`,
        },
      ],
    }
    const next = [created, ...current]
    safeWrite(KEYS.incidents, next)
    auditService.append({
      actor: getActorName(),
      action: 'Created incident record',
      resource: `${created.service} / ${created.environment.toLowerCase()}`,
      incident: created.id,
      result: 'Success',
    })
    return next
  },
  updateStatus(id: string, status: IncidentStatus): Incident[] {
    const current = this.list()
    const next = current.map((item) =>
      item.id === id
        ? {
            ...item,
            status,
            timeline: [
              {
                time: utcTimestampNow().slice(0, 9),
                title: `Status changed to ${status}`,
                detail: `Updated by ${getActorName()}`,
              },
              ...(item.timeline || []),
            ],
          }
        : item,
    )
    safeWrite(KEYS.incidents, next)
    auditService.append({
      actor: getActorName(),
      action: `Updated incident status to ${status}`,
      resource: id,
      incident: id,
      result: 'Success',
    })
    return next
  },
}

// ============================================================================
// Permission Service
// ============================================================================
export const permissionService = {
  list(): PermissionRequest[] {
    const items = safeRead<PermissionRequest[]>(KEYS.permissions, [])
    if (!items.length) {
      safeWrite(KEYS.permissions, defaultPermissions)
      return defaultPermissions
    }
    return items
  },
  create(input: Omit<PermissionRequest, 'id' | 'status'>): PermissionRequest[] {
    const current = this.list()
    const maxNum = current.reduce((max, item) => {
      const m = item.id.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 8841)
    const id = `REQ-${maxNum + 1}`
    const created: PermissionRequest = { id, status: 'Pending', ...input }
    const next = [created, ...current]
    safeWrite(KEYS.permissions, next)
    auditService.append({
      actor: getActorName(),
      action: 'Requested execution approval',
      resource: input.resource,
      incident: input.incident,
      result: 'Success',
    })
    return next
  },
  decide(id: string, status: PermissionStatus): PermissionRequest[] {
    const current = this.list()
    const target = current.find((item) => item.id === id)
    const next = current.map((item) => (item.id === id ? { ...item, status } : item))
    safeWrite(KEYS.permissions, next)
    if (target) {
      auditService.append({
        actor: getActorName(),
        action:
          status === 'Approved'
            ? 'Approved permission request'
            : status === 'Denied'
              ? 'Denied permission request'
              : 'Requested clarification on permission',
        resource: target.resource,
        incident: target.incident,
        result: status === 'Denied' ? 'Denied' : 'Success',
      })
    }
    return next
  },
}

// ============================================================================
// Knowledge Service
// ============================================================================
export const knowledgeService = {
  list(): KnowledgeDoc[] {
    const items = safeRead<KnowledgeDoc[]>(KEYS.knowledge, [])
    if (!items.length) {
      safeWrite(KEYS.knowledge, defaultKnowledgeDocs)
      return defaultKnowledgeDocs
    }
    return items
  },
  upload(input: Pick<KnowledgeDoc, 'title' | 'category' | 'summary' | 'content'>): KnowledgeDoc[] {
    const current = this.list()
    const maxNum = current.reduce((max, item) => {
      const m = item.id.match(/(\d+)$/)
      return m ? Math.max(max, Number(m[1])) : max
    }, 104)
    const wordCount = Math.max(1, input.content.trim().split(/\s+/).length)
    const created: KnowledgeDoc = {
      id: `DOC-${maxNum + 1}`,
      title: input.title.trim(),
      category: input.category,
      status: 'Indexed',
      chunks: String(Math.max(12, wordCount * 2)),
      updatedAt: 'Just now',
      summary: input.summary.trim() || 'Uploaded operational runbook for simulated agent retrieval.',
      content: input.content.trim(),
    }
    const next = [created, ...current]
    safeWrite(KEYS.knowledge, next)
    auditService.append({
      actor: getActorName(),
      action: 'Uploaded knowledge document',
      resource: created.title,
      incident: 'Knowledge Base',
      result: 'Success',
    })
    return next
  },
}

// ============================================================================
// Integration Service
// ============================================================================
export const integrationService = {
  list(): IntegrationItem[] {
    const items = safeRead<IntegrationItem[]>(KEYS.integrations, [])
    if (!items.length) {
      safeWrite(KEYS.integrations, defaultIntegrations)
      return defaultIntegrations
    }
    return items
  },
  saveConfig(id: string, endpointHint: string, connect: boolean): IntegrationItem[] {
    const current = this.list()
    const target = current.find((item) => item.id === id)
    const next = current.map((item) =>
      item.id === id
        ? {
            ...item,
            endpointHint,
            status: connect ? ('Connected' as const) : ('Configure' as const),
            sync: connect ? 'Just now' : 'Disconnected',
          }
        : item,
    )
    safeWrite(KEYS.integrations, next)
    if (target) {
      auditService.append({
        actor: getActorName(),
        action: connect ? `Connected ${target.name} integration` : `Disconnected ${target.name} integration`,
        resource: endpointHint || target.name,
        incident: 'Integrations',
        result: 'Success',
      })
    }
    return next
  },
  addCustom(name: string, detail: string, endpointHint: string): IntegrationItem[] {
    const current = this.list()
    const clean = name.trim()
    const created: IntegrationItem = {
      id: makeId('int'),
      name: clean,
      detail: detail.trim() || 'Custom observability & telemetry connector',
      status: 'Connected',
      icon: clean.slice(0, 2).toUpperCase(),
      sync: 'Just now',
      endpointHint: endpointHint.trim(),
    }
    const next = [created, ...current]
    safeWrite(KEYS.integrations, next)
    auditService.append({
      actor: getActorName(),
      action: `Added ${clean} integration`,
      resource: endpointHint || clean,
      incident: 'Integrations',
      result: 'Success',
    })
    return next
  },
}

// ============================================================================
// Settings Service
// ============================================================================
export const settingsService = {
  get(): WorkspaceSettings {
    const stored = safeRead<Partial<WorkspaceSettings>>(KEYS.settings, {})
    return { ...defaultSettings, ...stored }
  },
  save(partial: Partial<WorkspaceSettings>): WorkspaceSettings {
    const next = { ...this.get(), ...partial }
    safeWrite(KEYS.settings, next)
    return next
  },
}

// ============================================================================
// Agent Conversation Service
// ============================================================================
function readSessions(): ConversationSession[] {
  return safeRead<ConversationSession[]>(KEYS.conversations, [])
}

function writeSessions(sessions: ConversationSession[]) {
  safeWrite(KEYS.conversations, sessions)
}

function defaultContext(): InvestigationContext {
  return {
    incidentId: 'INC-2026-001',
    incidentTitle: 'Production API experiencing repeated Kubernetes pod restarts',
    platform: 'Kubernetes',
    environment: 'Production',
    logs: '08:31 UTC revision 42 deployed\n08:42 UTC pod restarts detected\n3 pods entering CrashLoopBackOff',
    evidence: [
      'Revision 42 changed the liveness probe timeout',
      '18 restarts across 3 pods in 12 minutes',
      'Database timeout rate remained at 2.4%',
    ],
    findings: ['Application configuration issue is the leading simulated hypothesis'],
    stageIndex: 4,
  }
}

function defaultEvidenceCards(context: InvestigationContext): {
  evidenceItems: EvidenceCardItem[]
  hypotheses: HypothesisItem[]
} {
  if (context.incidentId === 'INC-2026-001') {
    return {
      evidenceItems: [
        { title: 'Deployment delta', detail: 'revision 42 introduced LivenessProbe timeout change', source: 'GitHub · 08:31 UTC' },
        { title: 'Restart evidence', detail: '18 restarts across 3 pods in 12 minutes', source: 'Kubernetes · Live metrics' },
        { title: 'Database signal', detail: 'Connection timeout rate: 2.4%, no outage', source: 'Prometheus · p95' },
      ],
      hypotheses: [
        { title: 'Application configuration issue', confidence: '68%', note: 'Strong evidence' },
        { title: 'Database connectivity failure', confidence: '21%', note: 'Weak correlation' },
        { title: 'Memory exhaustion', confidence: '11%', note: 'No OOM evidence' },
      ],
    }
  }
  const logLines = context.logs.split('\n').filter(Boolean)
  return {
    evidenceItems: [
      {
        title: `${context.platform} signal`,
        detail: logLines[0] || `Active telemetry collected for ${context.incidentId}`,
        source: `${context.platform} · ${context.environment}`,
      },
      {
        title: 'Log correlation',
        detail: logLines[1] || `${logLines.length} retained log line(s) inspected`,
        source: 'Log Analyzer · Simulated',
      },
      {
        title: 'Boundary check',
        detail: 'Least-privilege read-only inspection active',
        source: 'Permission Policy',
      },
    ],
    hypotheses: [
      { title: context.findings[0] || 'Configuration / runtime regression', confidence: '64%', note: 'Primary retained signal' },
      { title: 'Downstream dependency latency', confidence: '24%', note: 'Secondary correlation' },
      { title: 'Resource exhaustion', confidence: '12%', note: 'Low probability' },
    ],
  }
}

function initialSession(): ConversationSession {
  const context = defaultContext()
  const { evidenceItems, hypotheses } = defaultEvidenceCards(context)
  return {
    id: 'INV-' + makeId('2026').toUpperCase(),
    title: 'Production API restarts',
    context,
    status: 'Ready',
    archived: false,
    updatedAt: new Date().toISOString(),
    messages: [
      {
        id: makeId('MSG'),
        role: 'agent',
        text: 'I found a strong configuration-related signal for INC-2026-001. Pod restarts began 11 minutes after revision 42 was deployed. What evidence would you like to inspect first?',
        createdAt: new Date().toISOString(),
        evidence: true,
        evidenceItems,
        hypotheses,
      },
    ],
  }
}

function createResponse(context: InvestigationContext, history: ConversationMessage[], latestMessage: string) {
  const turn = history.filter((message) => message.role === 'user').length
  const normalized = latestMessage.toLowerCase()
  const logsLower = context.logs.toLowerCase()
  const hasOom = normalized.includes('oom') || normalized.includes('memory') || logsLower.includes('oom')
  const hasTimeout = normalized.includes('timeout') || normalized.includes('latency') || logsLower.includes('timeout')

  if (normalized.includes('log') || normalized.includes('error') || normalized.includes('crash')) {
    const firstLog = context.logs.split('\n').filter(Boolean)[0] || 'retained telemetry'
    return `Reviewing the retained ${context.platform} logs for ${context.incidentId} (${context.environment}). Highlighted entry: "${firstLog}". I would correlate container startup events, probe thresholds, and recent deployment deltas before proposing a remediation.`
  }
  if (normalized.includes('rollback') || normalized.includes('revert')) {
    return `A rollback for ${context.incidentId} remains a permission-gated operation. I have preserved the ${context.environment} ${context.platform} boundary. Next safe step: compare the active revision against the last healthy release, then submit a request in Permission Center for explicit approval.`
  }
  if (normalized.includes('database') || normalized.includes('postgres') || normalized.includes('sql')) {
    return `Database diagnostics in ${context.environment}: connection pool pressure appears secondary compared to the primary ${context.platform} workload signal for ${context.incidentId}. Keeping DB metrics attached while validating application configuration.`
  }
  if (hasOom) {
    return `Memory analysis for ${context.incidentId}: checking cgroup OOMKill events and heap RSS trends in ${context.platform}. If no OOMKilled exit code (137) is present in retained logs, configuration or probe timeouts remain more likely.`
  }
  if (hasTimeout) {
    return `Timeout & latency check for ${context.incidentId}: observing upstream/probe timeout behavior in ${context.environment}. I recommend verifying readiness/liveness timeout budgets against p95 startup duration.`
  }
  if (normalized.includes('why') || normalized.includes('explain')) {
    return `Hypothesis ranking for ${context.incidentId} combines retained ${context.platform} logs (${context.logs.split('\n').filter(Boolean).length} lines) across ${turn} turn(s) of investigation. Confidence scores are simulated to reflect evidence alignment.`
  }
  return `Incorporated your input into turn ${turn} for ${context.incidentId} (${context.environment} · ${context.platform}). Primary focus remains "${context.incidentTitle}". Ask about logs, database signals, memory, or rollback approval to continue.`
}

export interface ConversationService {
  list(): ConversationSession[]
  getActive(): ConversationSession
  setActive(id: string): ConversationSession
  updateContext(sessionId: string, context: Partial<InvestigationContext>): ConversationSession
  create(context?: Partial<InvestigationContext>): ConversationSession
  send(sessionId: string, text: string): Promise<ConversationSession>
  archive(sessionId: string): ConversationSession[]
}

export const conversationService: ConversationService = {
  list() {
    let sessions = readSessions()
    if (!sessions.length) {
      sessions = [initialSession()]
      writeSessions(sessions)
    }
    return sessions
  },
  getActive() {
    const sessions = this.list()
    const activeId = localStorage.getItem(ACTIVE_KEY)
    const active =
      sessions.find((session) => session.id === activeId && !session.archived) ||
      sessions.find((session) => !session.archived)
    if (active) return active
    const fresh = initialSession()
    const next = [fresh, ...sessions]
    writeSessions(next)
    localStorage.setItem(ACTIVE_KEY, fresh.id)
    return fresh
  },
  setActive(id) {
    localStorage.setItem(ACTIVE_KEY, id)
    return this.getActive()
  },
  updateContext(sessionId, context) {
    const sessions = readSessions()
    const index = sessions.findIndex((session) => session.id === sessionId)
    if (index < 0) throw new Error('Conversation session not found')
    sessions[index] = {
      ...sessions[index],
      context: { ...sessions[index].context, ...context },
      updatedAt: new Date().toISOString(),
    }
    writeSessions(sessions)
    return sessions[index]
  },
  create(contextOverrides) {
    const sessions = this.list()
    const base = defaultContext()
    const context: InvestigationContext = {
      ...base,
      incidentId: contextOverrides?.incidentId ?? base.incidentId,
      incidentTitle: contextOverrides?.incidentTitle ?? base.incidentTitle,
      platform: contextOverrides?.platform ?? base.platform,
      environment: contextOverrides?.environment ?? base.environment,
      logs: contextOverrides?.logs ?? 'Waiting for pasted error logs or telemetry...',
      evidence: contextOverrides?.evidence ?? ['Session initialized in read-only mode'],
      findings: contextOverrides?.findings ?? ['Awaiting primary log correlation'],
      stageIndex: contextOverrides?.stageIndex ?? 1,
    }
    const { evidenceItems, hypotheses } = defaultEvidenceCards(context)
    const session: ConversationSession = {
      id: 'INV-' + makeId('2026').toUpperCase(),
      title: context.incidentTitle,
      context,
      status: 'Ready',
      archived: false,
      updatedAt: new Date().toISOString(),
      messages: [
        {
          id: makeId('MSG'),
          role: 'agent',
          text: `Investigation ${context.incidentId} is ready in ${context.environment} (${context.platform}). Paste logs or ask a question to begin.`,
          createdAt: new Date().toISOString(),
          evidence: true,
          evidenceItems,
          hypotheses,
        },
      ],
    }
    const next = [session, ...sessions]
    writeSessions(next)
    localStorage.setItem(ACTIVE_KEY, session.id)
    auditService.append({
      actor: getActorName(),
      action: 'Started agent investigation',
      resource: `${context.platform} / ${context.environment.toLowerCase()}`,
      incident: context.incidentId,
      result: 'Success',
    })
    return session
  },
  async send(sessionId, text) {
    const sessionsBefore = readSessions()
    const indexBefore = sessionsBefore.findIndex((session) => session.id === sessionId)
    if (indexBefore < 0) throw new Error('Conversation session not found')

    const userMessage: ConversationMessage = {
      id: makeId('MSG'),
      role: 'user',
      text,
      createdAt: new Date().toISOString(),
    }
    sessionsBefore[indexBefore] = {
      ...sessionsBefore[indexBefore],
      messages: [...sessionsBefore[indexBefore].messages, userMessage],
      status: 'Thinking',
      updatedAt: new Date().toISOString(),
    }
    writeSessions(sessionsBefore)

    await new Promise((resolve) => setTimeout(resolve, 650))

    // Re-read latest sessions after async wait to avoid clobbering concurrent context edits
    const sessionsAfter = readSessions()
    const indexAfter = sessionsAfter.findIndex((session) => session.id === sessionId)
    if (indexAfter < 0) throw new Error('Conversation session was removed')

    const latestSession = sessionsAfter[indexAfter]
    const responseText = createResponse(latestSession.context, latestSession.messages, text)
    const agentMessage: ConversationMessage = {
      id: makeId('MSG'),
      role: 'agent',
      text: responseText,
      createdAt: new Date().toISOString(),
    }
    const updatedSession: ConversationSession = {
      ...latestSession,
      messages: [...latestSession.messages, agentMessage],
      status: 'Ready',
      updatedAt: new Date().toISOString(),
    }
    sessionsAfter[indexAfter] = updatedSession
    writeSessions(sessionsAfter)
    return updatedSession
  },
  archive(sessionId) {
    const sessions = readSessions().map((session) =>
      session.id === sessionId ? { ...session, archived: true, status: 'Archived' as const } : session,
    )
    writeSessions(sessions)
    const nextActive = sessions.find((session) => !session.archived)
    if (nextActive) localStorage.setItem(ACTIVE_KEY, nextActive.id)
    return sessions
  },
}

const ACTIVE_KEY = KEYS.activeConversation
