"use client";

import React, { useState, useEffect } from 'react';
import { 
  AutomationRule, AutomationExecution, AutomationActionExecution, AutomationDetailResponse
} from '@/types';
import { api } from '@/lib/api';
import { 
  Cpu, Play, Pause, Plus, RefreshCw, AlertTriangle, CheckCircle, XCircle, Trash2, 
  Eye, Zap, Shield, HelpCircle, FileText, ChevronRight, Check, AlertCircle, Clock, ArrowRight
} from 'lucide-react';

export default function AutomationsPage() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [selectedRule, setSelectedRule] = useState<AutomationDetailResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [creating, setCreating] = useState(false);
  const [running, setRunning] = useState<string | null>(null);
  const [dryRunning, setDryRunning] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Content for dry-runs & testing
  const [contents, setContents] = useState<any[]>([]);
  const [selectedContentId, setSelectedContentId] = useState('');
  const [dryRunResult, setDryRunResult] = useState<any>(null);

  // Wizard state
  const [showWizard, setShowWizard] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  
  // Wizard creation form fields
  const [wizardData, setWizardData] = useState({
    name: '',
    description: '',
    trigger_type: 'CONTENT_READY',
    scope: 'AUTO_APPROVE',
    conditions: [] as any[],
    actions: [] as any[],
    cooldown_minutes: 60,
    max_runs_per_day: 5
  });

  // Current building condition
  const [newCondition, setNewCondition] = useState({
    field: 'content_type',
    operator: '==',
    value: 'VIDEO'
  });

  // Current building action
  const [newAction, setNewAction] = useState({
    type: 'GENERATE_CLIPS',
    platform: 'linkedin',
    platforms: ['LINKEDIN', 'X'] as string[],
    target_count: 3,
    burn_captions: false,
    caption_style: 'BOLD_PUNCH'
  });

  const loadRules = async () => {
    try {
      setLoadingList(true);
      const list = await api.getAutomationRules();
      setRules(list || []);
    } catch (err: any) {
      console.error("Failed to load rules:", err);
      setErrorMsg("Failed to load automation rules.");
    } finally {
      setLoadingList(false);
    }
  };

  const loadContents = async () => {
    try {
      const res = await api.getContentList();
      setContents(res.items || []);
      if (res.items && res.items.length > 0) {
        setSelectedContentId(res.items[0].id);
      }
    } catch (err) {
      console.error("Failed to load contents:", err);
    }
  };

  useEffect(() => {
    loadRules();
    loadContents();
  }, []);

  const handleSelectRule = async (id: string) => {
    try {
      setLoadingDetails(true);
      setErrorMsg(null);
      setDryRunResult(null);
      const details = await api.getAutomationRule(id);
      setSelectedRule(details);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load automation details.");
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleToggleEnable = async (rule: AutomationRule) => {
    try {
      setErrorMsg(null);
      if (rule.enabled) {
        await api.disableAutomationRule(rule.id);
      } else {
        await api.enableAutomationRule(rule.id);
      }
      await loadRules();
      if (selectedRule && selectedRule.rule.id === rule.id) {
        await handleSelectRule(rule.id);
      }
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to toggle rule state.");
    }
  };

  const handleDeleteRule = async (id: string) => {
    if (!confirm("Are you sure you want to delete this rule?")) return;
    try {
      setErrorMsg(null);
      await api.deleteAutomationRule(id);
      setSelectedRule(null);
      await loadRules();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to delete rule.");
    }
  };

  const handleManualRun = async (id: string) => {
    if (!selectedContentId) {
      setErrorMsg("Please select a content item to trigger the run.");
      return;
    }
    try {
      setRunning(id);
      setErrorMsg(null);
      await api.runAutomationRuleManual(id, selectedContentId);
      setSuccessMsg("Manual execution queued successfully.");
      await handleSelectRule(id);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to trigger manual execution.");
    } finally {
      setRunning(null);
    }
  };

  const handleDryRun = async (id: string) => {
    if (!selectedContentId) {
      setErrorMsg("Please select a content item to test dry-run.");
      return;
    }
    try {
      setDryRunning(id);
      setErrorMsg(null);
      setDryRunResult(null);
      const res = await api.dryRunAutomationRule(id, selectedContentId);
      setDryRunResult(res);
    } catch (err: any) {
      setErrorMsg(err.message || "Dry run failed.");
    } finally {
      setDryRunning(null);
    }
  };

  const handleCreateFromTemplate = async (templateName: string) => {
    try {
      setErrorMsg(null);
      const customName = prompt("Enter a name for this automation:", `My ${templateName.replace(/_/g, ' ')}`);
      if (!customName) return;

      await api.createAutomationRuleFromTemplate(templateName, customName);
      setSuccessMsg("Automation created from template!");
      await loadRules();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to instantiate template.");
    }
  };

  const handleSaveWizard = async () => {
    if (!wizardData.name.trim()) {
      setErrorMsg("Automation name is required.");
      return;
    }
    try {
      setErrorMsg(null);
      const newRule = await api.createAutomationRule(wizardData);
      setSuccessMsg(`Automation '${newRule.name}' created successfully!`);
      setShowWizard(false);
      // Reset form
      setWizardData({
        name: '',
        description: '',
        trigger_type: 'CONTENT_READY',
        scope: 'AUTO_APPROVE',
        conditions: [],
        actions: [],
        cooldown_minutes: 60,
        max_runs_per_day: 5
      });
      setWizardStep(1);
      await loadRules();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save rule.");
    }
  };

  const addCondition = () => {
    setWizardData({
      ...wizardData,
      conditions: [...wizardData.conditions, { ...newCondition }]
    });
  };

  const removeCondition = (idx: number) => {
    const updated = [...wizardData.conditions];
    updated.splice(idx, 1);
    setWizardData({ ...wizardData, conditions: updated });
  };

  const addAction = () => {
    setWizardData({
      ...wizardData,
      actions: [...wizardData.actions, { ...newAction }]
    });
  };

  const removeAction = (idx: number) => {
    const updated = [...wizardData.actions];
    updated.splice(idx, 1);
    setWizardData({ ...wizardData, actions: updated });
  };

  const activeRules = rules.filter(r => r.enabled);
  const pausedRules = rules.filter(r => !r.enabled);

  return (
    <div className="space-y-6 pb-12">
      {/* Title */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-2 gap-4">
        <div>
          <h1 className="text-2xl font-semibold font-display tracking-tight flex items-center gap-3 text-ink">
            <Cpu className="w-7 h-7 text-accent" />
            Automation & Distribution Engine
          </h1>
          <p className="text-sm text-muted mt-1">
            Configure closed-loop workflows to automatically transform, schedule, and publish your content.
          </p>
        </div>

        <button 
          type="button"
          onClick={() => { setShowWizard(true); setErrorMsg(null); }}
          className="flex items-center gap-2 px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink font-semibold rounded-control text-xs transition-colors duration-150"
        >
          <Plus className="w-4 h-4" />
          Create Automation
        </button>
      </div>

      {/* Messages */}
      {errorMsg && (
        <div className="p-4 bg-error-soft border border-error-border text-error rounded-card flex items-start gap-3 text-xs">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{errorMsg}</div>
        </div>
      )}
      {successMsg && (
        <div className="p-4 bg-success-soft border border-success-border text-success rounded-card flex items-start gap-3 text-xs">
          <CheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <div>{successMsg}</div>
        </div>
      )}

      {/* Quick Templates */}
      <div>
        <h3 className="text-sm font-semibold text-ink-2 mb-3">Pre-packaged Templates</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-paper border border-rule p-5 rounded-card hover:border-rule-2 transition-colors duration-150 flex flex-col justify-between">
            <div>
              <div className="font-semibold text-ink mb-1 flex items-center gap-1.5">
                <span>Long Video</span>
                <ArrowRight className="w-3.5 h-3.5 text-muted" />
                <span>Shorts</span>
              </div>
              <p className="text-xs text-muted">Discover vertical clips, render them, and burn BOLD_PUNCH captions automatically whenever video content is uploaded.</p>
            </div>
            <button 
              type="button"
              onClick={() => handleCreateFromTemplate('auto_clip_generator')}
              className="mt-4 text-xs font-medium text-accent hover:underline flex items-center gap-1 w-fit"
            >
              Use Template <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div className="bg-paper border border-rule p-5 rounded-card hover:border-rule-2 transition-colors duration-150 flex flex-col justify-between">
            <div>
              <div className="font-semibold text-ink mb-1">Auto Carousel Generator</div>
              <p className="text-xs text-muted">Plan and rasterize full slide deck carousels in EDITORIAL template when text content is marked READY.</p>
            </div>
            <button 
              type="button"
              onClick={() => handleCreateFromTemplate('auto_carousel_generator')}
              className="mt-4 text-xs font-medium text-accent hover:underline flex items-center gap-1 w-fit"
            >
              Use Template <ChevronRight className="w-3 h-3" />
            </button>
          </div>

          <div className="bg-paper border border-rule p-5 rounded-card hover:border-rule-2 transition-colors duration-150 flex flex-col justify-between">
            <div>
              <div className="font-semibold text-ink mb-1">Auto Social Distribution</div>
              <p className="text-xs text-muted">Instantly generate cross-platform captions and queue scheduling when you approve a video variant.</p>
            </div>
            <button 
              type="button"
              onClick={() => handleCreateFromTemplate('auto_social_distribution')}
              className="mt-4 text-xs font-medium text-accent hover:underline flex items-center gap-1 w-fit"
            >
              Use Template <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Rules List */}
        <div className="lg:col-span-1 space-y-6">
          {/* Active Rules */}
          <div>
            <h3 className="text-xs font-medium text-muted mb-3 tabular-nums">Active Rules ({activeRules.length})</h3>
            {activeRules.length === 0 ? (
              <div className="p-4 bg-paper/40 text-center text-xs text-muted rounded-card border border-dashed border-rule">
                No active automations.
              </div>
            ) : (
              <div className="space-y-2.5">
                {activeRules.map(rule => (
                  <div 
                    key={rule.id}
                    onClick={() => handleSelectRule(rule.id)}
                    className={`p-4 bg-paper border rounded-card cursor-pointer transition-colors duration-150 flex items-center justify-between ${
                      selectedRule?.rule.id === rule.id ? 'border-accent-border bg-paper-2' : 'border-rule hover:border-rule-2'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-medium text-ink truncate text-sm">{rule.name}</div>
                      <div className="text-[11px] font-mono text-accent mt-0.5">{rule.trigger_type}</div>
                    </div>
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleToggleEnable(rule); }}
                      className="px-2 py-1 bg-success-soft border border-success-border text-success text-[10px] font-medium rounded-control transition-colors duration-150 flex items-center gap-1 shrink-0"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" /> Active
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Paused/Disabled Rules */}
          <div>
            <h3 className="text-xs font-medium text-muted mb-3 tabular-nums">Paused / Error Rules ({pausedRules.length})</h3>
            {pausedRules.length === 0 ? (
              <div className="p-4 bg-paper/40 text-center text-xs text-muted rounded-card border border-dashed border-rule">
                No paused rules.
              </div>
            ) : (
              <div className="space-y-2.5">
                {pausedRules.map(rule => (
                  <div 
                    key={rule.id}
                    onClick={() => handleSelectRule(rule.id)}
                    className={`p-4 bg-paper border rounded-card cursor-pointer transition-colors duration-150 flex items-center justify-between ${
                      selectedRule?.rule.id === rule.id ? 'border-error-border bg-paper-2' : 'border-rule hover:border-rule-2'
                    }`}
                  >
                    <div className="truncate pr-2">
                      <div className="font-medium text-ink truncate text-sm">{rule.name}</div>
                      <div className="text-[11px] text-muted mt-0.5">{rule.status === 'ERROR' ? 'Paused on error' : 'Paused'}</div>
                    </div>
                    <button 
                      type="button"
                      onClick={(e) => { e.stopPropagation(); handleToggleEnable(rule); }}
                      className="px-2 py-1 bg-paper-2 border border-rule text-ink-2 text-[10px] font-medium rounded-control hover:bg-paper-3 transition-colors duration-150 flex items-center gap-1 shrink-0"
                    >
                      <Pause className="w-2.5 h-2.5 fill-current" /> Paused
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Selected Rule Details */}
        <div className="lg:col-span-2">
          {loadingDetails ? (
            <div className="bg-paper border border-rule p-12 rounded-panel flex flex-col items-center justify-center text-muted gap-3">
              <RefreshCw className="w-7 h-7 animate-spin text-accent" />
              <span className="text-xs">Fetching automation details...</span>
            </div>
          ) : selectedRule ? (
            <div className="bg-paper border border-rule rounded-panel p-6 lg:p-8 space-y-6">
              
              {/* Header */}
              <div className="flex justify-between items-start border-b border-rule pb-5">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-semibold text-ink">{selectedRule.rule.name}</h2>
                    {selectedRule.rule.status === 'ERROR' && (
                      <span className="px-2 py-0.5 bg-error-soft border border-error-border text-error text-[10px] font-medium rounded-full flex items-center gap-1">
                        <AlertTriangle className="w-2.5 h-2.5" /> Error
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-muted mt-1">{selectedRule.rule.description || 'No description provided.'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button 
                    type="button"
                    onClick={() => handleToggleEnable(selectedRule.rule)}
                    className="px-3 py-2 bg-paper-2 hover:bg-paper-3 border border-rule rounded-control text-ink-2 text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                  >
                    {selectedRule.rule.enabled ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {selectedRule.rule.enabled ? 'Pause' : 'Activate'}
                  </button>
                  <button 
                    type="button"
                    onClick={() => handleDeleteRule(selectedRule.rule.id)}
                    className="p-2 bg-error-soft hover:bg-error-soft border border-error-border text-error rounded-control transition-colors duration-150"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Stats Card */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 bg-paper-2 p-4 rounded-card border border-rule">
                <div>
                  <div className="text-xs text-muted">Total Runs</div>
                  <div className="text-lg font-semibold text-ink mt-0.5 tabular-nums">{selectedRule.metrics.total_runs}</div>
                </div>
                <div>
                  <div className="text-xs text-muted">Success Rate</div>
                  <div className="text-lg font-semibold text-success mt-0.5 tabular-nums">{selectedRule.metrics.success_rate.toFixed(1)}%</div>
                </div>
                <div>
                  <div className="text-xs text-muted">Skipped Runs</div>
                  <div className="text-lg font-semibold text-warning mt-0.5 tabular-nums">{selectedRule.metrics.skipped_runs}</div>
                </div>
                <div>
                  <div className="text-xs text-muted">Failed Runs</div>
                  <div className="text-lg font-semibold text-error mt-0.5 tabular-nums">{selectedRule.metrics.failed_runs}</div>
                </div>
              </div>

              {/* Pipeline Logic Flow Visualizer */}
              <div>
                <h3 className="text-sm font-semibold text-ink-2 mb-3 flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-accent" /> Pipeline Configuration
                </h3>
                <div className="bg-paper-2 border border-rule p-5 rounded-card space-y-4">
                  <div>
                    <span className="text-xs font-medium text-muted">When event occurs</span>
                    <div className="text-sm font-semibold font-mono text-accent mt-1">{selectedRule.rule.trigger_type}</div>
                  </div>

                  {selectedRule.rule.conditions.length > 0 && (
                    <div>
                      <span className="text-xs font-medium text-muted">If conditions match</span>
                      <div className="space-y-1.5 mt-1.5">
                        {selectedRule.rule.conditions.map((cond, idx) => (
                          <div key={idx} className="text-xs flex items-center gap-2 bg-paper px-3 py-1.5 rounded-control border border-rule w-fit">
                            <span className="text-muted">{cond.field}</span>
                            <span className="text-accent font-mono font-semibold">{cond.operator}</span>
                            <span className="text-ink font-medium">{cond.value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <span className="text-xs font-medium text-muted">Then execute actions</span>
                    <div className="space-y-2 mt-2">
                      {selectedRule.rule.actions.map((act, idx) => (
                        <div key={idx} className="text-xs bg-paper border border-rule p-3 rounded-control flex items-center justify-between">
                          <div>
                            <span className="font-semibold text-ink block">{act.type}</span>
                            <span className="text-[11px] text-muted">
                              {act.type === 'GENERATE_CLIPS' && `Target clips: ${act.target_count || 3} styled as ${act.caption_style}`}
                              {act.type === 'GENERATE_CAROUSEL' && `Template: ${act.template || 'MINIMAL'} count: ${act.slide_count || 5}`}
                              {act.type === 'PUBLISH' && `Platform: ${act.platform}`}
                              {act.type === 'SCHEDULE_PUBLICATION' && `Platform: ${act.platform} delay: ${act.delay_hours || 2}h`}
                              {act.type === 'CREATE_EXPERIMENT' && `Metric: ${act.primary_metric || 'engagement_rate'} scope: ${act.scope || 'HOOK'}`}
                              {act.type === 'SEND_NOTIFICATION' && `Custom notification alert`}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 bg-paper-2 border border-rule text-[10px] font-medium text-ink-2 rounded-keycap">
                            {selectedRule.rule.scope === 'REQUIRE_APPROVAL' ? 'Requires Approval' : 'Auto Approve'}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Limits and safety constraints */}
              <div className="border-t border-rule pt-5">
                <h3 className="text-sm font-semibold text-ink-2 mb-3 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-success" /> Safety & Guardrails
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="bg-paper-2 p-3 rounded-control border border-rule flex justify-between items-center tabular-nums">
                    <span className="text-muted">Cooldown limit:</span>
                    <span className="font-semibold text-ink">{selectedRule.rule.cooldown_minutes} minutes</span>
                  </div>
                  <div className="bg-paper-2 p-3 rounded-control border border-rule flex justify-between items-center tabular-nums">
                    <span className="text-muted">Max runs/day:</span>
                    <span className="font-semibold text-ink">{selectedRule.rule.max_runs_per_day} runs</span>
                  </div>
                  <div className="bg-paper-2 p-3 rounded-control border border-rule flex justify-between items-center tabular-nums">
                    <span className="text-muted">Last run timestamp:</span>
                    <span className="font-semibold text-ink">
                      {selectedRule.rule.last_run_at ? new Date(selectedRule.rule.last_run_at).toLocaleString() : 'Never'}
                    </span>
                  </div>
                  <div className="bg-paper-2 p-3 rounded-control border border-rule flex justify-between items-center tabular-nums">
                    <span className="text-muted">Next eligible run:</span>
                    <span className="font-semibold text-ink">
                      {selectedRule.rule.next_run_at ? new Date(selectedRule.rule.next_run_at).toLocaleString() : 'Immediate'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Execution testing / dry run */}
              <div className="border-t border-rule pt-5 space-y-4">
                <h3 className="text-sm font-semibold text-ink-2">Run Preview & Testing</h3>
                <div className="flex flex-col md:flex-row gap-4 items-end bg-paper-2 p-4 rounded-card border border-rule">
                  <div className="w-full md:w-2/3 space-y-1.5">
                    <label className="text-xs font-medium text-muted block">Select Content to Test</label>
                    <select 
                      value={selectedContentId}
                      onChange={(e) => setSelectedContentId(e.target.value)}
                      className="w-full bg-paper border border-rule text-xs text-ink p-2.5 rounded-control focus:outline-none focus:border-accent-border"
                    >
                      {contents.map(c => (
                        <option key={c.id} value={c.id}>[{c.content_type}] {c.title}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex gap-2 w-full md:w-auto shrink-0">
                    <button 
                      type="button"
                      onClick={() => handleDryRun(selectedRule.rule.id)}
                      disabled={dryRunning === selectedRule.rule.id}
                      className="flex-1 md:flex-initial px-4 py-2.5 bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 font-medium text-xs rounded-control transition-colors duration-150 flex items-center justify-center gap-1.5"
                    >
                      {dryRunning === selectedRule.rule.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                      Dry Run
                    </button>
                    <button 
                      type="button"
                      onClick={() => handleManualRun(selectedRule.rule.id)}
                      disabled={running === selectedRule.rule.id}
                      className="flex-1 md:flex-initial px-4 py-2.5 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink font-semibold text-xs rounded-control transition-colors duration-150 flex items-center justify-center gap-1.5"
                    >
                      {running === selectedRule.rule.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                      Run Now
                    </button>
                  </div>
                </div>

                {dryRunResult && (
                  <div className="bg-paper-2 border border-rule p-4 rounded-card space-y-2">
                    <div className="font-semibold text-xs flex items-center gap-2">
                      {dryRunResult.conditions_passed ? (
                        <span className="text-success flex items-center gap-1"><Check className="w-4 h-4" /> Conditions Passed</span>
                      ) : (
                        <span className="text-warning flex items-center gap-1"><AlertTriangle className="w-4 h-4" /> Conditions Failed</span>
                      )}
                    </div>
                    <div className="text-xs text-muted">{dryRunResult.preview_message}</div>
                  </div>
                )}
              </div>

              {/* Execution History */}
              <div className="border-t border-rule pt-5">
                <h3 className="text-sm font-semibold text-ink-2 mb-3 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-accent" /> Recent Runs & Executions
                </h3>
                {selectedRule.executions.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted bg-paper-2 rounded-card border border-rule">
                    No executions recorded.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-muted">
                      <thead className="bg-paper-2 text-ink-2 border-b border-rule">
                        <tr>
                          <th className="p-3 font-medium">Run ID</th>
                          <th className="p-3 font-medium">Trigger Event</th>
                          <th className="p-3 font-medium">Entity</th>
                          <th className="p-3 font-medium">Status</th>
                          <th className="p-3 font-medium">Timestamp</th>
                          <th className="p-3 font-medium">Error/Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-rule">
                        {selectedRule.executions.map(exec => (
                          <tr key={exec.id} className="hover:bg-paper-2 transition-colors duration-150">
                            <td className="p-3 font-mono text-[10px] text-ink-2">{exec.id}</td>
                            <td className="p-3 capitalize">{exec.trigger_event}</td>
                            <td className="p-3 font-mono text-[10px]">{exec.trigger_entity_id}</td>
                            <td className="p-3">
                              <span className={`px-2 py-0.5 text-[10px] font-medium rounded-full border ${
                                exec.status === 'SUCCEEDED' ? 'bg-success-soft text-success border-success-border' :
                                exec.status === 'FAILED' ? 'bg-error-soft text-error border-error-border' :
                                exec.status === 'SKIPPED' ? 'bg-warning-soft text-warning border-warning-border' :
                                exec.status === 'WAITING' ? 'bg-accent-soft text-accent border-accent-border' :
                                'bg-paper-2 text-ink-2 border-rule'
                              }`}>
                                {exec.status}
                              </span>
                            </td>
                            <td className="p-3 tabular-nums">{new Date(exec.created_at).toLocaleString()}</td>
                            <td className="p-3 text-[10px] text-muted truncate max-w-[150px]">{exec.error || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <div className="bg-paper border border-rule p-24 rounded-panel flex flex-col items-center justify-center text-muted gap-4 text-center">
              <Cpu className="w-14 h-14 text-muted opacity-60" />
              <div>
                <div className="text-base font-semibold text-ink">No Automation Selected</div>
                <p className="text-xs text-muted mt-1 max-w-[280px]">Select an automation rule from the left panel to preview details, dry-run, or view execution logs.</p>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Creation Wizard Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 w-full max-w-xl rounded-panel p-6 lg:p-8 space-y-6 relative">
            
            {/* Steps Indicator */}
            <div className="flex items-center justify-between border-b border-rule pb-4">
              <h3 className="text-base font-semibold text-ink">Create Automation Rule</h3>
              <span className="text-xs font-medium text-accent tabular-nums">Step {wizardStep} of 6</span>
            </div>

            {wizardStep === 1 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 1: Choose trigger</div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted block">Automation Name</label>
                  <input 
                    type="text"
                    value={wizardData.name}
                    onChange={(e) => setWizardData({ ...wizardData, name: e.target.value })}
                    placeholder="E.g. Auto Clip Publisher"
                    className="w-full bg-paper-2 border border-rule text-xs text-ink p-2.5 rounded-control focus:outline-none focus:border-accent-border"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-muted block">Description</label>
                  <textarea 
                    value={wizardData.description}
                    onChange={(e) => setWizardData({ ...wizardData, description: e.target.value })}
                    placeholder="Enter what this automation accomplishes"
                    rows={2}
                    className="w-full bg-paper-2 border border-rule text-xs text-ink p-2.5 rounded-control focus:outline-none focus:border-accent-border"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-muted block">Trigger Event Type</label>
                  <select 
                    value={wizardData.trigger_type}
                    onChange={(e) => setWizardData({ ...wizardData, trigger_type: e.target.value })}
                    className="w-full bg-paper-2 border border-rule text-xs text-ink p-2.5 rounded-control focus:outline-none focus:border-accent-border"
                  >
                    <option value="CONTENT_READY">CONTENT_READY (Video/Text draft uploaded)</option>
                    <option value="CLIP_CREATED">CLIP_CREATED (AI clip variant is ready)</option>
                    <option value="CAROUSEL_READY">CAROUSEL_READY (Slide deck is rendered)</option>
                    <option value="CONTENT_APPROVED">CONTENT_APPROVED (Human approves content)</option>
                    <option value="ANALYTICS_UPDATED">ANALYTICS_UPDATED (Telemetry sync checks completed)</option>
                    <option value="EXPERIMENT_COMPLETED">EXPERIMENT_COMPLETED (A/B evaluation finishes)</option>
                    <option value="RECOMMENDATION_CREATED">RECOMMENDATION_CREATED (AI pattern recommendation)</option>
                  </select>
                </div>
              </div>
            )}

            {wizardStep === 2 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 2: Choose conditions (Optional)</div>
                <div className="bg-paper-2 p-4 border border-rule rounded-card grid grid-cols-3 gap-2">
                  <div>
                    <select 
                      value={newCondition.field}
                      onChange={(e) => setNewCondition({ ...newCondition, field: e.target.value })}
                      className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                    >
                      <option value="content_type">content_type</option>
                      <option value="duration">duration (seconds)</option>
                      <option value="status">status</option>
                    </select>
                  </div>
                  <div>
                    <select 
                      value={newCondition.operator}
                      onChange={(e) => setNewCondition({ ...newCondition, operator: e.target.value })}
                      className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                    >
                      <option value="==">equals (==)</option>
                      <option value="!=">not equals (!=)</option>
                      <option value=">">greater than (&gt;)</option>
                      <option value="<">less than (&lt;)</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <input 
                      type="text"
                      value={newCondition.value}
                      onChange={(e) => setNewCondition({ ...newCondition, value: e.target.value })}
                      className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                    />
                    <button 
                      type="button"
                      onClick={addCondition}
                      className="px-3 bg-primary-fill hover:bg-primary-fill-hover text-xs font-semibold rounded-control text-primary-ink transition-colors duration-150"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted">Active Conditions Checklist:</div>
                  {wizardData.conditions.length === 0 ? (
                    <div className="text-xs text-muted italic">No conditions added. Runs unconditionally on trigger.</div>
                  ) : (
                    <div className="space-y-2">
                      {wizardData.conditions.map((c, idx) => (
                        <div key={idx} className="flex justify-between items-center text-xs bg-paper-2 p-2 rounded-control border border-rule">
                          <span>{c.field} {c.operator} {c.value}</span>
                          <button type="button" onClick={() => removeCondition(idx)} className="text-error hover:underline">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {wizardStep === 3 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 3: Choose actions</div>
                <div className="bg-paper-2 p-4 border border-rule rounded-card space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs font-medium text-muted block mb-1">Action Type</label>
                      <select 
                        value={newAction.type}
                        onChange={(e) => setNewAction({ ...newAction, type: e.target.value })}
                        className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                      >
                        <option value="GENERATE_CLIPS">GENERATE_CLIPS</option>
                        <option value="GENERATE_CAROUSEL">GENERATE_CAROUSEL</option>
                        <option value="GENERATE_PLATFORM_COPY">GENERATE_PLATFORM_COPY</option>
                        <option value="SCHEDULE_PUBLICATION">SCHEDULE_PUBLICATION</option>
                        <option value="PUBLISH">PUBLISH</option>
                        <option value="CREATE_EXPERIMENT">CREATE_EXPERIMENT</option>
                        <option value="SEND_NOTIFICATION">SEND_NOTIFICATION</option>
                      </select>
                    </div>

                    {newAction.type === 'SCHEDULE_PUBLICATION' || newAction.type === 'PUBLISH' ? (
                      <div>
                        <label className="text-xs font-medium text-muted block mb-1">Platform Destination</label>
                        <select 
                          value={newAction.platform}
                          onChange={(e) => setNewAction({ ...newAction, platform: e.target.value })}
                          className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                        >
                          <option value="linkedin">LinkedIn</option>
                          <option value="x">X (Twitter)</option>
                          <option value="youtube">YouTube</option>
                          <option value="instagram">Instagram</option>
                        </select>
                      </div>
                    ) : newAction.type === 'GENERATE_CLIPS' ? (
                      <div>
                        <label className="text-xs font-medium text-muted block mb-1">Caption style</label>
                        <select 
                          value={newAction.caption_style}
                          onChange={(e) => setNewAction({ ...newAction, caption_style: e.target.value })}
                          className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control"
                        >
                          <option value="BOLD_PUNCH">BOLD_PUNCH</option>
                          <option value="CLEAN_SUBTITLE">CLEAN_SUBTITLE</option>
                          <option value="KINETIC_HIGHLIGHT">KINETIC_HIGHLIGHT</option>
                        </select>
                      </div>
                    ) : (
                      <div className="opacity-40">
                        <label className="text-xs font-medium text-muted block mb-1">Additional params</label>
                        <input type="text" disabled placeholder="N/A" className="w-full bg-paper border border-rule text-xs text-ink p-2 rounded-control" />
                      </div>
                    )}
                  </div>
                  <button 
                    type="button"
                    onClick={addAction}
                    className="w-full py-2 bg-primary-fill hover:bg-primary-fill-hover text-xs font-semibold rounded-control text-primary-ink transition-colors duration-150"
                  >
                    Add Action to Flow
                  </button>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-medium text-muted">Configured Actions Flow:</div>
                  {wizardData.actions.length === 0 ? (
                    <div className="text-xs text-muted italic">Please add at least one action to proceed.</div>
                  ) : (
                    <div className="space-y-2">
                      {wizardData.actions.map((a, idx) => (
                        <div key={idx} className="flex justify-between items-center text-xs bg-paper-2 p-2 rounded-control border border-rule">
                          <span className="font-semibold text-ink">{a.type}</span>
                          <button type="button" onClick={() => removeAction(idx)} className="text-error hover:underline">Remove</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {wizardStep === 4 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 4: Configure approval gates</div>
                <div className="space-y-3">
                  <label className="text-xs font-medium text-muted block">Approval Mode</label>
                  <div className="grid grid-cols-2 gap-4">
                    <div 
                      onClick={() => setWizardData({ ...wizardData, scope: 'AUTO_APPROVE' })}
                      className={`p-4 border rounded-card cursor-pointer text-center transition-colors duration-150 ${
                        wizardData.scope === 'AUTO_APPROVE' ? 'border-accent-border bg-accent-soft' : 'border-rule hover:border-rule-2 bg-paper-2'
                      }`}
                    >
                      <div className="font-semibold text-xs text-ink">Auto Approve</div>
                      <div className="text-[11px] text-muted mt-1">Actions publish automatically without human intervention.</div>
                    </div>
                    <div 
                      onClick={() => setWizardData({ ...wizardData, scope: 'REQUIRE_APPROVAL' })}
                      className={`p-4 border rounded-card cursor-pointer text-center transition-colors duration-150 ${
                        wizardData.scope === 'REQUIRE_APPROVAL' ? 'border-accent-border bg-accent-soft' : 'border-rule hover:border-rule-2 bg-paper-2'
                      }`}
                    >
                      <div className="font-semibold text-xs text-ink">Require Approval</div>
                      <div className="text-[11px] text-muted mt-1">All generated copies/publications must be manually approved.</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {wizardStep === 5 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 5: Configure safety limits</div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted block">Cooldown Time (Minutes)</label>
                    <input 
                      type="number"
                      value={wizardData.cooldown_minutes}
                      onChange={(e) => setWizardData({ ...wizardData, cooldown_minutes: parseInt(e.target.value) })}
                      className="w-full bg-paper-2 border border-rule text-xs text-ink p-2.5 rounded-control tabular-nums"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-muted block">Max Runs per Day</label>
                    <input 
                      type="number"
                      value={wizardData.max_runs_per_day}
                      onChange={(e) => setWizardData({ ...wizardData, max_runs_per_day: parseInt(e.target.value) })}
                      className="w-full bg-paper-2 border border-rule text-xs text-ink p-2.5 rounded-control tabular-nums"
                    />
                  </div>
                </div>
                <p className="text-xs text-muted mt-2">These parameters protect the platform from runaway API calls or duplicate scheduling loops.</p>
              </div>
            )}

            {wizardStep === 6 && (
              <div className="space-y-4">
                <div className="font-semibold text-sm text-ink-2">Step 6: Review & Enable</div>
                <div className="bg-paper-2 p-4 border border-rule rounded-card text-xs space-y-3">
                  <div>
                    <span className="text-muted block font-medium">Name:</span>
                    <span className="text-ink text-sm font-semibold">{wizardData.name}</span>
                  </div>
                  <div>
                    <span className="text-muted block font-medium">Trigger:</span>
                    <span className="font-mono text-accent">{wizardData.trigger_type}</span>
                  </div>
                  <div>
                    <span className="text-muted block font-medium">Behavior preview statement:</span>
                    <span className="text-ink-2 font-medium italic block mt-1 tabular-nums">
                      "This automation will execute {wizardData.actions.length} action(s) with {
                        wizardData.scope === 'REQUIRE_APPROVAL' ? 'REQUIRED HUMAN APPROVAL' : 'AUTOMATIC PUBLISHING'
                      } whenever {wizardData.trigger_type} occurs, capped at {wizardData.max_runs_per_day} times/day."
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Controls */}
            <div className="flex justify-between items-center border-t border-rule pt-4">
              <button 
                type="button"
                onClick={() => setShowWizard(false)}
                className="px-4 py-2 text-xs font-medium text-muted hover:text-ink transition-colors duration-150"
              >
                Cancel
              </button>
              <div className="flex gap-2">
                {wizardStep > 1 && (
                  <button 
                    type="button"
                    onClick={() => setWizardStep(wizardStep - 1)}
                    className="px-4 py-2 bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 text-xs font-medium rounded-control transition-colors duration-150"
                  >
                    Back
                  </button>
                )}
                {wizardStep < 6 ? (
                  <button 
                    type="button"
                    onClick={() => setWizardStep(wizardStep + 1)}
                    disabled={wizardStep === 3 && wizardData.actions.length === 0}
                    className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover disabled:opacity-40 text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150"
                  >
                    Next
                  </button>
                ) : (
                  <button 
                    type="button"
                    onClick={handleSaveWizard}
                    className="px-4 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold rounded-control transition-colors duration-150"
                  >
                    Enable Automation
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

    </div>
  );
}
