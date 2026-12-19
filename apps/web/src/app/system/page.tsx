"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { 
  Activity, 
  Layers, 
  FileText, 
  RotateCcw, 
  Terminal, 
  Server, 
  Cpu, 
  Sparkles,
  HardDrive,
  RefreshCw,
  Clock,
  BarChart2,
  AlertTriangle,
  ShieldAlert,
  Sliders,
  CheckCircle2,
  XCircle,
  Play,
  ArrowRight
} from 'lucide-react';
import { DeadLetterJobItem, SystemIncidentItem, SystemLog } from '@/types';
import { api } from '@/lib/api';

function SystemContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab') || 'health';
  const [activeTab, setActiveTab] = useState<string>(initialTab);
  const [loading, setLoading] = useState(true);

  const [healthData, setHealthData] = useState<{
    status: string;
    timestamp: string;
    components: Record<string, { status: string; details?: string }>;
  }>({
    status: "checking",
    timestamp: "",
    components: {
      database: { status: "checking" },
      storage: { status: "checking" },
      ffmpeg: { status: "checking" },
      redis: { status: "checking" },
      ai: { status: "checking" }
    }
  });

  const [metrics, setMetrics] = useState<{
    status: string;
    cpu: { usage_percent: number; count: number } | null;
    memory: { total_mb: number; used_mb: number; free_mb: number; usage_percent: number } | null;
    disk: { total_gb: number; used_gb: number; free_gb: number; usage_percent: number; warning: boolean } | null;
  } | null>(null);

  const [dlqJobs, setDlqJobs] = useState<DeadLetterJobItem[]>([]);
  const [incidents, setIncidents] = useState<SystemIncidentItem[]>([]);
  const [telemetryMetrics, setTelemetryMetrics] = useState<any>(null);
  const [maintenanceMode, setMaintenanceMode] = useState<boolean>(false);
  const [retryingJobId, setRetryingJobId] = useState<string | null>(null);
  const [logs, setLogs] = useState<SystemLog[]>([]);
  const [performanceData, setPerformanceData] = useState<any>(null);
  const [storageBreakdown, setStorageBreakdown] = useState<any>(null);
  const [cleaningStorage, setCleaningStorage] = useState<boolean>(false);

  const loadSystemData = async () => {
    try {
      setLoading(true);
      const health = await api.getSystemHealth();
      setHealthData(health);
      const metricsData = await api.getSystemMetrics().catch(() => null);
      setMetrics(metricsData);
      const perfData = await api.getSystemPerformance().catch(() => null);
      setPerformanceData(perfData);
      const storageData = await api.getStorageBreakdown().catch(() => null);
      setStorageBreakdown(storageData);
      const failedJobs = await api.getFailedJobs().catch(() => []);
      setDlqJobs(failedJobs);
      const incList = await api.getIncidents({ status: 'OPEN' }).catch(() => []);
      setIncidents(incList);
      const telem = await api.getSystemTelemetryMetrics().catch(() => null);
      setTelemetryMetrics(telem);
      const fetchedLogs = await api.getSystemLogs();
      setLogs(fetchedLogs);
    } catch (err) {
      console.warn("Failed to load system telemetry:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleCleanStorage = async () => {
    setCleaningStorage(true);
    try {
      const res = await api.cleanTemporaryStorage();
      alert(`Cleaned up ${res.message || 'temporary files'}. Freed ${res.freed_mb} MB.`);
      await loadSystemData();
    } catch (err: any) {
      alert(`Storage cleanup failed: ${err.message || err}`);
    } finally {
      setCleaningStorage(false);
    }
  };

  useEffect(() => {
    loadSystemData();
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        loadSystemData();
      }
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleRetryJob = async (jobId: string) => {
    setRetryingJobId(jobId);
    try {
      await api.retryFailedJob(jobId);
      await loadSystemData();
    } catch (err) {
      alert(`Retry failed: ${err}`);
    } finally {
      setRetryingJobId(null);
    }
  };

  const handleToggleMaintenance = async () => {
    const target = !maintenanceMode;
    try {
      const res = await api.setSystemMaintenanceMode(target);
      setMaintenanceMode(res.maintenance_mode);
    } catch (err) {
      alert(`Failed to toggle maintenance mode: ${err}`);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'healthy':
      case 'HEALTHY':
        return 'text-success bg-success-soft border-success-border';
      case 'degraded':
      case 'DEGRADED':
        return 'text-warning bg-warning-soft border-warning-border';
      case 'not_configured':
        return 'text-muted bg-paper-2 border-rule';
      case 'unavailable':
      case 'UNHEALTHY':
      default:
        return 'text-error bg-error-soft border-error-border';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Maintenance Mode Operational Banner */}
      {maintenanceMode && (
        <div className="p-4 bg-warning-soft border border-warning-border rounded-panel flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-5 h-5 text-warning" />
            <div>
              <h3 className="text-sm font-bold text-warning">Reflow is in Maintenance Mode</h3>
              <p className="text-xs text-warning/80">Outbound automatic publishing and scheduled automations are temporarily paused by operator request.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleToggleMaintenance}
            className="px-3 py-1.5 bg-warning text-canvas font-semibold rounded-control text-xs hover:opacity-90 transition-colors duration-150"
          >
            Disable Maintenance Mode
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight">System & Operations Hub</h1>
          <p className="text-xs text-muted mt-0.5">Real-time health telemetry, Dead-Letter Queue (DLQ), trace timelines, and incident monitoring.</p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleToggleMaintenance}
            className={`px-3 py-2 rounded-control text-xs font-semibold border flex items-center gap-1.5 transition-colors duration-150 ${
              maintenanceMode
                ? 'bg-warning-soft text-warning border-warning-border'
                : 'bg-paper text-muted border-rule hover:text-ink'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            <span>{maintenanceMode ? 'Maintenance ON' : 'Maintenance Mode'}</span>
          </button>

          <button
            type="button"
            onClick={loadSystemData}
            className="p-2 text-muted hover:text-ink rounded-control bg-paper border border-rule hover:bg-paper-2 transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <div className="flex items-center gap-1 bg-paper p-1 rounded-control border border-rule">
            {[
              { id: 'health', label: 'Health', icon: Activity },
              { id: 'incidents', label: `Incidents (${incidents.length})`, icon: AlertTriangle },
              { id: 'jobs', label: `DLQ Jobs (${dlqJobs.length})`, icon: Layers },
              { id: 'logs', label: 'Logs', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-3.5 py-1.5 rounded-control text-xs font-semibold transition-colors duration-150 border tabular-nums ${
                    activeTab === tab.id
                      ? 'bg-paper-3 text-ink border-rule-2'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Incidents Banner */}
      {incidents.length > 0 && (
        <div className="bg-error-soft border border-error-border rounded-panel p-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-error" />
            <div>
              <h3 className="text-sm font-bold text-error tabular-nums">{incidents.length} Active System Incidents</h3>
              <p className="text-xs text-error/80">{incidents[0].title} ({incidents[0].component})</p>
            </div>
          </div>
          <Link
            href="/system/incidents"
            className="px-3.5 py-1.5 bg-paper-2 hover:bg-paper-3 text-error border border-error-border font-semibold rounded-control text-xs transition-colors duration-150 inline-flex items-center gap-1.5"
          >
            <span>View Incident Hub</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}

      {activeTab === 'health' && (
        <div className="space-y-5">
          {/* Resource Telemetry */}
          <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-accent" />
                <h2 className="text-sm font-bold text-ink">System Resource Telemetry</h2>
              </div>
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-keycap border ${
                metrics?.status === 'AVAILABLE'
                  ? 'text-success bg-success-soft border-success-border'
                  : 'text-muted bg-paper-2 border-rule'
              }`}>
                {metrics?.status === 'AVAILABLE' ? 'Realtime metrics' : 'Unavailable'}
              </span>
            </div>

            {metrics?.status === 'AVAILABLE' ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs tabular-nums">
                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">CPU Usage</span>
                  <p className="text-lg font-bold text-ink">{metrics.cpu?.usage_percent}%</p>
                  <p className="text-[10px] text-muted">{metrics.cpu?.count} Cores Available</p>
                </div>

                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">RAM Memory</span>
                  <p className="text-lg font-bold text-ink">{metrics.memory?.usage_percent}%</p>
                  <p className="text-[10px] text-muted">{metrics.memory?.used_mb}MB / {metrics.memory?.total_mb}MB</p>
                </div>

                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">Disk Storage</span>
                  <p className={`text-lg font-bold ${metrics.disk?.warning ? 'text-warning' : 'text-ink'}`}>
                    {metrics.disk?.usage_percent}%
                  </p>
                  <p className="text-[10px] text-muted">{metrics.disk?.used_gb}GB / {metrics.disk?.total_gb}GB</p>
                </div>
              </div>
            ) : (
              <div className="p-4 bg-paper-2 rounded-control border border-rule text-xs text-muted font-mono">
                System resource metrics (psutil) are currently UNAVAILABLE on this host environment.
              </div>
            )}
          </div>

          {/* Histogram Telemetry Stats */}
          {telemetryMetrics && (
            <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
              <div className="flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-info" />
                <h2 className="text-sm font-bold text-ink">Execution Latency Histograms</h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-xs tabular-nums">
                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">Media Processing Latency</span>
                  <p className="text-sm font-bold text-ink">p50: {telemetryMetrics.jobs?.duration_histogram?.p50_ms || 0}ms</p>
                  <p className="text-[10px] text-muted">p90: {telemetryMetrics.jobs?.duration_histogram?.p90_ms || 0}ms | p99: {telemetryMetrics.jobs?.duration_histogram?.p99_ms || 0}ms</p>
                </div>
                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">Publication Dispatch Latency</span>
                  <p className="text-sm font-bold text-ink">p50: {telemetryMetrics.publications?.duration_histogram?.p50_ms || 0}ms</p>
                  <p className="text-[10px] text-muted">p90: {telemetryMetrics.publications?.duration_histogram?.p90_ms || 0}ms | p99: {telemetryMetrics.publications?.duration_histogram?.p99_ms || 0}ms</p>
                </div>
                <div className="bg-paper-2 p-3 rounded-control border border-rule space-y-1">
                  <span className="text-muted text-[11px]">API Request Duration</span>
                  <p className="text-sm font-bold text-ink">p50: {telemetryMetrics.api?.request_duration_histogram?.p50_ms || 0}ms</p>
                  <p className="text-[10px] text-muted">p90: {telemetryMetrics.api?.request_duration_histogram?.p90_ms || 0}ms | p99: {telemetryMetrics.api?.request_duration_histogram?.p99_ms || 0}ms</p>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Database Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">Database</span>
                <Server className="w-4 h-4 text-accent" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.database?.status)}`}>
                  {healthData.components.database?.status}
                </span>
              </div>
              <p className="text-xs text-muted">{healthData.components.database?.details || "PostgreSQL / SQLite"}</p>
            </div>

            {/* Storage Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">Storage engine</span>
                <HardDrive className="w-4 h-4 text-success" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.storage?.status)}`}>
                  {healthData.components.storage?.status}
                </span>
              </div>
              <p className="text-xs text-muted">{healthData.components.storage?.details || "Local Filesystem"}</p>
            </div>

            {/* FFmpeg Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">FFmpeg binary</span>
                <Cpu className="w-4 h-4 text-info" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.ffmpeg?.status)}`}>
                  {healthData.components.ffmpeg?.status}
                </span>
              </div>
              <p className="text-xs text-muted truncate">{healthData.components.ffmpeg?.details || "FFmpeg Transcoder"}</p>
            </div>

            {/* Redis Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">Redis queue</span>
                <Layers className="w-4 h-4 text-error" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.redis?.status)}`}>
                  {healthData.components.redis?.status}
                </span>
              </div>
              <p className="text-xs text-muted">{healthData.components.redis?.details || "In-Memory / Optional"}</p>
            </div>

            {/* AI Providers Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">AI providers</span>
                <Sparkles className="w-4 h-4 text-info" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.ai?.status)}`}>
                  {healthData.components.ai?.status}
                </span>
              </div>
              <p className="text-xs text-muted">{healthData.components.ai?.details || "Gemini / OpenAI Active"}</p>
            </div>

            {/* Scheduler Engine Component */}
            <div className="bg-paper border border-rule rounded-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted">Scheduler daemon</span>
                <Clock className="w-4 h-4 text-warning" />
              </div>
              <div className="flex items-center gap-2">
                <span className={`px-2 py-0.5 rounded-keycap text-xs font-bold capitalize border ${getStatusColor(healthData.components.scheduler?.status || 'healthy')}`}>
                  {healthData.components.scheduler?.status || 'healthy'}
                </span>
              </div>
              <p className="text-xs text-muted">{healthData.components.scheduler?.details || "UTC Scheduler Heartbeat Active"}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'incidents' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-ink">Active & Recent Incidents</h3>
            <Link
              href="/system/incidents"
              className="text-xs text-accent hover:underline font-semibold inline-flex items-center gap-1"
            >
              <span>Open Full Incident Hub</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          {incidents.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted bg-paper border border-rule rounded-panel">
              <CheckCircle2 className="w-8 h-8 text-success mx-auto mb-2" />
              <p className="font-semibold text-ink-2">No active incidents</p>
              <p className="text-[11px] text-muted">System components and jobs are operating cleanly.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {incidents.map((inc) => (
                <div key={inc.id} className="bg-paper border border-rule rounded-card p-4 flex items-center justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 bg-error-soft text-error border border-error-border text-[10px] font-bold rounded-keycap">
                        {inc.severity}
                      </span>
                      <h4 className="text-xs font-bold text-ink">{inc.title}</h4>
                    </div>
                    <p className="text-xs text-muted">{inc.description}</p>
                  </div>
                  <Link
                    href={`/system/incidents`}
                    className="px-3 py-1.5 bg-paper-2 hover:bg-paper-3 text-ink text-xs font-semibold rounded-control border border-rule transition-colors duration-150"
                  >
                    Inspect
                  </Link>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'jobs' && (
        <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-ink">Dead-Letter Queue (DLQ) Inspector</h3>
              <p className="text-xs text-muted">Permanently failed or exhausted background jobs requiring manual operator intervention.</p>
            </div>
            <span className="text-xs font-mono tabular-nums text-muted">DLQ Items: {dlqJobs.length}</span>
          </div>

          {dlqJobs.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted">
              <CheckCircle2 className="w-8 h-8 text-success mx-auto mb-2" />
              <p className="font-semibold text-ink-2">Dead-Letter Queue is Empty</p>
              <p className="text-[11px] text-muted">No permanently failed jobs registered.</p>
            </div>
          ) : (
            <div className="divide-y divide-rule">
              {dlqJobs.map((job) => (
                <div key={job.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink tabular-nums">Job #{job.job_id} ({job.job_type})</span>
                      <span className="px-2 py-0.5 bg-error-soft text-error border border-error-border text-[10px] font-bold rounded-keycap">
                        {job.error_code || 'FAILED'}
                      </span>
                    </div>
                    {job.last_error && (
                      <p className="text-[11px] text-error font-mono">{job.last_error}</p>
                    )}
                    <p className="text-[10px] text-muted tabular-nums">Failed at: {job.failed_at} | Attempts: {job.attempts}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRetryJob(job.job_id)}
                    disabled={retryingJobId === job.job_id}
                    className="px-3 py-1.5 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink font-semibold text-xs rounded-control flex items-center gap-1.5 transition-colors duration-150 disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${retryingJobId === job.job_id ? 'animate-spin' : ''}`} />
                    <span>Retry Job</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'logs' && (
        <div className="bg-canvas border border-rule rounded-panel p-5 space-y-3 font-mono text-xs">
          <div className="flex items-center justify-between pb-2 border-b border-rule text-muted">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-accent" />
              <span className="font-bold">Structured System Logs</span>
            </div>
            <span className="text-[11px]">Live Server Logs</span>
          </div>

          {logs.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted font-mono">
              [No log records registered in database yet]
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div key={log.id} className="flex items-start gap-3 text-[11px] leading-relaxed">
                  <span className="text-muted tabular-nums">{log.timestamp}</span>
                  <span className={`font-bold px-1.5 py-0.5 rounded-keycap text-[10px] ${
                    log.level === 'INFO' ? 'text-info bg-info-soft' :
                    log.level === 'WARN' ? 'text-warning bg-warning-soft' :
                    'text-error bg-error-soft'
                  }`}>
                    {log.level}
                  </span>
                  <span className="text-accent-ink font-semibold">[{log.service}]</span>
                  <span className="text-ink-2">{log.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function SystemPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-muted">Loading System Telemetry...</div>}>
      <SystemContent />
    </Suspense>
  );
}
