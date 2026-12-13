export type Severity = 'Critical' | 'High' | 'Medium' | 'Low'
export type IncidentStatus = 'Open' | 'Investigating' | 'Awaiting Approval' | 'Resolved' | 'Failed'
export type EnvironmentName = 'Production' | 'Staging' | 'Development'
export type PlatformName = 'Kubernetes' | 'Docker' | 'AWS/EKS' | 'Prometheus' | 'Other'

export interface IncidentTimelineItem {
  time: string
  title: string
  detail: string
}

export interface Incident {
  id: string
  title: string
  service: string
  environment: EnvironmentName
  platform: PlatformName | string
  severity: Severity
  status: IncidentStatus
  detected: string
  owner: string
  hypothesis?: string
  confidence?: number
  evidenceSummary?: string
  suggestedResolution?: string
  timeline?: IncidentTimelineItem[]
}

export type PermissionStatus = 'Pending' | 'Approved' | 'Denied' | 'Clarification Requested'

export interface PermissionDetails {
  accessRequired: string
  whyRequired: string
  agentAction: string
  risks: string
  reversible: string
}

export interface PermissionRequest {
  id: string
  incident: string
  agent: string
  resource: string
  operation: string
  risk: 'Low' | 'Medium' | 'High' | 'Critical'
  reason: string
  status: PermissionStatus
  expires: string
  details?: PermissionDetails
}

export interface AuditEvent {
  id: string
  timestamp: string
  actor: string
  action: string
  resource: string
  incident: string
  result: 'Success' | 'Denied' | 'Failed'
}

export type KnowledgeCategory = 'Kubernetes' | 'AWS' | 'SOPs' | 'Incident Reports' | 'Internal Documentation'

export interface KnowledgeDoc {
  id: string
  title: string
  category: KnowledgeCategory
  status: 'Indexed' | 'Processing' | 'Uploaded'
  chunks: string
  updatedAt: string
  summary: string
  content: string
}

export interface IntegrationItem {
  id: string
  name: string
  detail: string
  status: 'Connected' | 'Configure'
  icon: string
  sync: string
  endpointHint?: string
}

export type ThemePreference = 'dark' | 'light' | 'system'
export type DensityMode = 'Comfortable' | 'Compact'

export interface WorkspaceSettings {
  displayName: string
  email: string
  workspaceName: string
  defaultEnvironment: EnvironmentName
  theme: ThemePreference
  density: DensityMode
  notifyCritical: boolean
  notifyApprovals: boolean
  agentAutoCollect: boolean
  agentRequireApproval: boolean
  modelProvider: 'Ollama (Local)' | 'OpenAI-Compatible' | 'Gemini (Cloud)'
  modelName: string
  sessionTimeoutMinutes: number
  requireMfaForHighRisk: boolean
  readOnlyDefault: boolean
}

export type ConversationRole = 'user' | 'agent'
export type ConversationStatus = 'Ready' | 'Thinking' | 'Archived'

export interface EvidenceCardItem {
  title: string
  detail: string
  source: string
}

export interface HypothesisItem {
  title: string
  confidence: string
  note: string
}

export interface ConversationMessage {
  id: string
  role: ConversationRole
  text: string
  createdAt: string
  evidence?: boolean
  evidenceItems?: EvidenceCardItem[]
  hypotheses?: HypothesisItem[]
}

export interface InvestigationContext {
  incidentId: string
  incidentTitle: string
  platform: PlatformName
  environment: EnvironmentName
  logs: string
  evidence: string[]
  findings: string[]
  stageIndex?: number
}

export interface ConversationSession {
  id: string
  title: string
  context: InvestigationContext
  messages: ConversationMessage[]
  status: ConversationStatus
  updatedAt: string
  archived: boolean
}
