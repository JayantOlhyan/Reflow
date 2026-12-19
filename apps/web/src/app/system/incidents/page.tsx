"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
  AlertTriangle, 
  ShieldAlert, 
  CheckCircle2, 
  Clock, 
  UserCheck, 
  FileText, 
  ArrowLeft,
  RefreshCw,
  Search,
  Filter,
  Check,
  ChevronRight
} from 'lucide-react';
import { SystemIncidentItem } from '@/types';
import { api } from '@/lib/api';

export default function IncidentsPage() {
  const [incidents, setIncidents] = useState<SystemIncidentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');

  // Modal State
  const [selectedIncident, setSelectedIncident] = useState<SystemIncidentItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Operator Action Modals
  const [ackModalOpen, setAckModalOpen] = useState(false);
  const [operatorName, setOperatorName] = useState('Operator');
  
  const [resolveModalOpen, setResolveModalOpen] = useState(false);
  const [resolutionNote, setResolutionNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadIncidents = async () => {
    try {
      setLoading(true);
      const data = await api.getIncidents({
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        severity: severityFilter === 'ALL' ? undefined : severityFilter
      });
      setIncidents(data);
    } catch (err) {
      console.warn("Failed to load incidents:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIncidents();
  }, [statusFilter, severityFilter]);

  const handleOpenDetail = async (inc: SystemIncidentItem) => {
    try {
      setDetailLoading(true);
      const detail = await api.getIncidentDetail(inc.id);
      setSelectedIncident(detail);
    } catch (err) {
      setSelectedIncident(inc);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleAcknowledge = async () => {
    if (!selectedIncident) return;
    try {
      setSubmitting(true);
      await api.acknowledgeIncident(selectedIncident.id, operatorName);
      setAckModalOpen(false);
      await handleOpenDetail(selectedIncident);
      await loadIncidents();
    } catch (err) {
      alert(`Acknowledgement failed: ${err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResolve = async () => {
    if (!selectedIncident) return;
    if (!resolutionNote.trim() || resolutionNote.trim().length < 5) {
      alert("Resolution explanation must be at least 5 characters long.");
      return;
    }
    try {
      setSubmitting(true);
      await api.resolveIncident(selectedIncident.id, resolutionNote);
      setResolveModalOpen(false);
      setResolutionNote('');
      await handleOpenDetail(selectedIncident);
      await loadIncidents();
    } catch (err) {
      alert(`Resolution failed: ${err}`);
    } finally {
      setSubmitting(false);
    }
  };

  const getSeverityBadge = (severity: string) => {
    switch (severity.toUpperCase()) {
      case 'CRITICAL':
        return 'bg-error-soft text-error border-error-border';
      case 'HIGH':
        return 'bg-error-soft text-error border-error-border';
      case 'MEDIUM':
        return 'bg-warning-soft text-warning border-warning-border';
      case 'LOW':
        return 'bg-info-soft text-info border-info-border';
      default:
        return 'bg-paper-2 text-muted border-rule';
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toUpperCase()) {
      case 'OPEN':
        return 'bg-error-soft text-error border-error-border';
      case 'INVESTIGATING':
        return 'bg-warning-soft text-warning border-warning-border';
      case 'RESOLVED':
        return 'bg-success-soft text-success border-success-border';
      case 'CLOSED':
      default:
        return 'bg-paper-2 text-muted border-rule';
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/system"
            className="p-2 text-muted hover:text-ink rounded-control bg-paper border border-rule hover:bg-paper-2 transition-colors duration-150"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-ink tracking-tight">System Incident Hub</h1>
            <p className="text-xs text-muted mt-0.5">Deduplicated operational incidents, operator acknowledgements, and timeline audit logs.</p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadIncidents}
          className="p-2 text-muted hover:text-ink rounded-control bg-paper border border-rule hover:bg-paper-2 transition-colors duration-150 self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Filter Tabs & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-paper p-3 rounded-panel border border-rule">
        <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
          {['ALL', 'OPEN', 'INVESTIGATING', 'RESOLVED', 'CLOSED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-control text-xs font-semibold whitespace-nowrap transition-colors duration-150 border ${
                statusFilter === st
                  ? 'bg-paper-3 text-ink border-rule-2'
                  : 'border-transparent text-muted hover:text-ink'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-muted" />
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="bg-paper-2 border border-rule text-ink-2 text-xs rounded-control px-3 py-1.5 focus:outline-none focus:border-accent-border font-semibold"
          >
            <option value="ALL">All Severities</option>
            <option value="CRITICAL">CRITICAL</option>
            <option value="HIGH">HIGH</option>
            <option value="MEDIUM">MEDIUM</option>
            <option value="LOW">LOW</option>
          </select>
        </div>
      </div>

      {/* Main Grid: Incident List + Selected Detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Incident List Column */}
        <div className="lg:col-span-5 space-y-3">
          {loading ? (
            <div className="p-8 text-center text-xs text-muted bg-paper border border-rule rounded-panel">
              Loading incidents...
            </div>
          ) : incidents.length === 0 ? (
            <div className="p-12 text-center text-xs text-muted bg-paper border border-rule rounded-panel">
              <CheckCircle2 className="w-8 h-8 text-success mx-auto mb-2" />
              <p className="font-semibold text-ink-2">No Incidents Found</p>
              <p className="text-[11px] text-muted">No operational incidents match your active filters.</p>
            </div>
          ) : (
            incidents.map((inc) => (
              <div
                key={inc.id}
                onClick={() => handleOpenDetail(inc)}
                className={`p-4 border rounded-card cursor-pointer transition-colors duration-150 ${
                  selectedIncident?.id === inc.id
                    ? 'border-accent-border bg-paper-2'
                    : 'bg-paper border-rule hover:border-rule-2'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-2 py-0.5 border text-[10px] font-bold rounded-keycap ${getSeverityBadge(inc.severity)}`}>
                      {inc.severity}
                    </span>
                    <span className={`px-2 py-0.5 border text-[10px] font-bold rounded-keycap ${getStatusBadge(inc.status)}`}>
                      {inc.status}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono tabular-nums text-muted">{inc.started_at.split('T')[0]}</span>
                </div>

                <h3 className="text-xs font-bold text-ink mb-1 line-clamp-1">{inc.title}</h3>
                <p className="text-xs text-muted line-clamp-2">{inc.description}</p>
                
                <div className="mt-3 flex items-center justify-between text-[11px] text-muted pt-2 border-t border-rule">
                  <span>Component: <strong className="text-ink-2">{inc.component}</strong></span>
                  <ChevronRight className="w-3.5 h-3.5 text-muted" />
                </div>
              </div>
            ))
          )}
        </div>

        {/* Selected Incident Detail Column */}
        <div className="lg:col-span-7">
          {!selectedIncident ? (
            <div className="p-12 text-center text-xs text-muted bg-paper border border-rule rounded-panel h-full flex flex-col items-center justify-center">
              <ShieldAlert className="w-10 h-10 text-muted mb-3" />
              <p className="font-semibold text-ink-2">Select an Incident to Inspect</p>
              <p className="text-[11px] text-muted">Choose an incident from the list to view affected resources, timeline events, and operator mitigation controls.</p>
            </div>
          ) : (
            <div className="bg-paper border border-rule rounded-panel p-6 space-y-6">
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-rule">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`px-2.5 py-0.5 border text-xs font-bold rounded-keycap ${getSeverityBadge(selectedIncident.severity)}`}>
                      {selectedIncident.severity}
                    </span>
                    <span className={`px-2.5 py-0.5 border text-xs font-bold rounded-keycap ${getStatusBadge(selectedIncident.status)}`}>
                      {selectedIncident.status}
                    </span>
                    <span className="text-xs font-mono tabular-nums text-muted">#{selectedIncident.id}</span>
                  </div>
                  <h2 className="text-base font-bold text-ink">{selectedIncident.title}</h2>
                </div>

                <div className="flex items-center gap-2">
                  {selectedIncident.status === 'OPEN' && (
                    <button
                      type="button"
                      onClick={() => setAckModalOpen(true)}
                      className="px-3 py-1.5 bg-warning-soft hover:bg-paper-3 text-warning border border-warning-border font-semibold text-xs rounded-control flex items-center gap-1.5 transition-colors duration-150"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>Acknowledge</span>
                    </button>
                  )}

                  {selectedIncident.status !== 'RESOLVED' && selectedIncident.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => setResolveModalOpen(true)}
                      className="px-3 py-1.5 bg-success-soft hover:bg-paper-3 text-success border border-success-border font-semibold text-xs rounded-control flex items-center gap-1.5 transition-colors duration-150"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Resolve</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Description & Component Info */}
              <div className="space-y-3">
                <h4 className="text-xs font-medium text-muted">Incident overview</h4>
                <p className="text-xs text-ink-2 bg-paper-2 p-3 rounded-control border border-rule leading-relaxed">
                  {selectedIncident.description}
                </p>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="bg-paper-2 p-3 rounded-control border border-rule">
                    <span className="text-muted text-[11px]">Component</span>
                    <p className="font-bold text-ink mt-0.5">{selectedIncident.component}</p>
                  </div>
                  <div className="bg-paper-2 p-3 rounded-control border border-rule">
                    <span className="text-muted text-[11px]">Error Code</span>
                    <p className="font-bold text-accent-ink font-mono mt-0.5">{selectedIncident.error_code || 'N/A'}</p>
                  </div>
                </div>
              </div>

              {/* Resolution Note display if resolved */}
              {selectedIncident.resolution_note && (
                <div className="bg-success-soft border border-success-border p-4 rounded-control space-y-1">
                  <span className="text-xs font-bold text-success flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Resolution Note
                  </span>
                  <p className="text-xs text-ink-2">{selectedIncident.resolution_note}</p>
                </div>
              )}

              {/* Affected Resources */}
              {selectedIncident.affected_resources && (
                <div className="space-y-2">
                  <h4 className="text-xs font-medium text-muted">Affected resources</h4>
                  <div className="bg-paper-2 p-3 rounded-control border border-rule text-xs font-mono tabular-nums space-y-1 text-ink-2">
                    <p>Affected Jobs: <span className="text-accent">{selectedIncident.affected_resources.affected_jobs?.length || 0}</span></p>
                    <p>Affected Content: <span className="text-accent">{selectedIncident.affected_resources.affected_content?.length || 0}</span></p>
                    <p>Recurrence Count: <span className="text-accent">{selectedIncident.affected_resources.failure_count || 1}</span></p>
                  </div>
                </div>
              )}

              {/* Incident Timeline */}
              <div className="space-y-3">
                <h4 className="text-xs font-medium text-muted">Incident timeline audit</h4>
                {selectedIncident.timeline && selectedIncident.timeline.length > 0 ? (
                  <div className="space-y-2">
                    {selectedIncident.timeline.map((evt) => (
                      <div key={evt.id} className="p-3 bg-paper-2 rounded-control border border-rule text-xs flex items-start gap-3">
                        <Clock className="w-3.5 h-3.5 text-accent mt-0.5 shrink-0" />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-ink">{evt.event_type}</span>
                            <span className="text-[10px] text-muted tabular-nums">{evt.created_at}</span>
                          </div>
                          <p className="text-muted mt-0.5">{evt.description}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">No timeline events recorded.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Operator Acknowledge Modal */}
      {ackModalOpen && (
        <div className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule rounded-panel p-6 max-w-md w-full space-y-4">
            <h3 className="text-base font-bold text-ink">Acknowledge Incident</h3>
            <p className="text-xs text-muted">Mark incident as INVESTIGATING and assign operator responsibility.</p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Operator Name / ID</label>
              <input
                type="text"
                value={operatorName}
                onChange={(e) => setOperatorName(e.target.value)}
                className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent-border"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAckModalOpen(false)}
                className="px-4 py-2 bg-paper-2 hover:bg-paper-3 text-ink-2 border border-rule text-xs font-semibold rounded-control transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleAcknowledge}
                disabled={submitting}
                className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150 disabled:opacity-50"
              >
                {submitting ? 'Updating...' : 'Confirm Acknowledge'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Operator Resolve Modal */}
      {resolveModalOpen && (
        <div className="fixed inset-0 z-50 bg-canvas/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule rounded-panel p-6 max-w-md w-full space-y-4">
            <h3 className="text-base font-bold text-ink">Resolve Incident</h3>
            <p className="text-xs text-muted">Provide an explicit resolution explanation note before closing this incident.</p>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-ink-2">Resolution Explanation Note *</label>
              <textarea
                value={resolutionNote}
                onChange={(e) => setResolutionNote(e.target.value)}
                placeholder="Explain the root cause fix, mitigation steps applied, or underlying issue recovery..."
                rows={4}
                className="w-full bg-paper-2 border border-rule rounded-control p-3 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-accent-border"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResolveModalOpen(false)}
                className="px-4 py-2 bg-paper-2 hover:bg-paper-3 text-ink-2 border border-rule text-xs font-semibold rounded-control transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResolve}
                disabled={submitting}
                className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150 disabled:opacity-50"
              >
                {submitting ? 'Resolving...' : 'Confirm Resolution'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
