import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import {
  Activity,
  Bell,
  BookOpen,
  Bot,
  ChevronDown,
  ChevronLeft,
  CircleCheck,
  Command,
  Download,
  FileText,
  Gauge,
  LayoutDashboard,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Terminal,
  X,
  Plus,
  Upload,
  SlidersHorizontal,
  Check,
  Clock3,
  AlertTriangle,
  Server,
  Box,
  ExternalLink,
  Send,
  Paperclip,
  RotateCcw,
} from 'lucide-react'
import {
  auditService,
  conversationService,
  incidentService,
  integrationService,
  knowledgeService,
  permissionService,
  settingsService,
} from './services'
import type {
  AuditEvent,
  ConversationSession,
  EnvironmentName,
  Incident,
  IncidentStatus,
  IntegrationItem,
  KnowledgeCategory,
  KnowledgeDoc,
  PermissionRequest,
  PermissionStatus,
  PlatformName,
  Severity,
  ThemePreference,
  WorkspaceSettings,
} from './types'

const nav = [
  ['Command Center', '/', LayoutDashboard],
  ['Agent Workspace', '/agent', Bot],
  ['Incident Center', '/incidents', AlertTriangle],
  ['Permission Center', '/permissions', ShieldCheck],
  ['Knowledge Base', '/knowledge', BookOpen],
  ['Integrations', '/integrations', Command],
  ['Audit Logs', '/audit', FileText],
  ['Settings', '/settings', Settings],
] as const

const ENVIRONMENTS: EnvironmentName[] = ['Production', 'Staging', 'Development']

function Badge({ children, tone = 'violet' }: { children: React.ReactNode; tone?: string }) {
  return <span className={`badge ${tone}`}>{children}</span>
}

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return 'OP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function resolveTheme(pref: ThemePreference): 'dark' | 'light' {
  if (pref === 'system') {
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  }
  return pref
}

