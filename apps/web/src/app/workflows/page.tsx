"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  GitBranch, 
  Play, 
  Plus, 
  Sparkles, 
  Filter, 
  Clock, 
  Share2, 
  CheckCircle2, 
  Zap,
  ArrowRight,
  Trash2,
  RefreshCw,
  AlertCircle,
  Eye,
  Settings,
  X,
  Volume2,
  Film,
  Calendar,
  Check,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  Search,
  Tag,
  Maximize2,
  Edit3,
  Video,
  Radio,
  FileText,
  Clock3,
  Lock,
  Globe,
  SlidersHorizontal,
  ChevronDown,
  Wand2,
  Layers,
  Flame,
  CheckCheck,
  Send,
  MoreVertical,
  Activity,
  Headphones,
  Sliders,
  Shield
} from 'lucide-react';
import { 
  YoutubeIcon, 
  InstagramIcon, 
  TiktokIcon, 
  LinkedinIcon, 
  XIcon, 
  FacebookIcon 
} from '@/components/ui/SocialIcons';
import { api } from '@/lib/api';
import { WorkflowItem, InboundSourceItem, PlatformConnectionItem } from '@/types';

interface WorkflowContentItem {
  id: string;
  external_id: string;
  title: string;
  media_url: string;
  ingestion_status: string;
  content_id?: string | null;
  duration?: number | null;
  thumbnail?: string | null;
  detected_at?: string | null;
  publications: Array<{
    id: string;
    platform: string;
    status: string;
    scheduled_at?: string | null;
    published_at?: string | null;
    external_url?: string | null;
  }>;
}

interface WorkflowContentResponse {
  workflow_id: string;
  workflow_name: string;
  source_id?: string | null;
  mode: string;
  items: WorkflowContentItem[];
}

const QUICK_TAG_SUGGESTIONS = [
  '#repurpose', '#shorts', '#podcastclips', '#creatorgrowth', 
  '#entrepreneur', '#productivity', '#techleads', '#startups'
];

const PLATFORM_CHAR_LIMITS: Record<string, number> = {
  tiktok: 2200,
  instagram: 2200,
  youtube: 100, // Shorts title limit
  x: 280,
  linkedin: 3000,
  facebook: 63206
};

