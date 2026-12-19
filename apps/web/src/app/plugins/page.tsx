"use client";

import React, { useState, useEffect } from 'react';
import { 
  Puzzle, 
  CheckCircle2, 
  XCircle, 
  AlertTriangle, 
  RefreshCw, 
  Power, 
  Shield, 
  Cpu, 
  Layers, 
  HardDrive, 
  Share2, 
  Sparkles,
  Terminal,
  ExternalLink
} from 'lucide-react';
import { PluginItem } from '@/types';
import { api } from '@/lib/api';

export default function PluginsPage() {
  const [plugins, setPlugins] = useState<PluginItem[]>([]);
  const [activeTab, setActiveTab] = useState<string>('ALL');
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    loadPlugins();
  }, [activeTab]);

  const loadPlugins = async () => {
    try {
      setLoading(true);
      const res = await api.getPlugins(activeTab === 'ALL' ? undefined : activeTab);
      setPlugins(res.plugins || []);
    } catch (e) {
      console.warn("Failed to load plugins:", e);
    } finally {
      setLoading(false);
    }
  };

  const togglePlugin = async (plugin: PluginItem) => {
    try {
      setActionLoading(plugin.id);
      if (plugin.enabled) {
        await api.disablePlugin(plugin.id);
      } else {
        await api.enablePlugin(plugin.id);
      }
      await loadPlugins();
    } catch (e: any) {
      alert(`Action failed: ${e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const handleHealthCheck = async (id: string) => {
    try {
      setActionLoading(id);
      const res = await api.checkPluginHealth(id);
      alert(`Plugin Health (${id}):\n${JSON.stringify(res, null, 2)}`);
      await loadPlugins();
    } catch (e: any) {
      alert(`Health check failed: ${e.message}`);
    } finally {
      setActionLoading(null);
    }
  };

  const tabs = [
    { id: 'ALL', label: 'All Plugins' },
    { id: 'PLATFORM', label: 'Social Platforms' },
    { id: 'AI_PROVIDER', label: 'AI Providers' },
    { id: 'STORAGE', label: 'Storage Drivers' },
    { id: 'MEDIA_PROCESSOR', label: 'Media Processors' },
    { id: 'WORKFLOW_ACTION', label: 'Workflow Actions' }
  ];

  const getTypeIcon = (type: string) => {
    switch (type.toUpperCase()) {
      case 'PLATFORM': return Share2;
      case 'AI_PROVIDER': return Sparkles;
      case 'STORAGE': return HardDrive;
      case 'MEDIA_PROCESSOR': return Cpu;
      case 'WORKFLOW_ACTION': return Layers;
      default: return Puzzle;
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="bg-paper border border-rule rounded-panel p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Puzzle className="w-6 h-6 text-accent" />
            <h1 className="text-2xl font-bold text-ink tracking-tight">Plugin Ecosystem & Extensibility</h1>
          </div>
          <p className="text-xs text-muted">
            Manage built-in and community plugin extensions across platforms, AI providers, storage drivers, and workflow actions.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadPlugins}
            className="px-3.5 py-2 text-xs font-semibold text-ink-2 bg-paper-2 hover:bg-paper-3 border border-rule rounded-control flex items-center gap-2 transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="flex items-center gap-1 bg-paper p-1.5 rounded-panel border border-rule overflow-x-auto">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 rounded-control text-xs font-semibold whitespace-nowrap transition-colors duration-150 border ${
              activeTab === tab.id
                ? 'bg-paper-3 text-ink border-rule-2'
                : 'border-transparent text-muted hover:text-ink-2 hover:bg-paper-2'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Plugins Grid */}
      {loading ? (
        <div className="py-20 text-center text-xs text-muted flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-accent" />
          <span>Loading plugin registry...</span>
        </div>
      ) : plugins.length === 0 ? (
        <div className="py-16 text-center bg-paper border border-dashed border-rule rounded-panel p-8 space-y-2">
          <Puzzle className="w-10 h-10 text-muted mx-auto" />
          <h3 className="text-sm font-semibold text-ink">No plugins found</h3>
          <p className="text-xs text-muted">No registered plugins match the selected category filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {plugins.map((plugin) => {
            const Icon = getTypeIcon(plugin.type);
            const isWorking = actionLoading === plugin.id;
            return (
              <div
                key={plugin.id}
                className="bg-paper border border-rule hover:border-rule-2 rounded-card p-5 space-y-4 transition-colors duration-150"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center space-x-3">
                    <div className="p-2.5 bg-paper-2 border border-rule rounded-control text-accent">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-ink">{plugin.name}</h3>
                        <span className="text-[10px] font-mono tabular-nums text-muted bg-paper-2 px-1.5 py-0.5 rounded-keycap">v{plugin.version}</span>
                      </div>
                      <p className="text-xs text-muted mt-0.5">{plugin.description}</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => togglePlugin(plugin)}
                    disabled={isWorking}
                    className={`p-2 rounded-control border transition-colors duration-150 flex items-center gap-1.5 text-xs font-semibold ${
                      plugin.enabled
                        ? 'bg-success-soft text-success border-success-border hover:bg-paper-3'
                        : 'bg-paper-2 text-muted border-rule hover:text-ink'
                    }`}
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{plugin.enabled ? 'Enabled' : 'Disabled'}</span>
                  </button>
                </div>

                {/* Capabilities & Permissions */}
                <div className="space-y-2 pt-2 border-t border-rule text-xs">
                  {plugin.capabilities && plugin.capabilities.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-muted font-mono text-[10px]">Capabilities:</span>
                      {plugin.capabilities.map((cap) => (
                        <span key={cap} className="px-2 py-0.5 bg-accent-soft text-accent-ink border border-accent-border rounded-keycap text-[10px]">
                          {cap}
                        </span>
                      ))}
                    </div>
                  )}

                  {plugin.permissions && plugin.permissions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-muted font-mono text-[10px]">Permissions:</span>
                      {plugin.permissions.map((perm) => (
                        <span key={perm} className="px-2 py-0.5 bg-paper-2 text-muted rounded-keycap text-[10px]">
                          {perm}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer Controls */}
                <div className="flex items-center justify-between pt-2 border-t border-rule text-xs">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono">
                    <span className="text-muted">Author: {plugin.author}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleHealthCheck(plugin.id)}
                    className="text-xs text-accent hover:underline font-medium flex items-center gap-1"
                  >
                    <Activity className="w-3.5 h-3.5" />
                    <span>Check Health</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Activity(props: any) {
  return (
    <svg {...props} fill="none" stroke="currentColor" viewBox="0 0 24 24">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
    </svg>
  );
}