export default function App() {
  const [collapsed, setCollapsed] = useState(false)
  const [mobile, setMobile] = useState(false)
  const [toast, setToast] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [notifOpen, setNotifOpen] = useState(false)
  const [notifReadIds, setNotifReadIds] = useState<string[]>([])

  // Shared persistent state across routes
  const [settings, setSettings] = useState<WorkspaceSettings>(() => settingsService.get())
  const [env, setEnv] = useState<EnvironmentName>(() => settingsService.get().defaultEnvironment)
  const [incidents, setIncidents] = useState<Incident[]>(() => incidentService.list())
  const [permissions, setPermissions] = useState<PermissionRequest[]>(() => permissionService.list())
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>(() => auditService.list())
  const [knowledgeDocs, setKnowledgeDocs] = useState<KnowledgeDoc[]>(() => knowledgeService.list())
  const [integrations, setIntegrations] = useState<IntegrationItem[]>(() => integrationService.list())

  const location = useLocation()
  const navigate = useNavigate()
  const title = nav.find((x) => x[1] === location.pathname)?.[0] || 'Command Center'
  const notify = (message: string) => setToast(message)
  const refreshAudit = useCallback(() => setAuditEvents(auditService.list()), [])

  // Apply resolved theme and density
  useEffect(() => {
    const apply = () => {
      document.documentElement.dataset.theme = resolveTheme(settings.theme)
      document.documentElement.dataset.density = settings.density.toLowerCase()
    }
    apply()
    if (settings.theme !== 'system' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [settings.theme, settings.density])

  // Auto-dismiss toast
  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(''), 2800)
    return () => clearTimeout(t)
  }, [toast])

  // Global Cmd/Ctrl+K shortcut for search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((open) => !open)
      } else if (e.key === 'Escape') {
        setSearchOpen(false)
        setNotifOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const effectiveTheme = resolveTheme(settings.theme)

  const toggleTopbarTheme = () => {
    const nextTheme: ThemePreference = effectiveTheme === 'dark' ? 'light' : 'dark'
    const updated = settingsService.save({ theme: nextTheme })
    setSettings(updated)
    notify(`Switched to ${nextTheme} theme`)
  }

  const cycleEnvironment = () => {
    const idx = ENVIRONMENTS.indexOf(env)
    const next = ENVIRONMENTS[(idx + 1) % ENVIRONMENTS.length]
    setEnv(next)
    notify(`Active workspace environment: ${next}`)
  }

  const updateSettings = (partial: Partial<WorkspaceSettings>) => {
    const updated = settingsService.save(partial)
    setSettings(updated)
    if (partial.defaultEnvironment) {
      setEnv(partial.defaultEnvironment)
    }
  }

  const resetDemoData = () => {
    localStorage.clear()
    const freshSettings = settingsService.get()
    setSettings(freshSettings)
    setEnv(freshSettings.defaultEnvironment)
    setIncidents(incidentService.list())
    setPermissions(permissionService.list())
    setAuditEvents(auditService.list())
    setKnowledgeDocs(knowledgeService.list())
    setIntegrations(integrationService.list())
    setNotifReadIds([])
    notify('Demo workspace reset to initial state')
  }

  const notifications = useMemo(() => {
    const list: { id: string; title: string; detail: string; route: string; tone: string }[] = []
    permissions
      .filter((p) => p.status === 'Pending')
      .forEach((p) => {
        list.push({
          id: `perm-${p.id}`,
          title: `Approval needed: ${p.operation}`,
          detail: `${p.incident} · ${p.resource} (${p.risk} risk)`,
          route: '/permissions',
          tone: 'amber',
        })
      })
    incidents
      .filter((i) => i.status !== 'Resolved' && (i.severity === 'Critical' || i.severity === 'High'))
      .forEach((i) => {
        list.push({
          id: `inc-${i.id}`,
          title: `${i.severity}: ${i.id}`,
          detail: i.title,
          route: `/incidents?id=${encodeURIComponent(i.id)}`,
          tone: i.severity === 'Critical' ? 'red' : 'amber',
        })
      })
    return list
  }, [permissions, incidents])

  const unreadCount = notifications.filter((n) => !notifReadIds.includes(n.id)).length

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const items: { id: string; type: string; title: string; subtitle: string; route: string }[] = []
    incidents.forEach((i) =>
      items.push({
        id: i.id,
        type: 'Incident',
        title: `${i.id} · ${i.title}`,
        subtitle: `${i.service} · ${i.environment} · ${i.status}`,
        route: `/incidents?id=${encodeURIComponent(i.id)}`,
      }),
    )
    knowledgeDocs.forEach((d) =>
      items.push({
        id: d.id,
        type: 'Knowledge',
        title: d.title,
        subtitle: `${d.category} · ${d.status}`,
        route: '/knowledge',
      }),
    )
    permissions.forEach((p) =>
      items.push({
        id: p.id,
        type: 'Permission',
        title: `${p.id} · ${p.operation}`,
        subtitle: `${p.incident} · ${p.status}`,
        route: '/permissions',
      }),
    )
    integrations.forEach((int) =>
      items.push({
        id: int.id,
        type: 'Integration',
        title: int.name,
        subtitle: `${int.detail} · ${int.status}`,
        route: '/integrations',
      }),
    )
    if (!q) return items.slice(0, 8)
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q),
    )
  }, [searchQuery, incidents, knowledgeDocs, permissions, integrations])

  return (
    <div className="app-shell">
      <aside className={`sidebar ${collapsed ? 'collapsed' : ''} ${mobile ? 'mobile-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            O<span>//</span>M
          </div>
          {!collapsed && (
            <div>
              <strong>
                OPS<span>//</span>MATE
              </strong>
              <small>AUTONOMOUS SRE</small>
            </div>
          )}
          <button className="icon-btn close-mobile" onClick={() => setMobile(false)} aria-label="Close navigation">
            <X size={18} />
          </button>
        </div>
        <nav>
          {nav.map(([label, path, Icon]) => (
            <NavLink
              key={path}
              to={path}
              end={path === '/'}
              onClick={() => setMobile(false)}
              title={collapsed ? label : ''}
            >
              <Icon size={18} />
              {!collapsed && <span>{label}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-foot">
          {!collapsed && (
            <div className="workspace">
              <div className="avatar">{getInitials(settings.displayName)}</div>
              <div>
                <strong>{settings.displayName}</strong>
                <small>Platform Engineer</small>
              </div>
            </div>
          )}
          <button
            className="icon-btn collapse"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronDown size={17} /> : <ChevronLeft size={17} />}
          </button>
        </div>
      </aside>
      {mobile && <div className="backdrop" onClick={() => setMobile(false)} />}
      <main>
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobile(true)} aria-label="Open navigation">
            <Menu size={19} />
          </button>
          <div className="breadcrumbs">
            <span>OPS//MATE</span>
            <b>/</b>
            <strong>{title}</strong>
          </div>
          <div className="top-actions">
            <button
              type="button"
              className="search search-trigger"
              onClick={() => setSearchOpen(true)}
              aria-label="Search incidents and evidence"
            >
              <Search size={16} />
              <span>Search incidents, docs...</span>
              <kbd>⌘ K</kbd>
            </button>
            <button
              className="environment"
              onClick={cycleEnvironment}
              title="Click to switch active environment"
            >
              <i /> {env} <ChevronDown size={13} />
            </button>
            <button className="agent-status" onClick={() => navigate('/agent')} title="Open Agent Workspace">
              <span />
              Agent online
            </button>
            <button className="icon-btn" onClick={toggleTopbarTheme} title="Toggle theme" aria-label="Toggle theme">
              {effectiveTheme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <div className="notif-wrap">
              <button
                className="icon-btn notification"
                onClick={() => setNotifOpen((open) => !open)}
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell size={18} />
                {unreadCount > 0 && <i />}
              </button>
              {notifOpen && (
                <div className="popover-panel">
                  <div className="popover-head">
                    <b>Notifications ({unreadCount} unread)</b>
                    <button
                      className="text-btn"
                      onClick={() => {
                        setNotifReadIds(notifications.map((n) => n.id))
                        notify('All notifications marked read')
                      }}
                    >
                      Mark read
                    </button>
                  </div>
                  <div className="popover-list">
                    {notifications.length === 0 ? (
                      <p className="empty-copy">No pending alerts or approvals.</p>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          className={`popover-item ${notifReadIds.includes(n.id) ? 'read' : ''}`}
                          onClick={() => {
                            setNotifReadIds((prev) => (prev.includes(n.id) ? prev : [...prev, n.id]))
                            setNotifOpen(false)
                            navigate(n.route)
                          }}
                        >
                          <Badge tone={n.tone}>{n.tone === 'red' ? 'Alert' : 'Action'}</Badge>
                          <div>
                            <b>{n.title}</b>
                            <small>{n.detail}</small>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>
        <div className="content">
          <Routes>
            <Route
              path="/"
              element={
                <CommandCenter
                  activeEnv={env}
                  incidents={incidents}
                  permissions={permissions}
                  auditEvents={auditEvents}
                  notify={notify}
                />
              }
            />
            <Route
              path="/agent"
              element={<AgentWorkspace incidents={incidents} notify={notify} onAuditChange={refreshAudit} />}
            />
            <Route
              path="/incidents"
              element={
                <IncidentCenter
                  activeEnv={env}
                  incidents={incidents}
                  setIncidents={setIncidents}
                  setPermissions={setPermissions}
                  notify={notify}
                  onAuditChange={refreshAudit}
                />
              }
            />
            <Route
              path="/permissions"
              element={
                <PermissionCenter
                  requests={permissions}
                  setRequests={setPermissions}
                  notify={notify}
                  onAuditChange={refreshAudit}
                />
              }
            />
            <Route
              path="/knowledge"
              element={
                <KnowledgeBase
                  docs={knowledgeDocs}
                  setDocs={setKnowledgeDocs}
                  notify={notify}
                  onAuditChange={refreshAudit}
                />
              }
            />
            <Route
              path="/integrations"
              element={
                <Integrations
                  items={integrations}
                  setItems={setIntegrations}
                  notify={notify}
                  onAuditChange={refreshAudit}
                />
              }
            />
            <Route path="/audit" element={<AuditLogs events={auditEvents} notify={notify} />} />
            <Route
              path="/settings"
              element={
                <SettingsPage
                  settings={settings}
                  onSave={updateSettings}
                  onResetDemo={resetDemoData}
                  notify={notify}
                />
              }
            />
          </Routes>
        </div>
      </main>

      <AnimatePresence>
        {searchOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
          >
            <motion.div
              className="modal search-modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="search-modal-head">
                <Search size={16} />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to incident, runbook, permission, or integration..."
                />
                <button className="icon-btn" onClick={() => setSearchOpen(false)}>
                  <X size={16} />
                </button>
              </div>
              <div className="search-results">
                {searchResults.length === 0 ? (
                  <p className="empty-copy">No matching workspace items for &ldquo;{searchQuery}&rdquo;.</p>
                ) : (
                  searchResults.map((res) => (
                    <button
                      key={`${res.type}-${res.id}`}
                      className="search-result-row"
                      onClick={() => {
                        setSearchOpen(false)
                        setSearchQuery('')
                        navigate(res.route)
                      }}
                    >
                      <Badge tone="violet">{res.type}</Badge>
                      <div>
                        <b>{res.title}</b>
                        <small>{res.subtitle}</small>
                      </div>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            className="toast"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
          >
            <CircleCheck size={17} />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function PageHeader({
  eyebrow,
  title,
  subtitle,
  action,
}: {
  eyebrow: string
  title: string
  subtitle: string
  action?: React.ReactNode
}) {
  return (
    <div className="page-head">
      <div>
        <p className="eyebrow">
          {eyebrow}
          <span>DEMO MODE</span>
        </p>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {action}
    </div>
  )
}

function CommandCenter({
  activeEnv,
  incidents,
  permissions,
  auditEvents,
  notify,
}: {
  activeEnv: EnvironmentName
  incidents: Incident[]
  permissions: PermissionRequest[]
  auditEvents: AuditEvent[]
  notify: (v: string) => void
}) {
  const [range, setRange] = useState<'7d' | '30d'>('7d')
  const navigate = useNavigate()

  const trend7d = [
    { n: 'Mon', v: 8 },
    { n: 'Tue', v: 12 },
    { n: 'Wed', v: 7 },
    { n: 'Thu', v: 16 },
    { n: 'Fri', v: 11 },
    { n: 'Sat', v: 5 },
    { n: 'Sun', v: 9 },
  ]
  const trend30d = [
    { n: 'W1', v: 34 },
    { n: 'W2', v: 29 },
    { n: 'W3', v: 41 },
    { n: 'W4', v: 24 },
  ]

  const activeCount = incidents.filter((i) => i.status !== 'Resolved').length
  const criticalCount = incidents.filter((i) => i.severity === 'Critical' && i.status !== 'Resolved').length
  const resolvedCount = 127 + incidents.filter((i) => i.status === 'Resolved').length
  const pendingApprovals = permissions.filter((p) => p.status === 'Pending').length
  const envIncidents = incidents.filter((i) => i.environment === activeEnv)

  const severityCounts = (['Critical', 'High', 'Medium', 'Low'] as const).map((sev) => ({
    label: sev,
    count: incidents.filter((i) => i.severity === sev).length,
    color:
      sev === 'Critical' ? '#f06a78' : sev === 'High' ? '#f5a85c' : sev === 'Medium' ? '#53a7ff' : '#72d69a',
  }))

  return (
    <>
      <PageHeader
        eyebrow={`OPERATIONS OVERVIEW · ${activeEnv.toUpperCase()}`}
        title="Good morning, Engineer."
        subtitle={`Monitoring ${envIncidents.length} active-env record(s) and ${pendingApprovals} pending approval(s).`}
        action={
          <button className="primary" onClick={() => navigate('/agent')}>
            <Plus size={16} /> New investigation
          </button>
        }
      />
      <div className="kpis">
        <KPI
          label="Active incidents"
          value={String(activeCount)}
          change={`${pendingApprovals} awaiting approval`}
          tone="red"
          icon={<AlertTriangle />}
        />
        <KPI
          label="Critical alerts"
          value={String(criticalCount)}
          change={criticalCount > 0 ? 'Requires review' : 'None open'}
          tone="amber"
          icon={<Bell />}
        />
        <KPI label="Mean time to resolution" value="18m" change="↓ 34%" tone="cyan" icon={<Clock3 />} />
        <KPI label="Infrastructure health" value="94.8%" change="All regions stable" tone="lime" icon={<Gauge />} />
        <KPI label="Resolved incidents" value={String(resolvedCount)} change="This month" tone="violet" icon={<CircleCheck />} />
        <KPI
          label="Agent investigations"
          value={String(conversationService.list().filter((s) => !s.archived).length)}
          change="Local memory active"
          tone="blue"
          icon={<Bot />}
        />
      </div>
      <div className="dashboard-grid">
        <Card className="span-8">
          <div className="card-head">
            <div>
              <p>{range === '7d' ? 'WEEKLY SIGNAL' : 'MONTHLY SIGNAL'}</p>
              <h3>Incident trend</h3>
            </div>
            <select value={range} onChange={(e) => setRange(e.target.value as '7d' | '30d')}>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>
          <div className="chart">
            <ResponsiveContainer>
              <AreaChart data={range === '7d' ? trend7d : trend30d}>
                <defs>
                  <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#7c5cff" stopOpacity=".35" />
                    <stop offset="1" stopColor="#7c5cff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <XAxis dataKey="n" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="v" stroke="#8b70ff" fill="url(#area)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card className="span-4">
          <div className="card-head">
            <div>
              <p>DISTRIBUTION</p>
              <h3>Severity (live queue)</h3>
            </div>
          </div>
          <div className="severity-list">
            {severityCounts.map((item) => (
              <div key={item.label}>
                <span>
                  <i style={{ background: item.color }} /> {item.label}
                </span>
                <b>{item.count}</b>
              </div>
            ))}
          </div>
        </Card>
        <Card className="span-5">
          <div className="card-head">
            <div>
              <p>LIVE FLEET</p>
              <h3>Service health</h3>
            </div>
            <Badge tone="lime">Healthy</Badge>
          </div>
          <div className="service-list">
            {[
              ['api-gateway', '3/3 replicas', 'lime'],
              ['checkout', '2/2 replicas', 'lime'],
              ['payment-worker', '5/6 replicas', 'amber'],
              ['postgres-primary', '1/1 replicas', 'lime'],
            ].map((x) => (
              <div key={x[0]}>
                <span>
                  <Server size={15} />
                  {x[0]}
                </span>
                <b className={x[2]}>{x[1]}</b>
              </div>
            ))}
          </div>
        </Card>
        <Card className="span-7">
          <div className="card-head">
            <div>
              <p>CAPACITY</p>
              <h3>Infrastructure utilization</h3>
            </div>
            <button
              className="text-btn"
              onClick={() => {
                notify('Opening cluster telemetry in Integrations')
                navigate('/integrations')
              }}
            >
              View metrics
            </button>
          </div>
          <div className="resource-bars">
            {[
              ['CPU', '68', 'violet'],
              ['Memory', '74', 'blue'],
              ['Disk', '42', 'lime'],
              ['Network', '31', 'cyan'],
            ].map(([l, v, t]) => (
              <div key={l}>
                <div>
                  <span>{l}</span>
                  <b>{v}%</b>
                </div>
                <i>
                  <span className={t} style={{ width: v + '%' }} />
                </i>
              </div>
            ))}
          </div>
        </Card>
        <Card className="span-7">
          <div className="card-head">
            <div>
              <p>ACTIVE QUEUE</p>
              <h3>Recent incidents</h3>
            </div>
            <button className="text-btn" onClick={() => navigate('/incidents')}>
              View all
            </button>
          </div>
          <div className="table-lite">
            {incidents.slice(0, 3).map((i) => (
              <button key={i.id} onClick={() => navigate(`/incidents?id=${encodeURIComponent(i.id)}`)}>
                <span className={`severity-dot ${i.severity.toLowerCase()}`} />
                <div>
                  <b>{i.title}</b>
                  <small>
                    {i.id} · {i.service} · {i.detected}
                  </small>
                </div>
                <Badge tone={i.status === 'Resolved' ? 'lime' : 'amber'}>{i.status}</Badge>
              </button>
            ))}
          </div>
        </Card>
        <Card className="span-5">
          <div className="card-head">
            <div>
              <p>AUTONOMOUS OPERATIONS</p>
              <h3>Recent activity</h3>
            </div>
          </div>
          <div className="timeline">
            {auditEvents.slice(0, 3).map((ev) => (
              <div key={ev.id}>
                <i />
                <span>
                  <small>{ev.timestamp}</small>
                  <b>
                    {ev.actor}: {ev.action}
                  </b>
                  <em>
                    {ev.incident} · {ev.resource}
                  </em>
                </span>
              </div>
            ))}
          </div>
        </Card>
        <Card className="span-12 quick">
          <div>
            <p>Quick action</p>
            <h3>Investigate an incident</h3>
            <span>Start with a log, deployment, or incident reference.</span>
          </div>
          <button className="primary" onClick={() => navigate('/agent')}>
            <Terminal size={16} /> Open agent workspace
          </button>
        </Card>
      </div>
    </>
  )
}

function KPI({
  label,
  value,
  change,
  tone,
  icon,
}: {
  label: string
  value: string
  change: string
  tone: string
  icon: React.ReactNode
}) {
  return (
    <Card className="kpi">
      <div className={`kpi-icon ${tone}`}>{icon}</div>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <small className={tone}>{change}</small>
      </div>
    </Card>
  )
}

function AgentWorkspace({
  incidents,
  notify,
  onAuditChange,
}: {
  incidents: Incident[]
  notify: (v: string) => void
  onAuditChange: () => void
}) {
  const stages = [
    'Understanding incident',
    'Collecting evidence',
    'Analyzing logs',
    'Checking possible causes',
    'Ranking hypotheses',
    'Requesting permission',
    'Executing approved remediation',
    'Validating result',
  ]
  const [searchParams, setSearchParams] = useSearchParams()
  const [message, setMessage] = useState('')
  const [session, setSession] = useState<ConversationSession>(() => {
    const incId = searchParams.get('incident')
    if (incId) {
      const target = incidents.find((i) => i.id === incId)
      if (target) {
        const existing = conversationService
          .list()
          .find((s) => !s.archived && s.context.incidentId === target.id)
        if (existing) {
          return conversationService.setActive(existing.id)
        }
        return conversationService.create({
          incidentId: target.id,
          incidentTitle: target.title,
          platform: (['Kubernetes', 'Docker', 'AWS/EKS', 'Prometheus', 'Other'].includes(target.platform)
            ? target.platform
            : 'Other') as PlatformName,
          environment: target.environment,
          logs: target.evidenceSummary || `Investigating ${target.service} (${target.id})`,
          findings: [target.hypothesis || 'Investigating initial signal'],
        })
      }
    }
    return conversationService.getActive()
  })
  const [sessions, setSessions] = useState<ConversationSession[]>(() =>
    conversationService.list().filter((item) => !item.archived),
  )
  const [archiveConfirm, setArchiveConfirm] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const contextLogRef = useRef<HTMLTextAreaElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const refreshSessions = () => setSessions(conversationService.list().filter((item) => !item.archived))

  // Clean up ?incident= param after deep-link initialization
  useEffect(() => {
    if (!searchParams.get('incident')) return
    onAuditChange()
    setSearchParams({}, { replace: true })
  }, [searchParams, onAuditChange, setSearchParams])

  // Auto-scroll messages when conversation grows or thinking state changes
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [session.messages.length, session.status, session.id])

  const updateSessionContext = (
    partial: Partial<{ platform: PlatformName; environment: EnvironmentName; logs: string; stageIndex: number }>,
  ) => {
    const updated = conversationService.updateContext(session.id, partial)
    setSession(updated)
    refreshSessions()
  }

  const send = async () => {
    const text = message.trim()
    if (!text || session.status === 'Thinking') return
    setMessage('')
    setSession((current) => ({ ...current, status: 'Thinking' }))
    try {
      const updated = await conversationService.send(session.id, text)
      setSession(updated)
      refreshSessions()
      notify('Agent response complete')
    } catch (error) {
      setSession((current) => ({ ...current, status: 'Ready' }))
      notify(error instanceof Error ? error.message : 'Unable to send message')
    }
  }

  const startInvestigation = () => {
    const allSessions = conversationService.list()
    const nextNum =
      allSessions.reduce((max, s) => {
        const m = s.context.incidentId.match(/(\d+)$/)
        return m ? Math.max(max, Number(m[1])) : max
      }, 14) + 1
    const created = conversationService.create({
      incidentId: `INC-${new Date().getFullYear()}-${String(nextNum).padStart(3, '0')}`,
      incidentTitle: 'New infrastructure investigation',
      platform: session.context.platform,
      environment: session.context.environment,
      logs: 'Awaiting pasted logs or incident telemetry...',
    })
    setSession(created)
    refreshSessions()
    onAuditChange()
    setMessage('')
    notify(`Investigation ${created.id} created`)
  }

  const switchSession = (id: string) => {
    const selected = conversationService.setActive(id)
    setSession(selected)
  }

  const archiveConversation = () => {
    conversationService.archive(session.id)
    const remaining = conversationService.list().filter((item) => !item.archived)
    if (remaining.length) {
      const next = conversationService.setActive(remaining[0].id)
      setSession(next)
      setSessions(remaining)
    } else {
      const created = conversationService.create()
      setSession(created)
      setSessions(conversationService.list().filter((item) => !item.archived))
      onAuditChange()
    }
    setArchiveConfirm(false)
    notify('Conversation archived')
  }

  const handleLogFileAttach = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      const content = String(reader.result || '').slice(0, 2000)
      const nextLogs = session.context.logs
        ? `${session.context.logs}\n--- ${file.name} ---\n${content}`
        : content
      updateSessionContext({ logs: nextLogs })
      notify(`Attached ${file.name} to retained logs`)
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const stage = session.context.stageIndex ?? 4
  const primaryHyp = session.messages.find((m) => m.hypotheses?.length)?.hypotheses?.[0]

  return (
    <>
      <PageHeader
        eyebrow="AUTONOMOUS INVESTIGATION"
        title="Agent Workspace"
        subtitle="Evidence-led diagnosis with explicit human approval."
        action={
          <Badge tone={session.status === 'Thinking' ? 'amber' : 'lime'}>
            <span className="pulse" />
            {session.status === 'Thinking' ? ' Agent thinking' : ' Agent ready'}
          </Badge>
        }
      />
      <div className="agent-grid">
        <aside className="agent-history">
          <button className="primary full" onClick={startInvestigation}>
            <Plus size={16} /> New investigation
          </button>
          <p>RECENT SESSIONS</p>
          {sessions.map((item) => (
            <button
              className={item.id === session.id ? 'active' : ''}
              key={item.id}
              onClick={() => switchSession(item.id)}
            >
              <small>{item.context.incidentId}</small>
              <b>{item.title}</b>
              <span>{item.status}</span>
            </button>
          ))}
        </aside>
        <section className="conversation">
          <div className="conversation-top">
            <div>
              <b>{session.context.incidentId}</b>
              <span>{session.title}</span>
            </div>
            <div>
              <select
                value={session.context.environment}
                onChange={(event) => updateSessionContext({ environment: event.target.value as EnvironmentName })}
                aria-label="Investigation environment"
              >
                <option>Development</option>
                <option>Staging</option>
                <option>Production</option>
              </select>
              <select
                value={session.context.platform}
                onChange={(event) => updateSessionContext({ platform: event.target.value as PlatformName })}
                aria-label="Investigation platform"
              >
                <option>Kubernetes</option>
                <option>Docker</option>
                <option>AWS/EKS</option>
                <option>Prometheus</option>
                <option>Other</option>
              </select>
            </div>
          </div>
          <div className="messages">
            {session.messages.map((item) => (
              <AgentMessage key={item.id} item={item} />
            ))}
            {session.status === 'Thinking' && (
              <motion.div className="typing-indicator" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }}>
                <Bot size={15} />
                <span>
                  <i />
                  <i />
                  <i />
                </span>
                <small>SRE Investigator is thinking</small>
              </motion.div>
            )}
            <div ref={messagesEndRef} />
          </div>
          <div className="agent-input">
            <textarea
              value={message}
              maxLength={4000}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void send()
                }
              }}
              placeholder="Ask a follow-up or paste an error log..."
            />
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.log,.json,.yaml,.yml,.md"
                style={{ display: 'none' }}
                onChange={handleLogFileAttach}
              />
              <button className="icon-btn" title="Attach log file" onClick={() => fileInputRef.current?.click()}>
                <Paperclip size={17} />
              </button>
              <button
                className="icon-btn"
                title="Edit investigation logs"
                onClick={() => contextLogRef.current?.focus()}
              >
                <Terminal size={17} />
              </button>
              <span>{message.length}/4000</span>
              <button className="primary" onClick={() => void send()} disabled={session.status === 'Thinking' || !message.trim()}>
                <Send size={15} /> Send
              </button>
            </div>
          </div>
        </section>
        <aside className="agent-context">
          <div className="context-head">
            <span>INVESTIGATION STATUS</span>
            <Badge tone={session.status === 'Thinking' ? 'amber' : 'lime'}>{session.status}</Badge>
          </div>
          <div className="context-block">
            <p>Detected platform</p>
            <b>
              <Box size={16} /> {session.context.platform}
            </b>
          </div>
          <div className="context-block">
            <p>Environment</p>
            <b>{session.context.environment}</b>
          </div>
          <div className="context-block">
            <p>Current hypothesis</p>
            <b>{primaryHyp?.title || session.context.findings[0] || 'Application configuration'}</b>
            <div className="confidence">
              <i style={{ width: primaryHyp?.confidence || '64%' }} />
            </div>
            <small>{primaryHyp?.confidence || '64%'} simulated confidence</small>
          </div>
          <div className="context-block">
            <p>Retained logs</p>
            <textarea
              ref={contextLogRef}
              className="context-log"
              value={session.context.logs}
              onChange={(event) => updateSessionContext({ logs: event.target.value })}
              aria-label="Investigation logs"
            />
          </div>
          <div className="context-block">
            <p>Agent progress</p>
            <div className="stages">
              {stages.map((item, index) => (
                <button
                  key={item}
                  className={index < stage ? 'done' : index === stage ? 'active' : ''}
                  onClick={() => updateSessionContext({ stageIndex: index })}
                >
                  <motion.i layout>{index < stage ? <Check size={11} /> : index + 1}</motion.i>
                  <span>{item}</span>
                </button>
              ))}
            </div>
          </div>
          <button className="archive-button" onClick={() => setArchiveConfirm(true)}>
            Archive conversation
          </button>
        </aside>
      </div>
      <AnimatePresence>
        {archiveConfirm && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setArchiveConfirm(false)}
          >
            <motion.div
              className="modal archive-modal"
              initial={{ scale: 0.96, y: 8 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(event) => event.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <small>{session.id}</small>
                  <h2>Archive this conversation?</h2>
                </div>
                <button className="icon-btn" onClick={() => setArchiveConfirm(false)}>
                  <X size={18} />
                </button>
              </div>
              <p className="archive-copy">
                The investigation and its messages will be archived. You can start a new investigation immediately.
              </p>
              <div className="modal-actions">
                <button onClick={() => setArchiveConfirm(false)}>Cancel</button>
                <button className="deny" onClick={archiveConversation}>
                  Archive
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function AgentMessage({ item }: { item: ConversationSession['messages'][number] }) {
  const { role, text, evidence, evidenceItems, hypotheses } = item
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={`message ${role}`}>
      <div className="message-head">
        {role === 'agent' ? <Bot size={16} /> : <div className="mini-avatar">YOU</div>}
        <b>{role === 'agent' ? 'SRE Investigator' : 'You'}</b>
        {role === 'agent' && <small>Simulated response</small>}
      </div>
      <p>{text}</p>
      {evidence && evidenceItems && hypotheses && (
        <>
          <div className="evidence-grid">
            {evidenceItems.map((ev) => (
              <Evidence key={ev.title} title={ev.title} detail={ev.detail} source={ev.source} />
            ))}
          </div>
          <div className="hypotheses">
            <h4>
              Ranked hypotheses <span>SIMULATED CONFIDENCE</span>
            </h4>
            {hypotheses.map((h, j) => (
              <div key={h.title}>
                <b>{j + 1}</b>
                <span>
                  {h.title}
                  <small>{h.note}</small>
                </span>
                <strong>{h.confidence}</strong>
              </div>
            ))}
          </div>
        </>
      )}
    </motion.div>
  )
}

function Evidence({ title, detail, source }: { title: string; detail: string; source: string }) {
  return (
    <div className="evidence">
      <div>
        <Activity size={14} />
        <b>{title}</b>
      </div>
      <p>{detail}</p>
      <small>{source}</small>
    </div>
  )
}

function IncidentCenter({
  activeEnv,
  incidents,
  setIncidents,
  setPermissions,
  notify,
  onAuditChange,
}: {
  activeEnv: EnvironmentName
  incidents: Incident[]
  setIncidents: React.Dispatch<React.SetStateAction<Incident[]>>
  setPermissions: React.Dispatch<React.SetStateAction<PermissionRequest[]>>
  notify: (v: string) => void
  onAuditChange: () => void
}) {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [severity, setSeverity] = useState('All')
  const [status, setStatus] = useState('All')
  const [onlyEnv, setOnlyEnv] = useState(false)
  const [manualSelectedId, setManualSelectedId] = useState<string>(() => incidents[0]?.id || '')
  const [createOpen, setCreateOpen] = useState(false)

  // New incident form state
  const [newTitle, setNewTitle] = useState('')
  const [newService, setNewService] = useState('api-gateway')
  const [newEnv, setNewEnv] = useState<EnvironmentName>(activeEnv)
  const [newPlatform, setNewPlatform] = useState<PlatformName>('Kubernetes')
  const [newSeverity, setNewSeverity] = useState<Severity>('High')
  const [newEvidence, setNewEvidence] = useState('')

  const selectedId = searchParams.get('id') || manualSelectedId
  const selectIncident = (id: string) => {
    setManualSelectedId(id)
    setSearchParams({ id }, { replace: true })
  }

  const filtered = incidents.filter((incident) => {
    const matchesSeverity = severity === 'All' || incident.severity === severity
    const matchesStatus = status === 'All' || incident.status === status
    const matchesEnv = !onlyEnv || incident.environment === activeEnv
    const matchesQuery = `${incident.title} ${incident.id} ${incident.service}`
      .toLowerCase()
      .includes(query.toLowerCase())
    return matchesSeverity && matchesStatus && matchesEnv && matchesQuery
  })

  const selected = incidents.find((i) => i.id === selectedId) || filtered[0] || incidents[0]

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTitle.trim()) return
    const next = incidentService.create({
      title: newTitle,
      service: newService,
      environment: newEnv,
      platform: newPlatform,
      severity: newSeverity,
      evidenceSummary: newEvidence,
    })
    setIncidents(next)
    selectIncident(next[0].id)
    onAuditChange()
    setNewTitle('')
    setNewEvidence('')
    setCreateOpen(false)
    notify(`Created ${next[0].id}`)
  }

  const handleStatusChange = (nextStatus: IncidentStatus) => {
    if (!selected) return
    const updated = incidentService.updateStatus(selected.id, nextStatus)
    setIncidents(updated)
    onAuditChange()
    notify(`${selected.id} marked ${nextStatus}`)
  }

  const requestApprovalForSelected = () => {
    if (!selected) return
    const nextPerms = permissionService.create({
      incident: selected.id,
      agent: 'SRE Investigator',
      resource: `${selected.service} / ${selected.environment.toLowerCase()}`,
      operation: `Remediation for ${selected.id}`,
      risk: selected.severity === 'Critical' ? 'High' : 'Medium',
      reason: selected.suggestedResolution || `Execute approved remediation on ${selected.service}.`,
      expires: '15 minutes',
      details: {
        accessRequired: `${selected.platform} read/write access scoped to ${selected.service} in ${selected.environment}.`,
        whyRequired: selected.evidenceSummary || selected.title,
        agentAction: selected.suggestedResolution || 'Apply guarded configuration remediation and verify pod health.',
        risks: 'Brief traffic shift during rollout verification.',
        reversible: 'Revert configuration delta to previous baseline.',
      },
    })
    setPermissions(nextPerms)
    const updatedIncidents = incidentService.updateStatus(selected.id, 'Awaiting Approval')
    setIncidents(updatedIncidents)
    onAuditChange()
    notify(`Approval request created for ${selected.id}`)
  }

  return (
    <>
      <PageHeader
        eyebrow="RESPONSE OPERATIONS"
        title="Incident Center"
        subtitle="Detect, investigate, and resolve production risk."
        action={
          <button className="primary" onClick={() => setCreateOpen(true)}>
            <Plus size={16} /> Create incident
          </button>
        }
      />
      <Card>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search incidents..." />
          </label>
          <select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Filter by severity">
            <option>All</option>
            <option>Critical</option>
            <option>High</option>
            <option>Medium</option>
            <option>Low</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option>All</option>
            <option>Open</option>
            <option>Investigating</option>
            <option>Awaiting Approval</option>
            <option>Resolved</option>
            <option>Failed</option>
          </select>
          <button
            className={onlyEnv ? 'chip active' : 'filter-btn'}
            onClick={() => setOnlyEnv((v) => !v)}
            title="Toggle active environment filter"
          >
            <SlidersHorizontal size={15} /> {onlyEnv ? `${activeEnv} only` : 'All envs'}
          </button>
          {(query || severity !== 'All' || status !== 'All' || onlyEnv) && (
            <button
              className="filter-btn"
              onClick={() => {
                setQuery('')
                setSeverity('All')
                setStatus('All')
                setOnlyEnv(false)
              }}
            >
              Reset
            </button>
          )}
        </div>
        <div className="incident-table">
          <div className="table-row header">
            <span>Incident</span>
            <span>Environment</span>
            <span>Severity</span>
            <span>Status</span>
            <span>Detected</span>
          </div>
          {filtered.length === 0 ? (
            <p className="empty-copy">No incidents match the current filters.</p>
          ) : (
            filtered.map((i) => (
              <button
                className={`table-row ${selected?.id === i.id ? 'selected-row' : ''}`}
                key={i.id}
                onClick={() => selectIncident(i.id)}
              >
                <span>
                  <small>{i.id}</small>
                  <b>{i.title}</b>
                </span>
                <span>{i.environment}</span>
                <span>
                  <Badge tone={i.severity === 'Critical' ? 'red' : i.severity === 'High' ? 'amber' : 'blue'}>
                    {i.severity}
                  </Badge>
                </span>
                <span>
                  <Badge tone={i.status === 'Resolved' ? 'lime' : i.status === 'Failed' ? 'red' : 'amber'}>
                    {i.status}
                  </Badge>
                </span>
                <span>{i.detected}</span>
              </button>
            ))
          )}
        </div>
      </Card>
      {selected && (
        <div className="incident-detail">
          <Card className="detail-main">
            <div className="card-head">
              <div>
                <p>SELECTED INCIDENT</p>
                <h3>
                  {selected.id} · {selected.title}
                </h3>
              </div>
              <Badge tone={selected.severity === 'Critical' ? 'red' : selected.severity === 'High' ? 'amber' : 'blue'}>
                {selected.severity}
              </Badge>
            </div>
            <div className="detail-meta">
              <span>
                <small>Affected service</small>
                <b>{selected.service}</b>
              </span>
              <span>
                <small>Environment</small>
                <b>{selected.environment}</b>
              </span>
              <span>
                <small>Platform</small>
                <b>{selected.platform}</b>
              </span>
              <span>
                <small>Detected</small>
                <b>{selected.detected}</b>
              </span>
            </div>
            <h4>Incident timeline</h4>
            <div className="timeline detail">
              {(selected.timeline && selected.timeline.length > 0
                ? selected.timeline
                : [{ time: selected.detected, title: 'Incident detected', detail: selected.title }]
              ).map((t, idx) => (
                <div key={`${t.time}-${idx}`}>
                  <i />
                  <span>
                    <small>{t.time}</small>
                    <b>{t.title}</b>
                    <em>{t.detail}</em>
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <Card className="detail-side">
            <p>ROOT-CAUSE HYPOTHESIS</p>
            <h3>{selected.hypothesis || 'Investigating primary signal'}</h3>
            <Badge tone="amber">Simulated {selected.confidence ?? 60}%</Badge>
            <h4>Evidence</h4>
            <div className="evidence compact">
              <b>Telemetry summary</b>
              <p>{selected.evidenceSummary || selected.title}</p>
            </div>
            <h4>Suggested resolution</h4>
            <p>{selected.suggestedResolution || 'Inspect logs in Agent Workspace and verify mitigation plan.'}</p>
            <div className="detail-actions">
              <button className="primary full" onClick={requestApprovalForSelected}>
                <ShieldCheck size={15} /> Request rollback approval
              </button>
              <button
                className="secondary-btn full"
                onClick={() => navigate(`/agent?incident=${encodeURIComponent(selected.id)}`)}
              >
                <Bot size={15} /> Investigate with Agent
              </button>
              {selected.status !== 'Resolved' && (
                <button className="secondary-btn full" onClick={() => handleStatusChange('Resolved')}>
                  <Check size={15} /> Mark resolved
                </button>
              )}
            </div>
          </Card>
        </div>
      )}

      <AnimatePresence>
        {createOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCreateOpen(false)}
          >
            <motion.form
              className="modal form-modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleCreate}
            >
              <div className="modal-head">
                <div>
                  <small>NEW INCIDENT RECORD</small>
                  <h2>Create incident</h2>
                </div>
                <button type="button" className="icon-btn" onClick={() => setCreateOpen(false)}>
                  <X size={18} />
                </button>
              </div>
              <div className="form-body">
                <label>
                  <span>Title</span>
                  <input
                    required
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="e.g. Redis cache evictions spiking in checkout"
                  />
                </label>
                <div className="form-row-2">
                  <label>
                    <span>Service</span>
                    <input value={newService} onChange={(e) => setNewService(e.target.value)} required />
                  </label>
                  <label>
                    <span>Severity</span>
                    <select value={newSeverity} onChange={(e) => setNewSeverity(e.target.value as Severity)}>
                      <option>Critical</option>
                      <option>High</option>
                      <option>Medium</option>
                      <option>Low</option>
                    </select>
                  </label>
                </div>
                <div className="form-row-2">
                  <label>
                    <span>Environment</span>
                    <select value={newEnv} onChange={(e) => setNewEnv(e.target.value as EnvironmentName)}>
                      <option>Production</option>
                      <option>Staging</option>
                      <option>Development</option>
                    </select>
                  </label>
                  <label>
                    <span>Platform</span>
                    <select value={newPlatform} onChange={(e) => setNewPlatform(e.target.value as PlatformName)}>
                      <option>Kubernetes</option>
                      <option>Docker</option>
                      <option>AWS/EKS</option>
                      <option>Prometheus</option>
                      <option>Other</option>
                    </select>
                  </label>
                </div>
                <label>
                  <span>Initial evidence / logs</span>
                  <textarea
                    rows={3}
                    value={newEvidence}
                    onChange={(e) => setNewEvidence(e.target.value)}
                    placeholder="Optional error log snippet or alert details..."
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setCreateOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  <Plus size={14} /> Create incident
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function PermissionCenter({
  requests,
  setRequests,
  notify,
  onAuditChange,
}: {
  requests: PermissionRequest[]
  setRequests: React.Dispatch<React.SetStateAction<PermissionRequest[]>>
  notify: (v: string) => void
  onAuditChange: () => void
}) {
  const [selected, setSelected] = useState<PermissionRequest | null>(null)
  const pendingCount = requests.filter((r) => r.status === 'Pending').length

  const decide = (id: string, status: PermissionStatus) => {
    const updated = permissionService.decide(id, status)
    setRequests(updated)
    onAuditChange()
    setSelected(null)
    if (status === 'Approved') {
      notify('Permission approved — demo execution logged')
    } else if (status === 'Denied') {
      notify('Permission denied — action blocked')
    } else {
      notify('Clarification requested from agent')
    }
  }

  return (
    <>
      <PageHeader
        eyebrow="ACCESS GOVERNANCE"
        title="Permission Center"
        subtitle="Least-privilege approvals for autonomous operations."
        action={<Badge tone={pendingCount > 0 ? 'violet' : 'lime'}>{pendingCount} pending</Badge>}
      />
      <div className="permission-layout">
        <div className="permission-list">
          {requests.map((r) => (
            <Card className={`permission-card ${r.status.toLowerCase()}`} key={r.id}>
              <div className="permission-title">
                <div>
                  <small>
                    {r.id} · {r.incident}
                  </small>
                  <h3>{r.operation}</h3>
                </div>
                <Badge tone={r.risk === 'High' || r.risk === 'Critical' ? 'red' : 'amber'}>{r.risk} risk</Badge>
              </div>
              <p>{r.reason}</p>
              <div className="permission-meta">
                <span>
                  <small>Agent</small>
                  {r.agent}
                </span>
                <span>
                  <small>Scope</small>
                  {r.resource}
                </span>
                <span>
                  <small>Expires</small>
                  {r.expires}
                </span>
              </div>
              {r.status === 'Pending' || r.status === 'Clarification Requested' ? (
                <div className="permission-actions">
                  {r.status === 'Clarification Requested' && <Badge tone="amber">Clarification Requested</Badge>}
                  <button onClick={() => setSelected(r)}>
                    <ExternalLink size={14} /> Review details
                  </button>
                  <button className="deny" onClick={() => decide(r.id, 'Denied')}>
                    Deny
                  </button>
                  <button className="approve" onClick={() => decide(r.id, 'Approved')}>
                    <Check size={14} /> Approve
                  </button>
                </div>
              ) : (
                <Badge tone={r.status === 'Approved' ? 'lime' : 'red'}>{r.status}</Badge>
              )}
            </Card>
          ))}
        </div>
        <Card className="policy">
          <p>ACTIVE POLICY</p>
          <h3>Human approval required</h3>
          <div className="policy-rule">
            <ShieldCheck size={16} />
            <span>
              <b>Least privilege</b>
              <small>Read access is separate from write access</small>
            </span>
          </div>
          <div className="policy-rule">
            <AlertTriangle size={16} />
            <span>
              <b>Destructive actions</b>
              <small>Rollback and delete operations require approval</small>
            </span>
          </div>
          <div className="policy-rule">
            <Clock3 size={16} />
            <span>
              <b>Short-lived access</b>
              <small>Default expiry is 15–30 minutes</small>
            </span>
          </div>
        </Card>
      </div>
      <AnimatePresence>
        {selected && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelected(null)}
          >
            <motion.div
              className="modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <small>
                    {selected.id} · {selected.incident}
                  </small>
                  <h2>{selected.operation}</h2>
                </div>
                <button className="icon-btn" onClick={() => setSelected(null)}>
                  <X size={18} />
                </button>
              </div>
              <div className="permission-qa">
                <div>
                  <b>What access is required?</b>
                  <p>{selected.details?.accessRequired || `Scoped write permission on ${selected.resource}.`}</p>
                </div>
                <div>
                  <b>Why is it required?</b>
                  <p>{selected.details?.whyRequired || selected.reason}</p>
                </div>
                <div>
                  <b>What will the agent do?</b>
                  <p>{selected.details?.agentAction || selected.operation}</p>
                </div>
                <div>
                  <b>What can go wrong?</b>
                  <p>{selected.details?.risks || `Potential transient disruption to ${selected.resource}.`}</p>
                </div>
                <div>
                  <b>How long will access last?</b>
                  <p>{selected.expires}. Automatic revocation is enforced by policy.</p>
                </div>
                <div>
                  <b>How can it be reversed?</b>
                  <p>{selected.details?.reversible || 'Revert to previous stable state via rollback.'}</p>
                </div>
              </div>
              <div className="modal-actions">
                <button onClick={() => decide(selected.id, 'Clarification Requested')}>Request clarification</button>
                <button className="deny" onClick={() => decide(selected.id, 'Denied')}>
                  Deny
                </button>
                <button className="approve" onClick={() => decide(selected.id, 'Approved')}>
                  <Check size={15} /> Approve demo action
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function KnowledgeBase({
  docs,
  setDocs,
  notify,
  onAuditChange,
}: {
  docs: KnowledgeDoc[]
  setDocs: React.Dispatch<React.SetStateAction<KnowledgeDoc[]>>
  notify: (v: string) => void
  onAuditChange: () => void
}) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('All')
  const [previewDoc, setPreviewDoc] = useState<KnowledgeDoc | null>(null)
  const [uploadOpen, setUploadOpen] = useState(false)

  const [docTitle, setDocTitle] = useState('')
  const [docCategory, setDocCategory] = useState<KnowledgeCategory>('SOPs')
  const [docSummary, setDocSummary] = useState('')
  const [docContent, setDocContent] = useState('')

  const categories = ['All', 'Kubernetes', 'AWS', 'SOPs', 'Incident Reports', 'Internal Documentation']
  const filtered = docs.filter((doc) => {
    const matchesCat = category === 'All' || doc.category === category
    const matchesQ = `${doc.title} ${doc.category} ${doc.summary}`.toLowerCase().includes(query.toLowerCase())
    return matchesCat && matchesQ
  })

  const handleUpload = (e: React.FormEvent) => {
    e.preventDefault()
    if (!docTitle.trim() || !docContent.trim()) return
    const next = knowledgeService.upload({
      title: docTitle,
      category: docCategory,
      summary: docSummary,
      content: docContent,
    })
    setDocs(next)
    onAuditChange()
    setDocTitle('')
    setDocSummary('')
    setDocContent('')
    setUploadOpen(false)
    notify(`Indexed "${next[0].title}"`)
  }

  const handleFileLoad = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!docTitle) setDocTitle(file.name.replace(/\.[^.]+$/, ''))
    const reader = new FileReader()
    reader.onload = () => setDocContent(String(reader.result || '').slice(0, 6000))
    reader.readAsText(file)
  }

  return (
    <>
      <PageHeader
        eyebrow="DOCUMENT INTELLIGENCE"
        title="Knowledge Base"
        subtitle="Operational sources indexed for agent evidence."
        action={
          <button className="primary" onClick={() => setUploadOpen(true)}>
            <Upload size={16} /> Upload document
          </button>
        }
      />
      <Card>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search indexed documents..."
            />
          </label>
          {categories.map((cat) => (
            <button key={cat} className={category === cat ? 'chip active' : 'chip'} onClick={() => setCategory(cat)}>
              {cat}
            </button>
          ))}
        </div>
        <div className="document-grid">
          {filtered.length === 0 ? (
            <p className="empty-copy">No documents match your filter.</p>
          ) : (
            filtered.map((d) => (
              <Card className="document" key={d.id}>
                <div className="doc-icon">
                  <FileText size={20} />
                </div>
                <Badge tone={d.status === 'Indexed' ? 'lime' : d.status === 'Processing' ? 'amber' : 'blue'}>
                  {d.status}
                </Badge>
                <h3>{d.title}</h3>
                <p>{d.category}</p>
                <div>
                  <span>{d.chunks} chunks</span>
                  <span>{d.updatedAt}</span>
                </div>
                <button onClick={() => setPreviewDoc(d)}>Preview document</button>
              </Card>
            ))
          )}
        </div>
      </Card>

      <AnimatePresence>
        {previewDoc && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewDoc(null)}
          >
            <motion.div
              className="modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <small>
                    {previewDoc.id} · {previewDoc.category} · {previewDoc.chunks} chunks
                  </small>
                  <h2>{previewDoc.title}</h2>
                </div>
                <button className="icon-btn" onClick={() => setPreviewDoc(null)}>
                  <X size={18} />
                </button>
              </div>
              <div className="doc-preview-body">
                <p className="doc-summary">{previewDoc.summary}</p>
                <pre>{previewDoc.content}</pre>
              </div>
              <div className="modal-actions">
                <button className="primary" onClick={() => setPreviewDoc(null)}>
                  Close preview
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {uploadOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setUploadOpen(false)}
          >
            <motion.form
              className="modal form-modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleUpload}
            >
              <div className="modal-head">
                <div>
                  <small>INDEX RUNBOOK OR SOP</small>
                  <h2>Upload document</h2>
                </div>
                <button type="button" className="icon-btn" onClick={() => setUploadOpen(false)}>
                  <X size={18} />
                </button>
              </div>
              <div className="form-body">
                <div className="form-row-2">
                  <label>
                    <span>Document title</span>
                    <input
                      required
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder="e.g. Redis failover checklist"
                    />
                  </label>
                  <label>
                    <span>Category</span>
                    <select
                      value={docCategory}
                      onChange={(e) => setDocCategory(e.target.value as KnowledgeCategory)}
                    >
                      <option>SOPs</option>
                      <option>Kubernetes</option>
                      <option>AWS</option>
                      <option>Incident Reports</option>
                      <option>Internal Documentation</option>
                    </select>
                  </label>
                </div>
                <label>
                  <span>Load from local text/markdown file (optional)</span>
                  <input type="file" accept=".txt,.md,.log,.json" onChange={handleFileLoad} />
                </label>
                <label>
                  <span>Summary</span>
                  <input
                    value={docSummary}
                    onChange={(e) => setDocSummary(e.target.value)}
                    placeholder="Brief description for agent retrieval"
                  />
                </label>
                <label>
                  <span>Document content</span>
                  <textarea
                    required
                    rows={4}
                    value={docContent}
                    onChange={(e) => setDocContent(e.target.value)}
                    placeholder="Paste runbook steps or operational guidance..."
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setUploadOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  <Upload size={14} /> Index document
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function Integrations({
  items,
  setItems,
  notify,
  onAuditChange,
}: {
  items: IntegrationItem[]
  setItems: React.Dispatch<React.SetStateAction<IntegrationItem[]>>
  notify: (v: string) => void
  onAuditChange: () => void
}) {
  const [editing, setEditing] = useState<IntegrationItem | null>(null)
  const [endpointHint, setEndpointHint] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [customName, setCustomName] = useState('')
  const [customDetail, setCustomDetail] = useState('')
  const [customEndpoint, setCustomEndpoint] = useState('')

  const openConfig = (item: IntegrationItem) => {
    setEditing(item)
    setEndpointHint(item.endpointHint || '')
  }

  const saveConfig = (connect: boolean) => {
    if (!editing) return
    const next = integrationService.saveConfig(editing.id, endpointHint, connect)
    setItems(next)
    onAuditChange()
    setEditing(null)
    notify(connect ? `${editing.name} connected (demo mode)` : `${editing.name} disconnected`)
  }

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault()
    if (!customName.trim()) return
    const next = integrationService.addCustom(customName, customDetail, customEndpoint)
    setItems(next)
    onAuditChange()
    setCustomName('')
    setCustomDetail('')
    setCustomEndpoint('')
    setAddOpen(false)
    notify(`${next[0].name} integration added`)
  }

  return (
    <>
      <PageHeader
        eyebrow="SYSTEM CONNECTIONS"
        title="Integrations"
        subtitle="Manage evidence and tool connections. Credentials are never stored in demo mode."
        action={
          <button className="primary" onClick={() => setAddOpen(true)}>
            <Plus size={16} /> Add integration
          </button>
        }
      />
      <div className="integration-grid">
        {items.map((x) => (
          <Card className="integration" key={x.id}>
            <div className="integration-head">
              <div className="integration-logo">{x.icon}</div>
              <Badge tone={x.status === 'Connected' ? 'lime' : 'blue'}>{x.status}</Badge>
            </div>
            <h3>{x.name}</h3>
            <p>{x.detail}</p>
            <div className="sync">
              Last sync <b>{x.sync}</b>
            </div>
            <div>
              {x.status === 'Connected' ? (
                <button onClick={() => openConfig(x)}>Configure</button>
              ) : (
                <button className="primary" onClick={() => openConfig(x)}>
                  Connect
                </button>
              )}
              <button className="icon-btn" onClick={() => openConfig(x)} title={`Inspect ${x.name}`}>
                <ExternalLink size={15} />
              </button>
            </div>
          </Card>
        ))}
      </div>

      <AnimatePresence>
        {editing && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setEditing(null)}
          >
            <motion.div
              className="modal form-modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-head">
                <div>
                  <small>DEMO INTEGRATION CONFIG</small>
                  <h2>{editing.name}</h2>
                </div>
                <button className="icon-btn" onClick={() => setEditing(null)}>
                  <X size={18} />
                </button>
              </div>
              <div className="form-body">
                <p className="archive-copy" style={{ padding: 0 }}>
                  {editing.detail}. No secrets or tokens are persisted in browser storage.
                </p>
                <label>
                  <span>Endpoint / cluster identifier (non-secret)</span>
                  <input
                    value={endpointHint}
                    onChange={(e) => setEndpointHint(e.target.value)}
                    placeholder="e.g. http://localhost:9090 or cluster-name"
                  />
                </label>
              </div>
              <div className="modal-actions">
                {editing.status === 'Connected' && (
                  <button className="deny" onClick={() => saveConfig(false)}>
                    Disconnect
                  </button>
                )}
                <button onClick={() => setEditing(null)}>Cancel</button>
                <button className="primary" onClick={() => saveConfig(true)}>
                  <Check size={14} /> {editing.status === 'Connected' ? 'Save & Sync' : 'Connect demo'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {addOpen && (
          <motion.div
            className="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setAddOpen(false)}
          >
            <motion.form
              className="modal form-modal"
              initial={{ scale: 0.96, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAdd}
            >
              <div className="modal-head">
                <div>
                  <small>CUSTOM CONNECTOR</small>
                  <h2>Add integration</h2>
                </div>
                <button type="button" className="icon-btn" onClick={() => setAddOpen(false)}>
                  <X size={18} />
                </button>
              </div>
              <div className="form-body">
                <label>
                  <span>Integration name</span>
                  <input
                    required
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="e.g. Datadog, PagerDuty, Sentry"
                  />
                </label>
                <label>
                  <span>Purpose</span>
                  <input
                    value={customDetail}
                    onChange={(e) => setCustomDetail(e.target.value)}
                    placeholder="e.g. APM traces and alert ingestion"
                  />
                </label>
                <label>
                  <span>Endpoint hint (non-secret)</span>
                  <input
                    value={customEndpoint}
                    onChange={(e) => setCustomEndpoint(e.target.value)}
                    placeholder="e.g. api.datadoghq.com (demo)"
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button type="button" onClick={() => setAddOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="primary">
                  <Plus size={14} /> Add connector
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

function AuditLogs({ events, notify }: { events: AuditEvent[]; notify: (v: string) => void }) {
  const [query, setQuery] = useState('')
  const [resultFilter, setResultFilter] = useState('All')
  const [actorFilter, setActorFilter] = useState('All')

  const actors = useMemo(() => ['All', ...Array.from(new Set(events.map((e) => e.actor)))], [events])

  const filtered = events.filter((e) => {
    const matchesResult = resultFilter === 'All' || e.result === resultFilter
    const matchesActor = actorFilter === 'All' || e.actor === actorFilter
    const matchesQuery = `${e.id} ${e.actor} ${e.action} ${e.resource} ${e.incident}`
      .toLowerCase()
      .includes(query.toLowerCase())
    return matchesResult && matchesActor && matchesQuery
  })

  const exportCsv = () => {
    const csv = auditService.toCsv(filtered)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `ops-mate-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    notify(`Exported ${filtered.length} audit record(s)`)
  }

  return (
    <>
      <PageHeader
        eyebrow="SECURITY RECORD"
        title="Audit Logs"
        subtitle="Immutable-style timeline of agent and user activity."
        action={
          <button className="filter-btn" onClick={exportCsv}>
            <Download size={15} /> Export CSV
          </button>
        }
      />
      <Card>
        <div className="filters">
          <label className="search">
            <Search size={16} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search audit records..." />
          </label>
          <select value={resultFilter} onChange={(e) => setResultFilter(e.target.value)} aria-label="Filter by result">
            <option>All</option>
            <option>Success</option>
            <option>Denied</option>
            <option>Failed</option>
          </select>
          <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)} aria-label="Filter by actor">
            {actors.map((a) => (
              <option key={a} value={a}>
                {a === 'All' ? 'All actors' : a}
              </option>
            ))}
          </select>
          {(query || resultFilter !== 'All' || actorFilter !== 'All') && (
            <button
              className="filter-btn"
              onClick={() => {
                setQuery('')
                setResultFilter('All')
                setActorFilter('All')
              }}
            >
              Reset
            </button>
          )}
        </div>
        <div className="audit-table">
          <div className="table-row header">
            <span>Timestamp</span>
            <span>Actor</span>
            <span>Action</span>
            <span>Resource</span>
            <span>Result</span>
          </div>
          {filtered.length === 0 ? (
            <p className="empty-copy">No audit records match your filters.</p>
          ) : (
            filtered.map((e) => (
              <div className="table-row" key={e.id}>
                <span>{e.timestamp}</span>
                <span>
                  <b>{e.actor}</b>
                </span>
                <span>
                  {e.action}
                  <small>{e.incident}</small>
                </span>
                <span>{e.resource}</span>
                <span>
                  <Badge tone={e.result === 'Success' ? 'lime' : e.result === 'Denied' ? 'amber' : 'red'}>
                    {e.result}
                  </Badge>
                </span>
              </div>
            ))
          )}
        </div>
      </Card>
    </>
  )
}