export default function WorkflowsPage() {
  const [workflows, setWorkflows] = useState<WorkflowItem[]>([]);
  const [sources, setSources] = useState<InboundSourceItem[]>([]);
  const [connections, setConnections] = useState<PlatformConnectionItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'all' | 'automatic' | 'approval'>('all');

  // Execution state
  const [runningWfId, setRunningWfId] = useState<string | null>(null);
  const [runningItemId, setRunningItemId] = useState<string | null>(null);
  const [executionResult, setExecutionResult] = useState<any | null>(null);

  // Repurpose.io "View Content" Episodes Drawer / Modal State
  const [selectedWorkflowForContent, setSelectedWorkflowForContent] = useState<WorkflowItem | null>(null);
  const [workflowContent, setWorkflowContent] = useState<WorkflowContentResponse | null>(null);
  const [isLoadingContent, setIsLoadingContent] = useState(false);
  const [contentSearchQuery, setContentSearchQuery] = useState('');
  const [contentStatusFilter, setContentStatusFilter] = useState<'ALL' | 'PUBLISHED' | 'QUEUED' | 'READY'>('ALL');

  // Custom Caption & Multi-Platform Drawer State
  const [captionItem, setCaptionItem] = useState<WorkflowContentItem | null>(null);
  const [customCaptionText, setCustomCaptionText] = useState('');
  const [activeCaptionPreviewPlatform, setActiveCaptionPreviewPlatform] = useState<string>('tiktok');

  // 5-Step Creation Wizard State
  const [isWizardOpen, setIsWizardOpen] = useState(false);
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [wfName, setWfName] = useState('');
  const [wfDesc, setWfDesc] = useState('');
  const [wfSourceId, setWfSourceId] = useState('');
  const [wfMode, setWfMode] = useState<'AUTOMATIC' | 'APPROVAL_REQUIRED'>('AUTOMATIC');
  const [includeTags, setIncludeTags] = useState('#repurpose, #shorts');
  const [excludeTags, setExcludeTags] = useState('#sponsor, #ad');
  const [actionType, setActionType] = useState<'AI_CLIPS' | 'AUDIOGRAM' | 'FULL_VIDEO'>('AI_CLIPS');
  const [aspectRatio, setAspectRatio] = useState('9:16');
  const [waveformStyle, setWaveformStyle] = useState<'BARS' | 'LINE' | 'CIRCULAR' | 'WAVE'>('BARS');
  const [waveformColor, setWaveformColor] = useState('#6366F1');
  const [stripWatermark, setStripWatermark] = useState(true);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['youtube', 'linkedin']);
  const [selectedConnectionIds, setSelectedConnectionIds] = useState<Record<string, string>>({});
  const [captionTemplate, setCaptionTemplate] = useState('{{title}}\n\nTake your audience from zero to one with automated syndication.\n\n#shorts #repurpose #creator');
  const [dripEnabled, setDripEnabled] = useState(true);
  const [dripInterval, setDripInterval] = useState(4);
  const [activeHoursStart, setActiveHoursStart] = useState(9);
  const [activeHoursEnd, setActiveHoursEnd] = useState(21);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [wfs, srcs, connsRes] = await Promise.all([
        api.getWorkflows(),
        api.getInboundSources(),
        api.getPlatformConnections()
      ]);
      setWorkflows(wfs || []);
      setSources(srcs || []);
      setConnections(connsRes?.items || []);
      if (srcs && srcs.length > 0 && !wfSourceId) {
        setWfSourceId(srcs[0].id);
      }
    } catch (err) {
      console.error("Failed to load workflows/sources:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleMode = async (wf: WorkflowItem) => {
    const newMode = wf.mode === 'AUTOMATIC' ? 'APPROVAL_REQUIRED' : 'AUTOMATIC';
    try {
      await api.updateWorkflow(wf.id, { mode: newMode });
      setWorkflows(prev => prev.map(w => w.id === wf.id ? { ...w, mode: newMode } : w));
    } catch (err) {
      console.error("Failed to toggle workflow mode:", err);
    }
  };

  const handleToggleActive = async (wf: WorkflowItem) => {
    try {
      await api.updateWorkflow(wf.id, { active: !wf.active });
      setWorkflows(prev => prev.map(w => w.id === wf.id ? { ...w, active: !w.active } : w));
    } catch (err) {
      console.error("Failed to toggle workflow:", err);
    }
  };

  const handleRunWorkflow = async (workflowId: string, feedItemId?: string, captionOverride?: string) => {
    if (feedItemId) {
      setRunningItemId(feedItemId);
    } else {
      setRunningWfId(workflowId);
    }
    setExecutionResult(null);

    try {
      const result = await api.runWorkflow(workflowId, {
        feed_item_id: feedItemId,
        custom_caption: captionOverride
      });
      setExecutionResult(result);

      if (selectedWorkflowForContent && selectedWorkflowForContent.id === workflowId) {
        await loadWorkflowContent(workflowId);
      }
      await loadData();
    } catch (err: any) {
      setExecutionResult({
        status: "failed",
        error: err.message || "Workflow execution failed."
      });
    } finally {
      setRunningWfId(null);
      setRunningItemId(null);
      setCaptionItem(null);
    }
  };

  const handleDeleteWorkflow = async (id: string) => {
    if (!confirm("Are you sure you want to delete this workflow?")) return;
    try {
      await api.deleteWorkflow(id);
      setWorkflows(prev => prev.filter(w => w.id !== id));
      if (selectedWorkflowForContent?.id === id) {
        setSelectedWorkflowForContent(null);
        setWorkflowContent(null);
      }
    } catch (err) {
      console.error("Failed to delete workflow:", err);
    }
  };

  // Repurpose.io "View Content" Episodes Loader
  const handleOpenContent = async (wf: WorkflowItem) => {
    setSelectedWorkflowForContent(wf);
    await loadWorkflowContent(wf.id);
  };

  const loadWorkflowContent = async (workflowId: string) => {
    setIsLoadingContent(true);
    try {
      const content = await api.getWorkflowContent(workflowId);
      setWorkflowContent(content);
    } catch (err) {
      console.error("Failed to load workflow content:", err);
    } finally {
      setIsLoadingContent(false);
    }
  };

  // Quick Start Template Applier
  const applyQuickTemplate = (templateType: 'PODCAST' | 'SHORTS' | 'AUDIOGRAM') => {
    if (templateType === 'PODCAST') {
      setWfName('Podcast to Viral Short Clips');
      setWfDesc('Auto-detect high-impact conversational hooks & transcode to vertical video.');
      setActionType('AI_CLIPS');
      setAspectRatio('9:16');
      setSelectedPlatforms(['tiktok', 'youtube']);
      setDripInterval(4);
    } else if (templateType === 'SHORTS') {
      setWfName('TikTok to YouTube Shorts & Reels');
      setWfDesc('Strip TikTok watermarks cleanly and distribute across supported video destinations.');
      setActionType('FULL_VIDEO');
      setAspectRatio('9:16');
      setStripWatermark(true);
      setSelectedPlatforms(['youtube', 'facebook']);
      setDripInterval(3);
    } else {
      setWfName('Audio Episode to Neon Audiogram');
      setWfDesc('Generate pulsating soundwave visuals for social feeds from raw audio.');
      setActionType('AUDIOGRAM');
      setAspectRatio('1:1');
      setWaveformStyle('BARS');
      setWaveformColor('#6366F1');
      setSelectedPlatforms(['linkedin', 'youtube']);
      setDripInterval(6);
    }
  };

  // 5-Step Creation Wizard Submit
  const handleCreateWorkflow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName.trim()) return;

    setIsSubmitting(true);
    try {
      const inc = includeTags.split(',').map(s => s.trim()).filter(Boolean);
      const exc = excludeTags.split(',').map(s => s.trim()).filter(Boolean);

      const dests = selectedPlatforms.map(plat => {
        const matchedConn = connections.find(
          c => c.platform.toLowerCase() === plat && c.status === 'CONNECTED'
        );
        return {
          platform: plat,
          connection_id: selectedConnectionIds[plat] || matchedConn?.id,
          privacy: 'PUBLIC' as const,
          custom_caption: captionTemplate
        };
      });

      await api.createWorkflow({
        name: wfName,
        description: wfDesc,
        active: true,
        trigger: wfSourceId ? "Source Ingestion" : "Manual Upload",
        source_id: wfSourceId || null,
        mode: wfMode,
        filters: {
          include_hashtags: inc,
          exclude_hashtags: exc
        },
        actions_config: {
          action_type: actionType,
          aspect_ratio: aspectRatio,
          aspect_ratios: [aspectRatio],
          waveform_style: waveformStyle,
          waveform_color: waveformColor,
          strip_watermark: stripWatermark
        },
        destinations: dests,
        drip_config: {
          drip_enabled: dripEnabled,
          interval_hours: dripInterval,
          active_hours_start: activeHoursStart,
          active_hours_end: activeHoursEnd
        }
      });

      setIsWizardOpen(false);
      resetWizard();
      await loadData();
    } catch (err) {
      console.error("Failed to create workflow:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const resetWizard = () => {
    setCurrentStep(1);
    setWfName('');
    setWfDesc('');
    setWfMode('AUTOMATIC');
    setIncludeTags('#repurpose, #shorts');
    setExcludeTags('#sponsor, #ad');
    setActionType('AI_CLIPS');
    setAspectRatio('9:16');
    setDripEnabled(true);
    setDripInterval(4);
  };

  const filteredWorkflows = workflows.filter(w => {
    if (filterTab === 'automatic') return w.mode === 'AUTOMATIC';
    if (filterTab === 'approval') return w.mode === 'APPROVAL_REQUIRED';
    return true;
  });

  const getPlatformIcon = (platform: string) => {
    const p = platform.toLowerCase();
    if (p.includes('youtube')) return <YoutubeIcon className="w-4 h-4 text-error" />;
    if (p.includes('instagram')) return <InstagramIcon className="w-4 h-4 text-accent" />;
    if (p.includes('tiktok')) return <TiktokIcon className="w-4 h-4 text-info" />;
    if (p.includes('linkedin')) return <LinkedinIcon className="w-4 h-4 text-info" />;
    if (p.includes('facebook')) return <FacebookIcon className="w-4 h-4 text-info" />;
    if (p.includes('x') || p.includes('twitter')) return <XIcon className="w-4 h-4 text-ink" />;
    return <Share2 className="w-4 h-4 text-muted" />;
  };

  // Filtered Episodes inside View Content Drawer
  const filteredEpisodes = useMemo(() => {
    if (!workflowContent?.items) return [];
    return workflowContent.items.filter(item => {
      const matchesSearch = item.title.toLowerCase().includes(contentSearchQuery.toLowerCase());
      if (!matchesSearch) return false;

      const hasPub = item.publications && item.publications.length > 0;
      const isPublished = hasPub && item.publications.some(p => p.status === 'PUBLISHED');
      const isQueued = hasPub && item.publications.some(p => p.status === 'SCHEDULED' || p.status === 'QUEUED');

      if (contentStatusFilter === 'PUBLISHED') return isPublished;
      if (contentStatusFilter === 'QUEUED') return isQueued;
      if (contentStatusFilter === 'READY') return !isPublished && !isQueued;

      return true;
    });
  }, [workflowContent, contentSearchQuery, contentStatusFilter]);

  return (
    <div className="space-y-6 pb-12">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-rule pb-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-accent-soft text-accent border border-accent-border font-medium">
              Distribution Engine
            </span>
            <span className="text-xs text-muted font-mono">•</span>
            <span className="text-xs text-ink-2 font-medium">Repurpose.io Pipeline Suite</span>
          </div>
          <h1 className="text-2xl font-semibold font-display text-ink tracking-tight">
            Autonomous Workflows
          </h1>
          <p className="text-sm text-muted max-w-2xl leading-relaxed">
            Ingest podcasts and videos once. Generate vertical hooks, soundwaves, and subtitles, then drip natively across TikTok, Reels, Shorts, and LinkedIn.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={loadData}
            className="flex items-center gap-2 px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Sync Engine</span>
          </button>
          <button
            type="button"
            onClick={() => {
              resetWizard();
              setIsWizardOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-4 h-4" />
            <span>New Workflow</span>
          </button>
        </div>
      </div>

      {/* Creator Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-paper border border-rule p-4 rounded-card relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted font-medium">Active Pipelines</span>
            <div className="w-7 h-7 rounded-control bg-accent-soft flex items-center justify-center text-accent">
              <GitBranch className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-semibold font-display text-ink mt-2 tabular-nums">
            {workflows.filter(w => w.active).length}
            <span className="text-xs text-muted font-normal ml-1.5 font-mono">/ {workflows.length} total</span>
          </div>
          <div className="text-[11px] text-muted mt-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-success" />
            <span>Polling sources every 15m</span>
          </div>
        </div>

        <div className="bg-paper border border-rule p-4 rounded-card relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted font-medium">Auto-Publish Channels</span>
            <div className="w-7 h-7 rounded-control bg-success-soft flex items-center justify-center text-success">
              <Zap className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-semibold font-display text-success mt-2 tabular-nums">
            {workflows.filter(w => w.mode === 'AUTOMATIC' && w.active).length}
          </div>
          <div className="text-[11px] text-muted mt-1">
            Zero-touch autonomous syndication
          </div>
        </div>

        <div className="bg-paper border border-rule p-4 rounded-card relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted font-medium">Manual Review Staging</span>
            <div className="w-7 h-7 rounded-control bg-warning-soft flex items-center justify-center text-warning">
              <Lock className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-semibold font-display text-warning mt-2 tabular-nums">
            {workflows.filter(w => w.mode === 'APPROVAL_REQUIRED').length}
          </div>
          <div className="text-[11px] text-muted mt-1">
            Held in View Content for review
          </div>
        </div>

        <div className="bg-paper border border-rule p-4 rounded-card relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted font-medium">Episodes Syndicated</span>
            <div className="w-7 h-7 rounded-control bg-paper-3 flex items-center justify-center text-ink-2">
              <Film className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="text-2xl font-semibold font-display text-ink mt-2 tabular-nums">
            {workflows.reduce((acc, w) => acc + (w.execution_count || 0), 0)}
          </div>
          <div className="text-[11px] text-muted mt-1">
            Across YouTube, Reels & TikTok
          </div>
        </div>
      </div>

      {/* Execution Feedback Notification Banner */}
      {executionResult && (
        <div className={`p-4 rounded-card border transition-colors duration-150 ${
          ['succeeded', 'dispatched', 'confirmed_published'].includes(executionResult.status)
            ? 'bg-success-soft border-success-border text-success' 
            : ['skipped', 'waiting_approval'].includes(executionResult.status)
            ? 'bg-warning-soft border-warning-border text-warning'
            : 'bg-error-soft border-error-border text-error'
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              {['succeeded', 'dispatched', 'confirmed_published'].includes(executionResult.status) ? (
                <CheckCircle2 className="w-5 h-5 text-success" />
              ) : (
                <AlertCircle className="w-5 h-5 text-warning" />
              )}
              <div>
                <span className="text-xs font-semibold block">
                  {executionResult.status === 'confirmed_published' || executionResult.status === 'succeeded'
                    ? `Workflow completed! Generated ${executionResult.publications_count || 0} publication(s).`
                    : executionResult.status === 'dispatched'
                    ? `Workflow media transformed and dispatched ${executionResult.publications_count || 0} job(s) to worker queue (awaiting provider confirmation).`
                    : executionResult.status === 'waiting_approval'
                    ? `Workflow staged ${executionResult.publications_count || 0} draft(s) for manual approval.`
                    : executionResult.reason || executionResult.message || executionResult.error || "Workflow completed."}
                </span>
                {executionResult.execution_id && (
                  <span className="text-[10px] opacity-75 font-mono">Trace ID: {executionResult.execution_id}</span>
                )}
              </div>
            </div>
            <button 
              type="button"
              onClick={() => setExecutionResult(null)}
              className="p-1 hover:bg-paper-3 rounded-control text-muted hover:text-ink transition-colors duration-150"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* View Filters Filter Tab Bar */}
      <div className="flex items-center justify-between border-b border-rule pb-3">
        <div className="flex items-center gap-1.5 p-1 rounded-card bg-paper border border-rule">
          {(['all', 'automatic', 'approval'] as const).map(tab => (
            <button
              type="button"
              key={tab}
              onClick={() => setFilterTab(tab)}
              className={`px-3.5 py-1.5 rounded-control text-xs font-medium transition-colors duration-150 tabular-nums ${
                filterTab === tab
                  ? 'bg-paper-3 text-ink border border-rule-2'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab === 'all' && `All Workflows (${workflows.length})`}
              {tab === 'automatic' && `Auto-Publish (${workflows.filter(w => w.mode === 'AUTOMATIC').length})`}
              {tab === 'approval' && `Manual Review (${workflows.filter(w => w.mode === 'APPROVAL_REQUIRED').length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Workflows Node-Graph List */}
      {filteredWorkflows.length === 0 ? (
        <div className="bg-paper rounded-panel p-12 text-center space-y-5 border border-dashed border-rule-2">
          <div className="w-14 h-14 rounded-card bg-accent-soft border border-accent-border flex items-center justify-center mx-auto text-accent">
            <GitBranch className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-semibold font-display text-ink">No active workflows found</h3>
            <p className="text-xs text-muted leading-relaxed">
              Create an automated repurpose pipeline to listen to your podcast RSS, YouTube channel, or local folder and syndicate clips to social channels.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                applyQuickTemplate('PODCAST');
                setIsWizardOpen(true);
              }}
              className="px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-xs font-medium text-ink-2 transition-colors duration-150 flex items-center gap-2"
            >
              <Headphones className="w-3.5 h-3.5 text-accent" />
              <span>Podcast to Viral Shorts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                applyQuickTemplate('SHORTS');
                setIsWizardOpen(true);
              }}
              className="px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-xs font-medium text-ink-2 transition-colors duration-150 flex items-center gap-2"
            >
              <Film className="w-3.5 h-3.5 text-success" />
              <span>TikTok to YouTube Shorts</span>
            </button>
            <button
              type="button"
              onClick={() => {
                applyQuickTemplate('AUDIOGRAM');
                setIsWizardOpen(true);
              }}
              className="px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-xs font-medium text-ink-2 transition-colors duration-150 flex items-center gap-2"
            >
              <Volume2 className="w-3.5 h-3.5 text-accent" />
              <span>Audio to Neon Audiogram</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredWorkflows.map(wf => {
            const linkedSource = sources.find(s => s.id === wf.source_id);
            const isRunning = runningWfId === wf.id;

            return (
              <div 
                key={wf.id}
                className="bg-paper border border-rule hover:border-rule-2 rounded-card p-5 space-y-4 relative transition-colors duration-150"
              >
                {/* Header: Title, Description, Status, and Physical Auto/Manual Switch */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    {/* Active Pipeline Toggle Switch */}
                    <button
                      type="button"
                      onClick={() => handleToggleActive(wf)}
                      title={wf.active ? "Pause workflow" : "Activate workflow"}
                      className={`relative inline-flex h-5 w-10 shrink-0 cursor-pointer rounded-full border border-rule transition-colors duration-150 focus:outline-none ${
                        wf.active ? 'bg-primary-fill' : 'bg-paper-3'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-paper transition duration-150 ${
                          wf.active ? 'translate-x-5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>

                    <div>
                      <div className="flex items-center gap-2.5">
                        <h3 className="text-base font-semibold font-display text-ink tracking-tight">{wf.name}</h3>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-medium border ${
                          wf.active 
                            ? 'bg-success-soft text-success border-success-border'
                            : 'bg-paper-2 text-muted border-rule'
                        }`}>
                          {wf.active ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <p className="text-xs text-muted mt-0.5">{wf.description || "Automated multi-platform distribution pipeline."}</p>
                    </div>
                  </div>

                  {/* Tactile Repurpose.io Mode Pill Switch */}
                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <div className="flex items-center p-1 rounded-card bg-canvas border border-rule">
                      <button
                        type="button"
                        onClick={() => wf.mode !== 'APPROVAL_REQUIRED' && handleToggleMode(wf)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-control text-xs font-medium transition-colors duration-150 ${
                          wf.mode === 'APPROVAL_REQUIRED'
                            ? 'bg-paper-3 text-warning border border-warning-border'
                            : 'text-muted hover:text-ink'
                        }`}
                        title="Episodes require manual review before publishing"
                      >
                        <Lock className="w-3 h-3 text-warning" />
                        <span>Manual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => wf.mode !== 'AUTOMATIC' && handleToggleMode(wf)}
                        className={`flex items-center gap-1.5 px-3 py-1 rounded-control text-xs font-medium transition-colors duration-150 ${
                          wf.mode === 'AUTOMATIC'
                            ? 'bg-success-soft text-success border border-success-border'
                            : 'text-muted hover:text-ink'
                        }`}
                        title="Episodes are automatically dripped without human intervention"
                      >
                        <Zap className="w-3 h-3 text-success" />
                        <span>Auto</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteWorkflow(wf.id)}
                      className="p-2 rounded-control text-muted hover:text-error hover:bg-paper-2 transition-colors duration-150"
                      title="Delete pipeline"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Pipeline Flow Conduit Visualizer */}
                <div className="p-4 rounded-card bg-paper-2 border border-rule flex flex-wrap items-center gap-3 text-xs">
                  {/* Source Node */}
                  <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-card bg-paper border border-rule">
                    <div className="w-7 h-7 rounded-control bg-warning-soft flex items-center justify-center text-warning border border-warning-border">
                      <Radio className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-[11px] text-muted font-medium">Inbound Source</div>
                      <div className="text-xs font-semibold text-ink truncate max-w-[150px]">
                        {linkedSource ? linkedSource.name : (wf.trigger || 'Manual Feed')}
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-muted shrink-0" />

                  {/* Transformation Action Node */}
                  <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-card bg-accent-soft border border-accent-border text-ink-2">
                    <div className="w-7 h-7 rounded-control bg-paper flex items-center justify-center text-accent border border-accent-border">
                      {wf.actions_config?.action_type === 'AUDIOGRAM' ? (
                        <Volume2 className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div>
                      <div className="text-[11px] text-accent font-medium">Transform Action</div>
                      <div className="text-xs font-semibold text-ink">
                        {wf.actions_config?.action_type || 'AI_CLIPS'} ({wf.actions_config?.aspect_ratio || '9:16'})
                      </div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-muted shrink-0" />

                  {/* Destination Nodes */}
                  <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-card bg-paper border border-rule">
                    <div>
                      <div className="text-[11px] text-muted font-medium">Destinations</div>
                      <div className="flex items-center gap-1.5 mt-1">
                        {wf.destinations?.map((d, i) => (
                          <span key={i} title={d.platform} className="p-1 rounded-keycap bg-paper-2 border border-rule">
                            {getPlatformIcon(d.platform)}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Drip Interval Badge */}
                  <div className="ml-auto flex items-center gap-2">
                    {wf.drip_config?.drip_enabled && (
                      <span className="flex items-center gap-1.5 px-3 py-1 rounded-control text-xs font-mono text-success font-medium bg-success-soft border border-success-border tabular-nums">
                        <Clock className="w-3 h-3" />
                        <span>Drip: Every {wf.drip_config.interval_hours || 4}h</span>
                      </span>
                    )}
                    {wf.actions_config?.strip_watermark && (
                      <span className="flex items-center gap-1 px-2.5 py-1 rounded-control text-xs font-mono text-accent font-medium bg-accent-soft border border-accent-border">
                        <Check className="w-3 h-3" />
                        <span>No Watermark</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Card Action Footer with Primary Repurpose.io "View Content" */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-rule text-xs text-muted">
                  <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums">
                    <span>Processed: <strong className="text-ink font-sans">{wf.execution_count || 0} episodes</strong></span>
                    <span>Last Synced: <strong className="text-ink-2 font-sans">{wf.last_run_at ? new Date(wf.last_run_at).toLocaleString() : 'Never'}</strong></span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {/* Primary Repurpose.io CTA: View Content */}
                    <button
                      type="button"
                      onClick={() => handleOpenContent(wf)}
                      className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                    >
                      <Film className="w-3.5 h-3.5" />
                      <span>View Content</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>

                    {/* Quick Trigger Pipeline */}
                    <button
                      type="button"
                      onClick={() => handleRunWorkflow(wf.id)}
                      disabled={isRunning || !wf.active}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150 disabled:opacity-40"
                    >
                      <Play className={`w-3.5 h-3.5 ${isRunning ? 'animate-spin' : ''}`} />
                      <span>{isRunning ? "Running..." : "Run Now"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* REPURPOSE.IO "VIEW CONTENT" EPISODES DRAWER / STUDIO                      */}
      {/* ========================================================================= */}
      {selectedWorkflowForContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm">
          <div className="bg-paper rounded-panel w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden border border-rule-2">
            {/* Drawer Top Header */}
            <div className="p-5 border-b border-rule flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-paper-2">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <span className="text-[11px] font-mono font-medium text-accent bg-accent-soft px-2 py-0.5 rounded-full border border-accent-border">
                    Content Catalog
                  </span>
                  <span className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-medium border ${
                    selectedWorkflowForContent.mode === 'AUTOMATIC'
                      ? 'bg-success-soft text-success border-success-border'
                      : 'bg-warning-soft text-warning border-warning-border'
                  }`}>
                    {selectedWorkflowForContent.mode === 'AUTOMATIC' ? (
                      <>
                        <Zap className="w-3 h-3" />
                        <span>Auto-Drip Active</span>
                      </>
                    ) : (
                      <>
                        <Shield className="w-3 h-3" />
                        <span>Manual Review Mode</span>
                      </>
                    )}
                  </span>
                </div>
                <h2 className="text-xl font-semibold font-display text-ink">{selectedWorkflowForContent.name}</h2>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => loadWorkflowContent(selectedWorkflowForContent.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingContent ? 'animate-spin' : ''}`} />
                  <span>Sync Feed</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedWorkflowForContent(null);
                    setWorkflowContent(null);
                  }}
                  className="p-1.5 rounded-control text-muted hover:text-ink hover:bg-paper-3 transition-colors duration-150"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="px-5 py-3 border-b border-rule flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-paper">
              <div className="flex items-center gap-1.5">
                {(['ALL', 'READY', 'QUEUED', 'PUBLISHED'] as const).map(f => (
                  <button
                    type="button"
                    key={f}
                    onClick={() => setContentStatusFilter(f)}
                    className={`px-3 py-1 rounded-control text-xs font-medium transition-colors duration-150 ${
                      contentStatusFilter === f
                        ? 'bg-paper-3 text-ink border border-rule-2'
                        : 'text-muted hover:text-ink hover:bg-paper-2'
                    }`}
                  >
                    {f === 'ALL' && 'All Episodes'}
                    {f === 'READY' && 'Ready / Unpublished'}
                    {f === 'QUEUED' && 'Queued (Drip)'}
                    {f === 'PUBLISHED' && 'Published'}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Filter by title..."
                  value={contentSearchQuery}
                  onChange={e => setContentSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-1.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border"
                />
              </div>
            </div>

            {/* Episodes List Body */}
            <div className="p-5 overflow-y-auto space-y-3 flex-1 bg-canvas">
              {isLoadingContent ? (
                <div className="text-center py-20 text-muted text-xs flex items-center justify-center gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin text-accent" />
                  <span>Fetching episodes from source channel...</span>
                </div>
              ) : filteredEpisodes.length === 0 ? (
                <div className="text-center py-20 bg-paper rounded-card p-6 border border-dashed border-rule-2">
                  <Film className="w-8 h-8 text-muted mx-auto mb-2" />
                  <p className="text-sm font-semibold text-ink">No episodes in feed</p>
                  <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
                    Ensure your podcast RSS or YouTube channel URL is valid, or upload manual files.
                  </p>
                </div>
              ) : (
                filteredEpisodes.map(item => {
                  const isItemRunning = runningItemId === item.id;
                  const publications = item.publications || [];
                  const isPublished = publications.some(p => p.status === 'PUBLISHED');
                  const isQueued = publications.some(p => p.status === 'SCHEDULED' || p.status === 'QUEUED');
                  const latestPub = publications[0];

                  return (
                    <div
                      key={item.id}
                      className="bg-paper border border-rule rounded-card p-4 hover:border-rule-2 transition-colors duration-150 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      {/* Left: Thumbnail, Duration, Metadata */}
                      <div className="flex items-start gap-4">
                        <div className="w-20 h-16 rounded-control bg-paper-2 border border-rule shrink-0 flex items-center justify-center text-muted relative overflow-hidden">
                          {item.thumbnail ? (
                            <img src={item.thumbnail} alt={item.title} className="w-full h-full object-cover" />
                          ) : (
                            <div className="flex flex-col items-center">
                              <Volume2 className="w-5 h-5 text-accent" />
                              <span className="text-[9px] text-muted font-mono mt-0.5">AUDIO</span>
                            </div>
                          )}
                          {item.duration && (
                            <span className="absolute bottom-1 right-1 bg-canvas/90 px-1 py-0.2 rounded text-[9px] text-ink font-mono tabular-nums">
                              {Math.floor(item.duration / 60)}:{(item.duration % 60).toString().padStart(2, '0')}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <h4 className="text-sm font-semibold text-ink line-clamp-1">{item.title}</h4>
                          <div className="flex items-center gap-2 text-[11px] text-muted font-mono tabular-nums">
                            <span>Detected: {item.detected_at ? new Date(item.detected_at).toLocaleDateString() : 'Recent'}</span>
                            {item.media_url && (
                              <>
                                <span>•</span>
                                <a
                                  href={item.media_url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="text-accent hover:underline flex items-center gap-1 font-sans"
                                >
                                  <span>Original Media</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </>
                            )}
                          </div>

                          {/* Live Publication Status Badges */}
                          <div className="flex items-center gap-2 pt-1">
                            {isPublished ? (
                              <div className="flex items-center gap-2">
                                <span className="flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-success-soft text-success border border-success-border">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>Published</span>
                                </span>
                                {latestPub?.external_url && (
                                  <a
                                    href={latestPub.external_url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="text-[11px] text-success hover:underline flex items-center gap-1 font-medium"
                                  >
                                    <span>View Post</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            ) : isQueued ? (
                              <span className="flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-warning-soft text-warning border border-warning-border tabular-nums">
                                <Clock className="w-3 h-3" />
                                <span>Drip: {latestPub?.scheduled_at ? new Date(latestPub.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Next Slot'}</span>
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-medium bg-paper-2 text-muted border border-rule">
                                Ready for Syndication
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Right: Actions for Episode */}
                      <div className="flex items-center gap-2.5 self-end md:self-center">
                        <button
                          type="button"
                          onClick={() => {
                            setCaptionItem(item);
                            setCustomCaptionText(`${item.title}\n\nUnpack key insights from this episode.\n\n#repurpose #shorts #podcast`);
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-accent" />
                          <span>Customize Caption</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRunWorkflow(selectedWorkflowForContent.id, item.id)}
                          disabled={isItemRunning}
                          className="flex items-center gap-1.5 px-4 py-1.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                        >
                          <Play className={`w-3.5 h-3.5 ${isItemRunning ? 'animate-spin' : ''}`} />
                          <span>{isItemRunning ? "Synthesizing..." : (isPublished ? "Republish" : "Repurpose Now")}</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MULTI-PLATFORM CAPTION CUSTOMIZATION DRAWER                               */}
      {/* ========================================================================= */}
      {captionItem && selectedWorkflowForContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="bg-paper rounded-panel w-full max-w-xl p-6 space-y-5 border border-rule-2">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div>
                <h3 className="text-base font-semibold font-display text-ink">Custom Hook & Caption Editor</h3>
                <p className="text-xs text-muted truncate max-w-md">{captionItem.title}</p>
              </div>
              <button type="button" onClick={() => setCaptionItem(null)} className="text-muted hover:text-ink transition-colors duration-150">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Platform Preview Selector */}
            <div className="flex items-center gap-2">
              {['tiktok', 'instagram', 'youtube', 'x', 'linkedin'].map(plat => (
                <button
                  type="button"
                  key={plat}
                  onClick={() => setActiveCaptionPreviewPlatform(plat)}
                  className={`flex items-center gap-1 px-3 py-1.5 rounded-control text-xs font-medium transition-colors duration-150 border ${
                    activeCaptionPreviewPlatform === plat
                      ? 'bg-paper-3 border-rule-2 text-ink'
                      : 'bg-paper-2 border-rule text-muted hover:text-ink'
                  }`}
                >
                  {getPlatformIcon(plat)}
                  <span className="capitalize">{plat}</span>
                </button>
              ))}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label className="font-medium text-ink-2">Hook Caption</label>
                <span className={`font-mono text-[11px] tabular-nums ${
                  customCaptionText.length > (PLATFORM_CHAR_LIMITS[activeCaptionPreviewPlatform] || 2200)
                    ? 'text-error font-semibold'
                    : 'text-muted'
                }`}>
                  {customCaptionText.length} / {PLATFORM_CHAR_LIMITS[activeCaptionPreviewPlatform] || 2200} chars
                </span>
              </div>
              <textarea
                rows={5}
                value={customCaptionText}
                onChange={e => setCustomCaptionText(e.target.value)}
                placeholder="Write hook and hashtags for this episode..."
                className="w-full px-3.5 py-2.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border font-sans"
              />
            </div>

            {/* Quick Hashtag Chips */}
            <div className="space-y-1.5">
              <span className="text-[11px] text-muted font-medium block">Quick-Add Hashtags</span>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TAG_SUGGESTIONS.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => {
                      if (!customCaptionText.includes(tag)) {
                        setCustomCaptionText(prev => `${prev} ${tag}`);
                      }
                    }}
                    className="px-2.5 py-1 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-[11px] font-mono text-ink-2 transition-colors duration-150"
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
              <button
                type="button"
                onClick={() => setCaptionItem(null)}
                className="px-4 py-2 rounded-control bg-paper-2 text-ink-2 text-xs font-medium hover:bg-paper-3 border border-rule transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleRunWorkflow(selectedWorkflowForContent.id, captionItem.id, customCaptionText)}
                className="px-5 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
              >
                Save & Syndicate Episode
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5-STEP CREATE WORKFLOW WIZARD MODAL                                       */}
      {/* ========================================================================= */}
      {isWizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-sm">
          <div className="bg-paper rounded-panel w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden border border-rule-2">
            {/* Wizard Header & Progress Bar */}
            <div className="p-6 border-b border-rule bg-paper-2 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-control bg-accent-soft border border-accent-border flex items-center justify-center text-accent">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-lg font-semibold font-display text-ink">Workflow Creator Studio</h3>
                    <p className="text-xs text-muted tabular-nums">
                      Step {currentStep} of 5 — {
                        currentStep === 1 ? 'Details & Execution Mode' :
                        currentStep === 2 ? 'Inbound Source Setup' :
                        currentStep === 3 ? 'Media Transformation' :
                        currentStep === 4 ? 'Destination Channels' :
                        'Rules & Drip Scheduling'
                      }
                    </p>
                  </div>
                </div>
                <button 
                  type="button"
                  onClick={() => setIsWizardOpen(false)}
                  className="p-1 rounded-control text-muted hover:text-ink hover:bg-paper-3 transition-colors duration-150"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Step indicator pills */}
              <div className="grid grid-cols-5 gap-2">
                {[
                  { step: 1, label: 'Details' },
                  { step: 2, label: 'Source' },
                  { step: 3, label: 'Action' },
                  { step: 4, label: 'Destinations' },
                  { step: 5, label: 'Pacing' }
                ].map(s => (
                  <div key={s.step} className="space-y-1.5">
                    <div className={`h-1.5 rounded-full transition-colors duration-150 ${
                      currentStep >= s.step 
                        ? 'bg-primary-fill' 
                        : 'bg-paper-3'
                    }`} />
                    <span className={`text-[10px] block font-mono font-medium tabular-nums ${
                      currentStep === s.step ? 'text-accent' : 'text-muted'
                    }`}>
                      0{s.step} {s.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Wizard Step Content Body */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-paper">
              {/* STEP 1: Details & Mode */}
              {currentStep === 1 && (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink-2">Pipeline Name</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Founder Pod to Vertical Shorts & Reels"
                      value={wfName}
                      onChange={e => setWfName(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink-2">Description</label>
                    <input
                      type="text"
                      placeholder="e.g. Automatically detect hook moments and publish vertical clips."
                      value={wfDesc}
                      onChange={e => setWfDesc(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border"
                    />
                  </div>

                  <div className="space-y-2 pt-2">
                    <label className="text-xs font-medium text-ink-2">Processing Mode</label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div
                        onClick={() => setWfMode('AUTOMATIC')}
                        className={`p-4 rounded-card border cursor-pointer transition-colors duration-150 ${
                          wfMode === 'AUTOMATIC'
                            ? 'bg-success-soft border-success-border text-ink'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Zap className="w-4 h-4 text-success" />
                          <span className="text-xs font-semibold font-display text-success">Auto-Publish Mode</span>
                        </div>
                        <p className="text-[11px] text-muted mt-1.5 leading-relaxed">
                          Zero-touch automation: new episodes detected in your RSS/channel are transformed and queued directly into your drip schedule.
                        </p>
                      </div>

                      <div
                        onClick={() => setWfMode('APPROVAL_REQUIRED')}
                        className={`p-4 rounded-card border cursor-pointer transition-colors duration-150 ${
                          wfMode === 'APPROVAL_REQUIRED'
                            ? 'bg-warning-soft border-warning-border text-ink'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <Lock className="w-4 h-4 text-warning" />
                          <span className="text-xs font-semibold font-display text-warning">Manual Review Mode</span>
                        </div>
                        <p className="text-[11px] text-muted mt-1.5 leading-relaxed">
                          Safety first: new episodes wait in "View Content" for you to preview clips, polish captions, and publish on demand.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 2: Source Connection */}
              {currentStep === 2 && (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-ink-2">Select Inbound Channel</label>
                    <select
                      value={wfSourceId}
                      onChange={e => setWfSourceId(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border font-mono"
                    >
                      <option value="">Manual Upload (Trigger on manual file drop)</option>
                      {sources.map(src => (
                        <option key={src.id} value={src.id}>
                          {src.name} — {src.source_type}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="p-4 rounded-card bg-paper-2 border border-rule space-y-2">
                    <span className="text-xs font-semibold font-display text-ink-2">Processing Scope</span>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 rounded-control bg-accent-soft border border-accent-border text-ink">
                        <div className="text-xs font-semibold">All Future Episodes</div>
                        <div className="text-[10px] text-muted mt-0.5">Ingest new episodes automatically as they air.</div>
                      </div>
                      <div className="p-3 rounded-control bg-paper border border-rule text-muted">
                        <div className="text-xs font-semibold">Snippets / Filtered</div>
                        <div className="text-[10px] text-muted mt-0.5">Only episodes matching tag filters.</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 3: Action & Media Styling */}
              {currentStep === 3 && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-ink-2">Transformation Action</label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        { id: 'AI_CLIPS', label: 'AI Smart Clips', desc: 'Highlights & hooks detected via speech' },
                        { id: 'AUDIOGRAM', label: 'Audiogram (Soundwave)', desc: 'Dynamic waveform video from audio' },
                        { id: 'FULL_VIDEO', label: 'Full Video Re-frame', desc: 'Transcode full video to vertical 9:16' }
                      ].map(act => (
                        <div
                          key={act.id}
                          onClick={() => setActionType(act.id as any)}
                          className={`p-3.5 rounded-card border cursor-pointer transition-colors duration-150 ${
                            actionType === act.id
                              ? 'bg-accent-soft border-accent-border text-ink font-semibold'
                              : 'bg-paper-2 border-rule text-muted hover:text-ink'
                          }`}
                        >
                          <div className="text-xs font-semibold font-display">{act.label}</div>
                          <div className="text-[11px] text-muted mt-1">{act.desc}</div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                    <div className="space-y-1.5">
                      <label className="text-[11px] text-muted">Aspect Ratio</label>
                      <select
                        value={aspectRatio}
                        onChange={e => setAspectRatio(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink text-xs font-mono"
                      >
                        <option value="9:16">9:16 Vertical (Shorts, Reels, TikTok)</option>
                        <option value="1:1">1:1 Square (Instagram Feed, LinkedIn)</option>
                        <option value="16:9">16:9 Landscape (YouTube Desktop)</option>
                      </select>
                    </div>

                    {actionType === 'AUDIOGRAM' && (
                      <div className="space-y-1.5">
                        <label className="text-[11px] text-muted">Soundwave Style</label>
                        <select
                          value={waveformStyle}
                          onChange={e => setWaveformStyle(e.target.value as any)}
                          className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink text-xs font-mono"
                        >
                          <option value="BARS">Equalizer Bars</option>
                          <option value="LINE">Oscilloscope Line</option>
                          <option value="CIRCULAR">Circular Wave</option>
                          <option value="WAVE">Continuous Wave</option>
                        </select>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 p-3 rounded-control bg-paper-2 border border-rule">
                    <input
                      type="checkbox"
                      id="step_wm"
                      checked={stripWatermark}
                      onChange={e => setStripWatermark(e.target.checked)}
                      className="rounded bg-paper border-rule text-accent focus:ring-0"
                    />
                    <label htmlFor="step_wm" className="text-xs text-ink-2 cursor-pointer">
                      Automatically strip TikTok & Instagram watermarks cleanly via OCR
                    </label>
                  </div>
                </div>
              )}

              {/* STEP 4: Destinations & Accounts */}
              {currentStep === 4 && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-ink-2">Select Publishing Destinations</label>
                    <div className="flex flex-wrap gap-2.5">
                      {['youtube', 'instagram', 'tiktok', 'linkedin', 'facebook', 'x', 'pinterest', 'threads'].map(plat => {
                        const connInfo = connections.find(c => c.platform.toLowerCase() === plat);
                        const supportsVideo = connInfo ? connInfo.capabilities.includes('video_upload') : ['youtube', 'tiktok', 'linkedin', 'facebook'].includes(plat);
                        const isPlaceholder = connInfo?.implementation_status === 'placeholder' || ['pinterest', 'threads'].includes(plat);
                        const disabledReason = isPlaceholder
                          ? 'Placeholder'
                          : !supportsVideo
                          ? 'Video unsupported'
                          : null;
                        const isSelected = selectedPlatforms.includes(plat) && !disabledReason;
                        return (
                          <button
                            type="button"
                            key={plat}
                            disabled={!!disabledReason}
                            title={disabledReason ? `${plat} cannot publish video workflows (${disabledReason})` : undefined}
                            onClick={() => {
                              if (disabledReason) return;
                              setSelectedPlatforms(prev => 
                                isSelected ? prev.filter(p => p !== plat) : [...prev, plat]
                              );
                            }}
                            className={`flex items-center gap-2 px-3.5 py-2 rounded-control text-xs font-medium border transition-colors duration-150 ${
                              disabledReason
                                ? 'bg-paper-2 text-muted border-rule cursor-not-allowed opacity-60'
                                : isSelected
                                ? 'bg-paper-3 text-ink border-rule-2'
                                : 'bg-paper-2 text-muted border-rule hover:text-ink'
                            }`}
                          >
                            {getPlatformIcon(plat)}
                            <span className="capitalize">{plat}</span>
                            {disabledReason && (
                              <span className="text-[9px] font-mono text-muted">({disabledReason})</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2">
                    <label className="text-xs font-medium text-ink-2">Default Caption Template</label>
                    <textarea
                      rows={3}
                      value={captionTemplate}
                      onChange={e => setCaptionTemplate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-control bg-paper-2 border border-rule text-ink text-xs focus:outline-none focus:border-accent-border font-sans"
                    />
                    <span className="text-[10px] text-muted font-mono">Variables: <code>{'{{title}}'}</code>, <code>{'{{description}}'}</code></span>
                  </div>

                  {selectedPlatforms.length > 0 && (
                    <div className="space-y-2 pt-1">
                      <label className="text-xs font-medium text-ink-2">Target Connected Accounts</label>
                      <div className="space-y-2">
                        {selectedPlatforms.map(plat => {
                          const matching = connections.filter(
                            c => c.platform.toLowerCase() === plat && c.status === 'CONNECTED'
                          );
                          return (
                            <div key={plat} className="flex items-center justify-between gap-3 p-2.5 rounded-control bg-paper-2 border border-rule text-xs">
                              <div className="flex items-center gap-2 capitalize font-semibold text-ink">
                                {getPlatformIcon(plat)}
                                <span>{plat}</span>
                              </div>
                              {matching.length > 0 ? (
                                <select
                                  value={selectedConnectionIds[plat] || matching[0].id}
                                  onChange={e => setSelectedConnectionIds(prev => ({ ...prev, [plat]: e.target.value }))}
                                  className="bg-paper border border-rule rounded-control px-2.5 py-1 text-xs text-ink focus:outline-none"
                                >
                                  {matching.map(c => (
                                    <option key={c.id} value={c.id}>
                                      {c.account_name || c.name} ({c.handle || c.id})
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <span className="text-[11px] text-warning font-mono">Not connected</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* STEP 5: Rules & Drip Schedule */}
              {currentStep === 5 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-ink-2">Only Include If Tags Match</label>
                      <input
                        type="text"
                        placeholder="#shorts, #repurpose"
                        value={includeTags}
                        onChange={e => setIncludeTags(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-ink-2">Exclude If Tags Match</label>
                      <input
                        type="text"
                        placeholder="#sponsor, #ad"
                        value={excludeTags}
                        onChange={e => setExcludeTags(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="p-4 rounded-card bg-paper-2 border border-rule space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          id="step_drip"
                          checked={dripEnabled}
                          onChange={e => setDripEnabled(e.target.checked)}
                          className="rounded bg-paper border-rule text-accent focus:ring-0"
                        />
                        <label htmlFor="step_drip" className="text-xs text-ink-2 font-medium cursor-pointer">
                          Enable Intelligent Drip Pacing (avoid flooding followers)
                        </label>
                      </div>
                    </div>

                    {dripEnabled && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-rule">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted">Post every:</span>
                          <input
                            type="number"
                            min={1}
                            max={48}
                            value={dripInterval}
                            onChange={e => setDripInterval(parseInt(e.target.value) || 4)}
                            className="w-16 px-2 py-1 rounded-control bg-paper border border-rule text-ink text-xs text-center font-mono tabular-nums"
                          />
                          <span className="text-xs text-muted">hours</span>
                        </div>

                        <div className="flex items-center gap-2 text-xs text-muted font-mono tabular-nums">
                          <span>Active hours:</span>
                          <span className="text-ink font-sans font-medium">{activeHoursStart}:00 AM — {activeHoursEnd}:00 PM</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Wizard Navigation Footer */}
            <div className="p-4 border-t border-rule bg-paper-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  if (currentStep > 1) setCurrentStep((currentStep - 1) as any);
                  else setIsWizardOpen(false);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>{currentStep === 1 ? 'Cancel' : 'Back'}</span>
              </button>

              {currentStep < 5 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (currentStep === 1 && !wfName.trim()) {
                      alert("Please provide a workflow name.");
                      return;
                    }
                    setCurrentStep((currentStep + 1) as any);
                  }}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                >
                  <span>Next Step</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCreateWorkflow}
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 px-6 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>{isSubmitting ? "Creating Pipeline..." : "Finish & Activate Workflow"}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
