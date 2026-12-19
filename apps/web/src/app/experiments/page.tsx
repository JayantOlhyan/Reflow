"use client";

import React, { useState, useEffect } from 'react';
import { 
  Experiment, ExperimentVariant, ExperimentResult, ExperimentWarning, ExperimentDetailResponse
} from '@/types';
import { api } from '@/lib/api';
import { 
  Beaker, Play, Plus, RefreshCw, AlertTriangle, CheckCircle, XCircle, ArrowRight, Download, HelpCircle, FileText, Database
} from 'lucide-react';

export default function ExperimentsPage() {
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [selectedExp, setSelectedExp] = useState<ExperimentDetailResponse | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [creating, setCreating] = useState(false);
  const [refreshing, setRefreshing] = useState<string | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  // Content list for wizard selection
  const [contents, setContents] = useState<any[]>([]);

  // Form State for Creation Wizard
  const [showWizard, setShowWizard] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    hypothesis: '',
    scope: 'HOOK',
    platform: 'linkedin',
    primary_metric: 'engagement_rate',
    control_content_id: '',
    treatment_content_id: '',
    control_variant_id: '',
    treatment_variant_id: '',
    control_publication_id: '',
    treatment_publication_id: '',
    minimum_sample_size: 5,
    confidence_level: 0.95,
    secondary_metrics: [] as string[]
  });
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load experiments
  const loadExperiments = async () => {
    try {
      setLoadingList(true);
      const list = await api.getExperimentsList();
      setExperiments(list);
    } catch (err: any) {
      console.error("Failed to load experiments:", err);
    } finally {
      setLoadingList(false);
    }
  };

  // Load contents for wizard dropdown
  const loadContents = async () => {
    try {
      const res = await api.getContentList({ limit: 100 });
      setContents(res.items || []);
    } catch (err) {
      console.error("Failed to load contents:", err);
    }
  };

  useEffect(() => {
    loadExperiments();
    loadContents();
  }, []);

  // View Details
  const handleViewDetails = async (id: string) => {
    try {
      setLoadingDetails(true);
      setErrorMsg(null);
      const details = await api.getExperimentDetails(id);
      setSelectedExp(details);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to load experiment details.");
    } finally {
      setLoadingDetails(false);
    }
  };

  // Start Experiment
  const handleStartExperiment = async (id: string) => {
    try {
      setStarting(id);
      setErrorMsg(null);
      const updated = await api.startExperiment(id);
      setSelectedExp(updated);
      await loadExperiments();
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to start experiment.");
    } finally {
      setStarting(null);
    }
  };

  // Refresh/Trigger sweep
  const handleRefreshExperiment = async (id: string) => {
    try {
      setRefreshing(id);
      setErrorMsg(null);
      await api.refreshExperiment(id);
      // Wait a moment for worker and reload details
      setTimeout(async () => {
        const updated = await api.getExperimentDetails(id);
        setSelectedExp(updated);
        await loadExperiments();
        setRefreshing(null);
      }, 1500);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to enqueue evaluation job.");
      setRefreshing(null);
    }
  };

  // Create Experiment Submit
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setCreating(true);
      setErrorMsg(null);

      if (!formData.name || !formData.hypothesis || !formData.control_content_id || !formData.treatment_content_id) {
        throw new Error("Please fill in all required fields.");
      }

      const res = await api.createExperiment(formData);
      setShowWizard(false);
      setSelectedExp(res);
      await loadExperiments();

      // Reset form
      setFormData({
        name: '',
        hypothesis: '',
        scope: 'HOOK',
        platform: 'linkedin',
        primary_metric: 'engagement_rate',
        control_content_id: '',
        treatment_content_id: '',
        control_variant_id: '',
        treatment_variant_id: '',
        control_publication_id: '',
        treatment_publication_id: '',
        minimum_sample_size: 5,
        confidence_level: 0.95,
        secondary_metrics: []
      });
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to create experiment.");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6 pb-12 text-ink-2">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-ink tracking-tight flex items-center gap-2">
            <Beaker className="w-6 h-6 text-accent" />
            Content Experimentation Hub
          </h1>
          <p className="text-xs text-muted mt-1">
            Design controlled A/B tests, measure content hypotheses, and calculate statistical confidence.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href={api.exportExperimentsCsvUrl()}
            download="experiments_export.csv"
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink bg-paper border border-rule hover:bg-paper-2 rounded-control transition-colors duration-150"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>

          <button
            type="button"
            onClick={() => setShowWizard(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-ink bg-primary-fill hover:bg-primary-fill-hover rounded-control transition-colors duration-150"
          >
            <Plus className="w-3.5 h-3.5" />
            New Experiment
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-error-soft border border-error-border text-error px-4 py-3 rounded-card text-xs flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Grid: Main Dashboard & Details Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Col: Experiments List */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-paper border border-rule rounded-card p-4">
            <h2 className="text-sm font-semibold text-ink mb-3">Experiments</h2>

            {loadingList ? (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="w-5 h-5 text-muted animate-spin" />
              </div>
            ) : experiments.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-rule rounded-control">
                <Beaker className="w-8 h-8 text-muted mx-auto mb-2" />
                <p className="text-xs text-muted">No experiments defined yet.</p>
                <button
                  type="button"
                  onClick={() => setShowWizard(true)}
                  className="mt-3 text-xs text-accent hover:underline font-semibold"
                >
                  Create one now
                </button>
              </div>
            ) : (
              <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
                {experiments.map((exp) => (
                  <button
                    type="button"
                    key={exp.id}
                    onClick={() => handleViewDetails(exp.id)}
                    className={`w-full text-left p-3 rounded-control border transition-colors duration-150 ${
                      selectedExp?.experiment.id === exp.id
                        ? 'bg-accent-soft border-accent-border text-ink'
                        : 'bg-paper-2/50 border-rule hover:border-rule-2 hover:bg-paper-2'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-xs font-semibold truncate text-ink">{exp.name}</h3>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium shrink-0 ${
                        exp.status === 'COMPLETED' ? 'bg-success-soft text-success border border-success-border' :
                        exp.status === 'RUNNING' ? 'bg-accent-soft text-accent-ink border border-accent-border' :
                        exp.status === 'INSUFFICIENT_DATA' ? 'bg-warning-soft text-warning border border-warning-border' :
                        'bg-paper-3 text-muted border border-rule'
                      }`}>
                        {exp.status}
                      </span>
                    </div>
                    <p className="text-[10px] text-muted line-clamp-2 mt-1">{exp.hypothesis}</p>
                    
                    <div className="flex items-center justify-between text-[9px] text-muted mt-2.5 pt-2 border-t border-rule/60">
                      <span>Scope: {exp.scope}</span>
                      <span className="capitalize">{exp.platform}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Col: Detail & Evaluation Scorecard */}
        <div className="lg:col-span-2 space-y-6">
          {loadingDetails ? (
            <div className="bg-paper border border-rule rounded-card p-8 flex items-center justify-center min-h-[400px]">
              <RefreshCw className="w-6 h-6 text-muted animate-spin" />
            </div>
          ) : selectedExp ? (
            <div className="bg-paper border border-rule rounded-card p-6 space-y-6">
              {/* Detail Header */}
              <div className="flex items-start justify-between gap-4 border-b border-rule pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-paper-2 border border-rule text-muted capitalize">
                      {selectedExp.experiment.platform}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full font-medium bg-paper-2 border border-rule text-muted">
                      Scope: {selectedExp.experiment.scope}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-ink mt-2">{selectedExp.experiment.name}</h2>
                  <p className="text-xs text-accent mt-1 italic">
                    Hypothesis: "{selectedExp.experiment.hypothesis}"
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedExp.experiment.status === 'DRAFT' && (
                    <button
                      type="button"
                      onClick={() => handleStartExperiment(selectedExp.experiment.id)}
                      disabled={starting === selectedExp.experiment.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-primary-ink bg-primary-fill hover:bg-primary-fill-hover disabled:opacity-50 rounded-control transition-colors duration-150"
                    >
                      {starting === selectedExp.experiment.id ? (
                        <RefreshCw className="w-3 h-3 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                      Start Test
                    </button>
                  )}

                  {selectedExp.experiment.status === 'RUNNING' && (
                    <button
                      type="button"
                      onClick={() => handleRefreshExperiment(selectedExp.experiment.id)}
                      disabled={refreshing === selectedExp.experiment.id}
                      className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink-2 bg-paper-2 border border-rule hover:bg-paper-3 disabled:opacity-50 rounded-control transition-colors duration-150"
                    >
                      <RefreshCw className={`w-3 h-3 ${refreshing === selectedExp.experiment.id ? 'animate-spin' : ''}`} />
                      Refresh Data
                    </button>
                  )}
                </div>
              </div>

              {/* Design Warnings */}
              {selectedExp.warnings && selectedExp.warnings.length > 0 && (
                <div className="bg-warning-soft border border-warning-border text-warning p-4 rounded-card space-y-2">
                  <div className="flex items-center gap-1.5 font-bold text-xs text-warning">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Potential Confounds & Flaws Detected
                  </div>
                  <ul className="list-disc list-inside text-[11px] space-y-1 pl-1">
                    {selectedExp.warnings.map((w, idx) => (
                      <li key={idx}><span className="font-semibold">[{w.code}]</span> {w.message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Scorecard / Evaluation Results */}
              <div className="space-y-4">
                <h3 className="text-xs font-semibold text-ink">Statistical Scorecard</h3>

                {selectedExp.experiment.status === 'DRAFT' ? (
                  <div className="text-center py-12 bg-paper-2/40 border border-rule rounded-card">
                    <Play className="w-8 h-8 text-muted mx-auto mb-2" />
                    <p className="text-xs text-ink font-medium">Experiment is in Draft</p>
                    <p className="text-[10px] text-muted mt-1 max-w-sm mx-auto">
                      Click the "Start Test" button above to transition it to running and begin evaluating metrics snapshots.
                    </p>
                  </div>
                ) : selectedExp.results.length === 0 ? (
                  <div className="text-center py-12 bg-accent-soft border border-accent-border text-accent-ink rounded-card space-y-2">
                    <Database className="w-8 h-8 mx-auto text-accent" />
                    <p className="text-xs font-bold text-ink">Honest Evaluation: Pending Data Alignment</p>
                    <p className="text-[10px] text-muted max-w-md mx-auto px-4">
                      All control and treatment observations must be evaluated at equivalent times since publish (e.g. 24h window).
                      If publications are younger than the target age, evaluation remains pending to prevent pre-mature age bias.
                    </p>
                    <div className="text-[10px] bg-paper-2 border border-rule px-3 py-1.5 rounded-control inline-block text-muted tabular-nums">
                      Sample Size: {selectedExp.variants.length} / Min Required: {selectedExp.experiment.minimum_sample_size}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {/* Scorecard Table */}
                    <div className="overflow-x-auto border border-rule rounded-card bg-paper-2/30">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-paper-2 border-b border-rule text-muted font-medium">
                            <th className="p-3">Variant</th>
                            <th className="p-3">Role</th>
                            <th className="p-3">Sample (n)</th>
                            <th className="p-3 capitalize">{selectedExp.experiment.primary_metric.replace('_', ' ')}</th>
                            <th className="p-3">Abs. Effect</th>
                            <th className="p-3">Rel. Effect</th>
                            <th className="p-3">P-Value</th>
                            <th className="p-3 text-center">Sig.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-rule">
                          {selectedExp.variants.map((v) => {
                            const res = selectedExp.results.find(r => r.variant_id === v.id);
                            return (
                              <tr key={v.id} className="hover:bg-paper-2/50 text-ink-2">
                                <td className="p-3 font-semibold text-ink">{v.name}</td>
                                <td className="p-3">
                                  <span className={`px-1.5 py-0.5 rounded-keycap text-[10px] ${
                                    v.role === 'CONTROL' ? 'bg-paper-3 text-muted' : 'bg-accent-soft text-accent-ink'
                                  }`}>
                                    {v.role}
                                  </span>
                                </td>
                                <td className="p-3 tabular-nums">{res?.sample_size ?? 0}</td>
                                <td className="p-3 font-semibold text-ink tabular-nums">
                                  {res?.metric_value !== undefined && res.metric_value !== null
                                    ? selectedExp.experiment.primary_metric.endsWith('rate')
                                      ? `${(res.metric_value * 100).toFixed(2)}%`
                                      : res.metric_value.toFixed(0)
                                    : 'Pending'}
                                </td>
                                <td className="p-3 tabular-nums">
                                  {res?.abs_effect_size !== undefined && res.abs_effect_size !== null
                                    ? selectedExp.experiment.primary_metric.endsWith('rate')
                                      ? `${(res.abs_effect_size * 100).toFixed(2)}%`
                                      : res.abs_effect_size.toFixed(1)
                                    : '-'}
                                </td>
                                <td className="p-3 tabular-nums">
                                  {res?.rel_effect_size !== undefined && res.rel_effect_size !== null
                                    ? `${(res.rel_effect_size * 100).toFixed(1)}%`
                                    : res?.rel_effect_size === null ? 'N/A (Control = 0)' : '-'}
                                </td>
                                <td className="p-3 tabular-nums">
                                  {res?.p_value !== undefined && res.p_value !== null
                                    ? res.p_value.toFixed(4)
                                    : '-'}
                                </td>
                                <td className="p-3 text-center">
                                  {res ? (
                                    res.statistical_significance ? (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-success bg-success-soft px-1.5 py-0.5 rounded-keycap border border-success-border">
                                        <CheckCircle className="w-2.5 h-2.5" /> Sig
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-0.5 text-[10px] text-muted bg-paper-3 px-1.5 py-0.5 rounded-keycap">
                                        No Sig
                                      </span>
                                    )
                                  ) : '-'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Winner / conclusion declaration panel */}
                    <div className="bg-paper-2 border border-rule p-5 rounded-card space-y-3">
                      <h4 className="text-xs font-bold text-ink flex items-center gap-1">
                        <Beaker className="w-4 h-4 text-accent" />
                        Statistical Conclusion
                      </h4>

                      <div className="text-xs space-y-1 text-ink-2">
                        <p>
                          <span className="font-semibold text-ink">Status:</span>{' '}
                          <span className="capitalize">{selectedExp.experiment.status.replace('_', ' ')}</span>
                        </p>
                        {selectedExp.experiment.conclusion && (
                          <p>
                            <span className="font-semibold text-ink">Evidence Summary:</span>{' '}
                            <span className="text-accent-ink">{selectedExp.experiment.conclusion}</span>
                          </p>
                        )}
                      </div>

                      {selectedExp.experiment.status === 'COMPLETED' && selectedExp.experiment.winner_variant_id && (
                        <div className="flex items-center gap-2 p-3 bg-success-soft border border-success-border text-success rounded-control text-xs tabular-nums">
                          <CheckCircle className="w-4 h-4 shrink-0" />
                          <div>
                            <span className="font-bold">Hypothesis Validated!</span> Variant{' '}
                            <span className="font-bold underline">
                              {selectedExp.variants.find(v => v.id === selectedExp.experiment.winner_variant_id)?.name}
                            </span>{' '}
                            declared the winner with statistical significance (p &lt; {1 - selectedExp.experiment.confidence_level}).
                          </div>
                        </div>
                      )}

                      {selectedExp.experiment.status === 'COMPLETED' && !selectedExp.experiment.winner_variant_id && (
                        <div className="flex items-center gap-2 p-3 bg-warning-soft border border-warning-border text-warning rounded-control text-xs">
                          <HelpCircle className="w-4 h-4 shrink-0" />
                          <div>
                            <span className="font-bold">Inconclusive Result.</span> The statistical confidence did not cross the threshold.
                            No clear winner could be declared under current sample sizes.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-paper border border-rule rounded-card p-8 text-center flex flex-col items-center justify-center min-h-[400px]">
              <Beaker className="w-12 h-12 text-muted mb-3" />
              <h3 className="text-sm font-semibold text-ink">No Experiment Selected</h3>
              <p className="text-xs text-muted mt-1 max-w-sm">
                Select an experiment from the left pane to view its design warnings, scorecard, and statistical conclusions.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Creation Wizard Dialog Modal */}
      {showWizard && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-paper border border-rule rounded-panel max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
                <Beaker className="w-4 h-4 text-accent" />
                A/B Testing Wizard
              </h3>
              <button
                type="button"
                onClick={() => setShowWizard(false)}
                className="text-xs text-muted hover:text-ink"
              >
                Close
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4 text-xs">
              <div className="space-y-1">
                <label className="block text-muted font-semibold">Experiment Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. LinkedIn Hook Variant A/B Test"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink placeholder:text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="space-y-1">
                <label className="block text-muted font-semibold">Hypothesis * (Min. 5 chars)</label>
                <textarea
                  required
                  rows={2}
                  placeholder="e.g. Statistic-heavy hooks produce 15% higher engagement rates than generic questions."
                  value={formData.hypothesis}
                  onChange={(e) => setFormData({ ...formData, hypothesis: e.target.value })}
                  className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink placeholder:text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-muted font-semibold">Scope</label>
                  <select
                    value={formData.scope}
                    onChange={(e: any) => setFormData({ ...formData, scope: e.target.value })}
                    className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink focus:outline-none focus:border-accent"
                  >
                    <option value="HOOK">HOOK (Caption Hook Line)</option>
                    <option value="CAPTION">CAPTION (Entire Caption Body)</option>
                    <option value="THUMBNAIL">THUMBNAIL (Cover Image)</option>
                    <option value="TITLE">TITLE (Video Title)</option>
                    <option value="CTA">CTA (Call-to-Action Text)</option>
                    <option value="DURATION">DURATION (Short-form vs Long)</option>
                    <option value="FORMAT">FORMAT (Video vs Carousel)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-muted font-semibold">Platform</label>
                  <select
                    value={formData.platform}
                    onChange={(e) => setFormData({ ...formData, platform: e.target.value })}
                    className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink focus:outline-none focus:border-accent"
                  >
                    <option value="linkedin">LinkedIn</option>
                    <option value="youtube">YouTube</option>
                    <option value="instagram">Instagram</option>
                    <option value="facebook">Facebook</option>
                    <option value="x">X (Twitter)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="block text-muted font-semibold">Primary Metric</label>
                  <select
                    value={formData.primary_metric}
                    onChange={(e) => setFormData({ ...formData, primary_metric: e.target.value })}
                    className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink focus:outline-none focus:border-accent"
                  >
                    <option value="engagement_rate">Engagement Rate (%)</option>
                    <option value="views">Views (Count)</option>
                    <option value="completion_rate">Completion Rate (%)</option>
                    <option value="click_rate">Click Rate (%)</option>
                    <option value="likes">Likes (Count)</option>
                    <option value="comments">Comments (Count)</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-muted font-semibold">Min Sample Size (posts)</label>
                  <input
                    type="number"
                    min={2}
                    value={formData.minimum_sample_size}
                    onChange={(e) => setFormData({ ...formData, minimum_sample_size: parseInt(e.target.value) || 5 })}
                    className="w-full bg-paper-2 border border-rule rounded-control p-2.5 text-ink focus:outline-none focus:border-accent tabular-nums"
                  />
                </div>
              </div>

              {/* Source Content Association */}
              <div className="bg-paper-2/50 border border-rule p-3 rounded-control space-y-3">
                <div className="font-semibold text-accent flex items-center gap-1 text-[11px]">
                  <FileText className="w-3.5 h-3.5" />
                  Content Association (Single Variable Check)
                </div>

                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="block text-muted text-[10px]">Control Source Content *</label>
                    <select
                      required
                      value={formData.control_content_id}
                      onChange={(e) => setFormData({ ...formData, control_content_id: e.target.value })}
                      className="w-full bg-paper-2 border border-rule rounded-control p-2 text-ink focus:outline-none focus:border-accent"
                    >
                      <option value="">-- Select Content --</option>
                      {contents.map(c => (
                        <option key={c.id} value={c.id}>{c.title || c.id}</option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-muted text-[10px]">Treatment Source Content * (Usually same as control)</label>
                    <select
                      required
                      value={formData.treatment_content_id}
                      onChange={(e) => setFormData({ ...formData, treatment_content_id: e.target.value })}
                      className="w-full bg-paper-2 border border-rule rounded-control p-2 text-ink focus:outline-none focus:border-accent"
                    >
                      <option value="">-- Select Content --</option>
                      {contents.map(c => (
                        <option key={c.id} value={c.id}>{c.title || c.id}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
                <button
                  type="button"
                  onClick={() => setShowWizard(false)}
                  className="px-4 py-2 font-semibold text-muted hover:text-ink bg-transparent border border-transparent transition-colors duration-150"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={creating}
                  className="flex items-center gap-1 px-4 py-2 font-semibold text-primary-ink bg-primary-fill hover:bg-primary-fill-hover disabled:opacity-50 rounded-control transition-colors duration-150"
                >
                  {creating && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  Create Experiment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