function SettingsPage({
  settings,
  onSave,
  onResetDemo,
  notify,
}: {
  settings: WorkspaceSettings
  onSave: (partial: Partial<WorkspaceSettings>) => void
  onResetDemo: () => void
  notify: (v: string) => void
}) {
  const [tab, setTab] = useState('Profile')
  const [draft, setDraft] = useState<WorkspaceSettings>(settings)

  const saveTab = () => {
    onSave(draft)
    notify(`${tab} settings saved`)
  }

  const handleResetDemo = () => {
    onResetDemo()
    setDraft(settingsService.get())
  }

  return (
    <>
      <PageHeader
        eyebrow="WORKSPACE CONTROL"
        title="Settings"
        subtitle="Configure profile, automation, and security policies."
        action={
          <button className="filter-btn" onClick={handleResetDemo}>
            <RotateCcw size={14} /> Reset demo data
          </button>
        }
      />
      <div className="settings-layout">
        <aside>
          <p>GENERAL</p>
          {[
            'Profile',
            'Workspace',
            'Appearance',
            'Notifications',
            'Agent preferences',
            'Model configuration',
            'Security',
            'Permission policies',
          ].map((t) => (
            <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </aside>
        <Card className="settings-panel">
          <div className="card-head">
            <div>
              <p>WORKSPACE SETTINGS</p>
              <h3>{tab}</h3>
            </div>
          </div>
          {tab === 'Profile' && (
            <>
              <Setting label="Display name" detail="Shown in approvals and audit events">
                <input
                  value={draft.displayName}
                  onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                />
              </Setting>
              <Setting label="Email" detail="Workspace notification address">
                <input value={draft.email} onChange={(e) => setDraft((d) => ({ ...d, email: e.target.value }))} />
              </Setting>
            </>
          )}
          {tab === 'Workspace' && (
            <>
              <Setting label="Workspace name" detail="Organization label in headers and exports">
                <input
                  value={draft.workspaceName}
                  onChange={(e) => setDraft((d) => ({ ...d, workspaceName: e.target.value }))}
                />
              </Setting>
              <Setting label="Default environment" detail="Environment selected on startup">
                <select
                  value={draft.defaultEnvironment}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, defaultEnvironment: e.target.value as EnvironmentName }))
                  }
                >
                  <option>Production</option>
                  <option>Staging</option>
                  <option>Development</option>
                </select>
              </Setting>
              <Setting label="Demo mode" detail="Prevent real infrastructure execution">
                <Badge tone="lime">Enabled</Badge>
              </Setting>
            </>
          )}
          {tab === 'Appearance' && (
            <>
              <Setting label="Theme" detail="Choose the interface color scheme">
                <div className="segmented">
                  <button
                    className={settings.theme === 'dark' ? 'active' : ''}
                    onClick={() => {
                      setDraft((d) => ({ ...d, theme: 'dark' }))
                      onSave({ theme: 'dark' })
                    }}
                  >
                    <Moon size={14} /> Dark
                  </button>
                  <button
                    className={settings.theme === 'light' ? 'active' : ''}
                    onClick={() => {
                      setDraft((d) => ({ ...d, theme: 'light' }))
                      onSave({ theme: 'light' })
                    }}
                  >
                    <Sun size={14} /> Light
                  </button>
                  <button
                    className={settings.theme === 'system' ? 'active' : ''}
                    onClick={() => {
                      setDraft((d) => ({ ...d, theme: 'system' }))
                      onSave({ theme: 'system' })
                    }}
                  >
                    <SlidersHorizontal size={14} /> System
                  </button>
                </div>
              </Setting>
              <Setting label="Density" detail="Adjust dashboard information density">
                <select
                  value={draft.density}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, density: e.target.value as WorkspaceSettings['density'] }))
                  }
                >
                  <option>Comfortable</option>
                  <option>Compact</option>
                </select>
              </Setting>
            </>
          )}
          {tab === 'Notifications' && (
            <>
              <Setting label="Critical incident alerts" detail="Highlight critical alerts in the topbar bell">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.notifyCritical}
                    onChange={(e) => setDraft((d) => ({ ...d, notifyCritical: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
              <Setting label="Approval requests" detail="Notify when an agent requests write permission">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.notifyApprovals}
                    onChange={(e) => setDraft((d) => ({ ...d, notifyApprovals: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
            </>
          )}
          {tab === 'Agent preferences' && (
            <>
              <Setting label="Auto-collect read-only evidence" detail="Gather pods, logs, and metrics on session start">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.agentAutoCollect}
                    onChange={(e) => setDraft((d) => ({ ...d, agentAutoCollect: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
              <Setting label="Agent confirmation" detail="Always require approval for write operations">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.agentRequireApproval}
                    onChange={(e) => setDraft((d) => ({ ...d, agentRequireApproval: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
            </>
          )}
          {tab === 'Model configuration' && (
            <>
              <Setting label="Runtime provider" detail="Ready for backend LLM connection in next phase">
                <select
                  value={draft.modelProvider}
                  onChange={(e) =>
                    setDraft((d) => ({
                      ...d,
                      modelProvider: e.target.value as WorkspaceSettings['modelProvider'],
                    }))
                  }
                >
                  <option>Ollama (Local)</option>
                  <option>OpenAI-Compatible</option>
                  <option>Gemini (Cloud)</option>
                </select>
              </Setting>
              <Setting label="Model identifier" detail="Target model used when backend is attached">
                <input
                  value={draft.modelName}
                  onChange={(e) => setDraft((d) => ({ ...d, modelName: e.target.value }))}
                />
              </Setting>
            </>
          )}
          {tab === 'Security' && (
            <>
              <Setting label="Approval expiry (minutes)" detail="Maximum lifetime for temporary execution grants">
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={draft.sessionTimeoutMinutes}
                  onChange={(e) =>
                    setDraft((d) => ({ ...d, sessionTimeoutMinutes: Number(e.target.value) || 30 }))
                  }
                />
              </Setting>
              <Setting label="MFA for high-risk actions" detail="Require second factor for production rollbacks">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.requireMfaForHighRisk}
                    onChange={(e) => setDraft((d) => ({ ...d, requireMfaForHighRisk: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
            </>
          )}
          {tab === 'Permission policies' && (
            <>
              <Setting label="Read-only default boundary" detail="Agents start every investigation without write access">
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={draft.readOnlyDefault}
                    onChange={(e) => setDraft((d) => ({ ...d, readOnlyDefault: e.target.checked }))}
                  />
                  <i />
                </label>
              </Setting>
              <Setting label="Destructive operations" detail="Rollbacks and scaling require explicit human approval">
                <Badge tone="violet">Enforced</Badge>
              </Setting>
            </>
          )}
          <div className="save-row">
            <button onClick={saveTab} className="primary">
              Save changes
            </button>
          </div>
        </Card>
      </div>
    </>
  )
}

function Setting({ label, detail, children }: { label: string; detail: string; children: React.ReactNode }) {
  return (
    <div className="setting">
      <div>
        <b>{label}</b>
        <small>{detail}</small>
      </div>
      {children}
    </div>
  )
}
