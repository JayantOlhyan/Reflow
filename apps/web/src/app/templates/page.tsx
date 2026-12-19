"use client";

import React, { useState, useEffect, useRef } from 'react';
import { 
  LayoutTemplate, 
  Plus, 
  Volume2, 
  Sliders, 
  Trash2, 
  RefreshCw, 
  Check, 
  Sparkles, 
  Film, 
  Layers, 
  Play, 
  Pause, 
  ArrowRight,
  ExternalLink,
  X,
  Palette,
  Eye,
  Type,
  Maximize2,
  Smartphone,
  Monitor,
  Square,
  ShieldAlert,
  SlidersHorizontal,
  Flame,
  CheckCircle2,
  Radio,
  Zap,
  Music,
  Heart,
  MessageCircle,
  Share,
  Bookmark
} from 'lucide-react';
import Link from 'next/link';
import { api } from '@/lib/api';
import { AudiogramTemplateItem } from '@/types';

const CURATED_PALETTES = [
  { name: 'Electric Indigo', wave: '#6366F1', bg: '#080B14' },
  { name: 'Hormozi Gold', wave: '#FACC15', bg: '#09090B' },
  { name: 'Cyber Cyan', wave: '#06B6D4', bg: '#04131D' },
  { name: 'Sunset Pink', wave: '#EC4899', bg: '#140614' },
  { name: 'Emerald Signal', wave: '#10B981', bg: '#041711' },
  { name: 'Obsidian White', wave: '#FFFFFF', bg: '#0A0A0A' },
];

export default function TemplatesPage() {
  const [templates, setTemplates] = useState<AudiogramTemplateItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'audiograms' | 'video'>('all');

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(true);
  const [showSafeZoneOverlay, setShowSafeZoneOverlay] = useState(false);

  // Template Form State
  const [name, setName] = useState('');
  const [aspectRatio, setAspectRatio] = useState<'9:16' | '1:1' | '16:9' | '4:5'>('9:16');
  const [waveformStyle, setWaveformStyle] = useState<'BARS' | 'LINE' | 'CIRCULAR' | 'EQUALIZER' | 'WAVE'>('BARS');
  const [waveformColor, setWaveformColor] = useState('#6366F1');
  const [backgroundColor, setBackgroundColor] = useState('#080B14');
  const [titleTemplate, setTitleTemplate] = useState('Episode {{title}} — The Breakthrough');
  const [showProgressBar, setShowProgressBar] = useState(true);
  const [progressBarColor, setProgressBarColor] = useState('#10B981');
  const [captionStyle, setCaptionStyle] = useState<'BOLD_PUNCH' | 'CLEAN_SUB' | 'NEON_GLOW'>('BOLD_PUNCH');

  // Animation Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    loadTemplates();
  }, []);

  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const data = await api.getAudiogramTemplates();
      setTemplates(data || []);
    } catch (err) {
      console.error("Failed to load templates:", err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      await api.createAudiogramTemplate({
        name,
        aspect_ratio: aspectRatio,
        waveform_style: waveformStyle,
        waveform_color: waveformColor,
        background_color: backgroundColor,
        title_template: titleTemplate,
        show_progress_bar: showProgressBar,
        progress_bar_color: progressBarColor,
        caption_style: captionStyle,
      });

      setIsModalOpen(false);
      resetForm();
      await loadTemplates();
    } catch (err) {
      console.error("Failed to create template:", err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm("Are you sure you want to delete this template preset?")) return;
    try {
      await api.deleteAudiogramTemplate(id);
      setTemplates(prev => prev.filter(t => t.id !== id));
    } catch (err) {
      console.error("Failed to delete template:", err);
    }
  };

  const resetForm = () => {
    setName('');
    setAspectRatio('9:16');
    setWaveformStyle('BARS');
    setWaveformColor('#6366F1');
    setBackgroundColor('#080B14');
    setTitleTemplate('Episode {{title}} — The Breakthrough');
    setShowProgressBar(true);
    setProgressBarColor('#10B981');
    setCaptionStyle('BOLD_PUNCH');
  };

  const applyPalette = (wave: string, bg: string) => {
    setWaveformColor(wave);
    setBackgroundColor(bg);
  };

  // High-Fidelity Animated Canvas Waveform Engine
  useEffect(() => {
    if (!isModalOpen) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let step = 0;

    const render = () => {
      step += 0.045;
      const width = canvas.width;
      const height = canvas.height;

      ctx.clearRect(0, 0, width, height);

      // Deep Studio Background
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, width, height);

      // Ambient Acoustic Spotlight Glow
      const glow = ctx.createRadialGradient(
        width / 2, height / 2, 10,
        width / 2, height / 2, width * 0.6
      );
      glow.addColorStop(0, `${waveformColor}33`);
      glow.addColorStop(0.6, `${waveformColor}0A`);
      glow.addColorStop(1, 'transparent');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Artwork Avatar Frame Simulation
      const avatarSize = Math.min(width * 0.42, 120);
      const avatarY = height * 0.28;
      
      // Avatar shadow
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.beginPath();
      ctx.roundRect(width / 2 - avatarSize / 2, avatarY - avatarSize / 2 + 6, avatarSize, avatarSize, 16);
      ctx.fill();

      // Avatar background
      const avatarGrad = ctx.createLinearGradient(
        width / 2 - avatarSize / 2, avatarY - avatarSize / 2,
        width / 2 + avatarSize / 2, avatarY + avatarSize / 2
      );
      avatarGrad.addColorStop(0, '#1E293B');
      avatarGrad.addColorStop(1, '#0F172A');
      ctx.fillStyle = avatarGrad;
      ctx.beginPath();
      ctx.roundRect(width / 2 - avatarSize / 2, avatarY - avatarSize / 2, avatarSize, avatarSize, 16);
      ctx.fill();

      // Avatar Border
      ctx.strokeStyle = 'rgba(255,255,255,0.15)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Geometric microphone icon in Avatar
      const micX = width / 2;
      const micY = avatarY - 2;
      ctx.fillStyle = waveformColor;
      ctx.strokeStyle = waveformColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(micX - 5, micY - 11, 10, 16, 5);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(micX, micY, 9, 0, Math.PI, false);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(micX, micY + 9);
      ctx.lineTo(micX, micY + 14);
      ctx.moveTo(micX - 5, micY + 14);
      ctx.lineTo(micX + 5, micY + 14);
      ctx.stroke();

      // Episode Title Text Overlay
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      const cleanTitle = titleTemplate.replace('{{title}}', 'The Billion Dollar Lesson');
      ctx.fillText(cleanTitle, width / 2, avatarY + avatarSize / 2 + 16);

      // Subtitle Preview
      const subY = height * 0.76;
      if (captionStyle === 'BOLD_PUNCH') {
        ctx.fillStyle = '#FACC15'; // Hormozi Punch Yellow
        ctx.font = '900 13px "Space Grotesk", sans-serif';
        ctx.fillText('"DON\'T BUILD FEATURES..."', width / 2, subY);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText('"BUILD AUDIENCE LEVERAGE."', width / 2, subY + 18);
      } else if (captionStyle === 'NEON_GLOW') {
        ctx.fillStyle = '#06B6D4';
        ctx.font = 'bold 12px "Space Grotesk", sans-serif';
        ctx.shadowColor = '#06B6D4';
        ctx.shadowBlur = 8;
        ctx.fillText('“Focus on distribution from Day 1.”', width / 2, subY);
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = '#E2E8F0';
        ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('“Focus on distribution from Day 1.”', width / 2, subY);
      }

      // Waveform Rendering
      const centerY = height * 0.58;
      ctx.fillStyle = waveformColor;
      ctx.strokeStyle = waveformColor;
      ctx.lineWidth = 3;

      if (waveformStyle === 'BARS' || waveformStyle === 'EQUALIZER') {
        const barCount = 26;
        const barWidth = 3.5;
        const totalW = width * 0.75;
        const spacing = totalW / barCount;
        const startX = (width - totalW) / 2;

        for (let i = 0; i < barCount; i++) {
          const factor = isPlayingAudio 
            ? Math.sin(step * 2.2 + i * 0.45) * 0.45 + Math.cos(step * 3.4 + i * 0.35) * 0.45 + 0.1
            : 0.1;
          const barHeight = Math.max(6, Math.abs(factor) * (height * 0.14));
          const x = startX + i * spacing;
          const y = centerY - barHeight / 2;

          ctx.beginPath();
          ctx.roundRect(x, y, barWidth, barHeight, 2);
          ctx.fill();
        }
      } else if (waveformStyle === 'LINE' || waveformStyle === 'WAVE') {
        ctx.beginPath();
        const startX = width * 0.15;
        const endX = width * 0.85;
        for (let x = startX; x <= endX; x += 3) {
          const factor = isPlayingAudio 
            ? Math.sin((x / 18) + step * 2.5) * Math.cos((x / 32) + step) 
            : 0.05;
          const y = centerY + factor * (height * 0.08);
          if (x === startX) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      } else if (waveformStyle === 'CIRCULAR') {
        const radius = Math.min(width, height) * 0.12;
        const points = 32;

        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const angle = (i / points) * Math.PI * 2;
          const factor = isPlayingAudio 
            ? Math.sin(step * 3 + i * 0.8) * 8 
            : 2;
          const r = radius + factor;
          const x = width / 2 + Math.cos(angle) * r;
          const y = centerY + Math.sin(angle) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.stroke();
      }

      // Audio Progress Bar
      if (showProgressBar) {
        const barY = height * 0.92;
        const barMargin = width * 0.12;
        const barW = width - barMargin * 2;
        
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.beginPath();
        ctx.roundRect(barMargin, barY, barW, 3, 2);
        ctx.fill();

        ctx.fillStyle = progressBarColor;
        const progressFrac = ((Math.sin(step * 0.3) + 1) / 2);
        ctx.beginPath();
        ctx.roundRect(barMargin, barY, progressFrac * barW, 3, 2);
        ctx.fill();

        // Time indicators
        ctx.fillStyle = '#64748B';
        ctx.font = '8px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillText('0:14', barMargin, barY + 9);
        ctx.textAlign = 'right';
        ctx.fillText('0:45', width - barMargin, barY + 9);
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [
    isModalOpen, 
    waveformStyle, 
    waveformColor, 
    backgroundColor, 
    titleTemplate, 
    showProgressBar, 
    progressBarColor, 
    isPlayingAudio,
    captionStyle,
    aspectRatio
  ]);

  const filteredTemplates = templates.filter(t => {
    if (activeTab === 'audiograms') return true;
    if (activeTab === 'video') return t.aspect_ratio === '9:16' || t.aspect_ratio === '16:9';
    return true;
  });

  return (
    <div className="space-y-8 pb-20">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-5 border-b border-rule pb-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-control text-[11px] font-mono bg-accent-soft text-accent border border-accent-border font-medium">
              Creative Studio
            </span>
            <span className="text-xs text-muted font-mono">•</span>
            <span className="text-xs text-muted font-medium">Repurpose.io Template Engine</span>
          </div>
          <h1 className="text-3xl font-bold font-display text-ink tracking-tight">
            Creative Templates Studio
          </h1>
          <p className="text-sm text-muted max-w-2xl leading-relaxed">
            Craft reusable visual audiograms and vertical video frames with kinetic soundwaves, progress timers, and subtitle typography presets.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={loadTemplates}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 hover:text-ink text-xs font-medium transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-2 px-5 py-2.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-4 h-4" />
            <span>Create Preset</span>
          </button>
        </div>
      </div>

      {/* Tabs Filter Bar */}
      <div className="flex items-center justify-between border-b border-rule pb-3">
        <div className="flex items-center gap-1.5 p-1 rounded-card bg-paper-2 border border-rule">
          {(['all', 'audiograms', 'video'] as const).map(tab => (
            <button
              type="button"
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-1.5 rounded-control text-xs font-semibold transition-colors duration-150 tabular-nums ${
                activeTab === tab
                  ? 'bg-paper-3 border border-rule-2 text-ink'
                  : 'text-muted hover:text-ink'
              }`}
            >
              {tab === 'all' && `All Presets (${templates.length})`}
              {tab === 'audiograms' && 'Audiogram Soundwaves'}
              {tab === 'video' && 'Video Framing (9:16)'}
            </button>
          ))}
        </div>

        <Link
          href="/workflows"
          className="flex items-center gap-1.5 text-xs text-accent hover:text-ink font-medium transition-colors duration-150"
        >
          <span>Use in Automated Workflows</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Templates Grid with Visual Cards */}
      {filteredTemplates.length === 0 ? (
        <div className="bg-paper border border-dashed border-rule-2 rounded-panel p-12 text-center space-y-4">
          <div className="w-14 h-14 rounded-panel bg-accent-soft border border-accent-border flex items-center justify-center mx-auto text-accent">
            <LayoutTemplate className="w-7 h-7" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-bold font-display text-ink">No custom templates saved</h3>
            <p className="text-xs text-muted leading-relaxed">
              Design your first custom Audiogram or video preset with tailored soundwave frequencies, typography, and aspect ratios.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-4 h-4" />
            <span>Launch Template Studio</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTemplates.map(tmpl => (
            <div
              key={tmpl.id}
              className="bg-paper border border-rule hover:border-rule-2 rounded-panel p-4 flex flex-col justify-between space-y-4 group relative overflow-hidden transition-colors duration-150"
            >
              {/* Studio Canvas Preview Box */}
              <div 
                className="w-full h-48 rounded-card flex flex-col items-center justify-center relative overflow-hidden border border-rule"
                style={{ backgroundColor: tmpl.background_color || '#080B14' }}
              >
                {/* Simulated Audio Spectrum Visualizer */}
                <div className="flex items-center justify-center gap-1.5 h-16 w-3/4 z-10">
                  {[22, 45, 28, 65, 85, 42, 70, 35, 55, 26, 75, 38, 60, 30].map((h, i) => (
                    <div
                      key={i}
                      className="w-1 rounded-full transition-colors duration-150"
                      style={{
                        height: `${h}%`,
                        backgroundColor: tmpl.waveform_color || '#6366F1'
                      }}
                    />
                  ))}
                </div>

                {/* Title badge in card */}
                <div className="absolute top-3 inset-x-3 text-center z-10">
                  <span className="text-[11px] font-bold font-display text-ink truncate block px-2">
                    {tmpl.title_template || tmpl.name}
                  </span>
                </div>

                {/* Aspect ratio badge */}
                <div className="absolute bottom-3 left-3 flex items-center gap-1.5 bg-canvas/85 backdrop-blur-md px-2 py-0.5 rounded-keycap border border-rule text-[10px] font-mono text-ink-2 font-semibold z-10 tabular-nums">
                  <Maximize2 className="w-3 h-3 text-accent" />
                  <span>{tmpl.aspect_ratio}</span>
                </div>

                {/* Style badge */}
                <div className="absolute bottom-3 right-3 bg-canvas/85 backdrop-blur-md px-2 py-0.5 rounded-keycap border border-rule text-[10px] font-mono text-ink-2 font-semibold z-10">
                  <span>{tmpl.waveform_style}</span>
                </div>
              </div>

              {/* Template Info & Actions */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold font-display text-ink tracking-tight">{tmpl.name}</h3>
                    <div className="flex items-center gap-2 mt-1 font-mono text-[11px] text-muted">
                      <span className="w-2.5 h-2.5 rounded-full border border-rule-2" style={{ backgroundColor: tmpl.waveform_color }} />
                      <span>{tmpl.waveform_color}</span>
                      <span className="text-muted">•</span>
                      <span className="capitalize">{tmpl.caption_style.toLowerCase().replace('_', ' ')}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteTemplate(tmpl.id)}
                    className="p-1.5 rounded-control text-muted hover:text-error hover:bg-paper-2 transition-colors duration-150 opacity-0 group-hover:opacity-100"
                    title="Delete template preset"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-rule text-xs">
                  <Link
                    href={`/workflows`}
                    className="flex items-center gap-1.5 text-xs text-accent hover:text-ink font-medium transition-colors duration-150"
                  >
                    <span>Use in Workflow</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>

                  <span className="text-[11px] font-mono text-muted font-medium">
                    Studio Ready
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ========================================================================= */}
      {/* INTERACTIVE HIGH-END TEMPLATE DESIGNER STUDIO MODAL                       */}
      {/* ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-sm">
          <div className="bg-paper rounded-panel w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden border border-rule-2">
            {/* Modal Header */}
            <div className="p-5 border-b border-rule flex items-center justify-between bg-canvas">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-control bg-accent-soft border border-accent-border flex items-center justify-center text-accent">
                  <Palette className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-lg font-bold font-display text-ink">Audiogram & Video Frame Studio</h3>
                  <p className="text-xs text-muted">Real-time acoustic visualizer with phone device simulation and safe-zone guides.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-control text-muted hover:text-ink hover:bg-paper-2 transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Split Layout: Device Canvas Preview on Left, Studio Controls on Right */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 overflow-y-auto flex-1 bg-paper">
              {/* Left Column: Device Mockup Preview (5 cols) */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center bg-canvas border border-rule rounded-panel p-4 space-y-3">
                <div className="flex items-center justify-between w-full px-1">
                  <span className="text-xs font-medium text-muted flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-accent" />
                    Live Canvas Preview
                  </span>

                  <div className="flex items-center gap-2">
                    {/* Safe Zone Toggle for 9:16 */}
                    {aspectRatio === '9:16' && (
                      <button
                        type="button"
                        onClick={() => setShowSafeZoneOverlay(!showSafeZoneOverlay)}
                        className={`px-2 py-0.5 rounded-keycap text-[10px] font-mono font-medium transition-colors duration-150 ${
                          showSafeZoneOverlay 
                            ? 'bg-accent text-accent-ink' 
                            : 'bg-paper-2 text-muted hover:text-ink'
                        }`}
                        title="Display TikTok / Reels safe-zones overlay"
                      >
                        Safe Zones
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setIsPlayingAudio(!isPlayingAudio)}
                      className="flex items-center gap-1 px-2 py-0.5 rounded-control bg-paper-2 text-ink-2 text-[10px] font-mono font-semibold hover:text-ink transition-colors duration-150"
                    >
                      {isPlayingAudio ? (
                        <>
                          <Pause className="w-3 h-3 text-warning" />
                          <span>Pause</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3 h-3 text-success" />
                          <span>Play</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {/* Smartphone Device Frame for 9:16 vertical */}
                <div className="relative flex items-center justify-center w-full min-h-[380px]">
                  {aspectRatio === '9:16' ? (
                    <div className="relative rounded-[36px] p-2 bg-paper-3 border-2 border-rule-2 overflow-hidden">
                      {/* Dynamic Island Pill */}
                      <div className="absolute top-3 inset-x-0 mx-auto w-16 h-3 bg-black rounded-full z-30" />

                      {/* Phone Screen Canvas */}
                      <div className="relative rounded-[28px] overflow-hidden">
                        <canvas
                          ref={canvasRef}
                          width={210}
                          height={370}
                          className="block rounded-[28px]"
                        />

                        {/* TikTok / Reels Overlay Guide */}
                        {showSafeZoneOverlay && (
                          <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-3 z-20 text-[9px] font-mono">
                            <div className="w-full text-center text-warning bg-black/50 py-0.5 rounded-keycap border border-warning-border">
                              Header Safe Area
                            </div>
                            <div className="flex justify-end gap-1">
                              <div className="space-y-2 text-right text-muted pr-1 flex flex-col items-center">
                                <Heart className="w-4 h-4 text-ink/70" />
                                <MessageCircle className="w-4 h-4 text-ink/70" />
                                <Bookmark className="w-4 h-4 text-ink/70" />
                                <Share className="w-4 h-4 text-ink/70" />
                              </div>
                            </div>
                            <div className="w-full text-warning bg-black/50 py-1 px-2 rounded-keycap border border-warning-border">
                              Caption & Sound Title Safe Zone
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-panel p-2 bg-paper-2 border border-rule">
                      <canvas
                        ref={canvasRef}
                        width={aspectRatio === '1:1' ? 290 : 330}
                        height={aspectRatio === '1:1' ? 290 : 190}
                        className="rounded-card"
                      />
                    </div>
                  )}
                </div>

                <div className="text-[10px] text-muted font-mono text-center tabular-nums">
                  Live acoustic rendering at 60 FPS • {aspectRatio}
                </div>
              </div>

              {/* Right Column: Studio Controls (7 cols) */}
              <form onSubmit={handleCreateTemplate} className="lg:col-span-7 space-y-4">
                {/* Template Name */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink-2">Preset Title</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Electric Cyan Vertical Hook (9:16)"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink placeholder:text-muted text-xs focus:outline-none focus:border-accent"
                  />
                </div>

                {/* Aspect Ratio Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink-2">Canvas Dimensions</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: '9:16', label: '9:16 Vertical', icon: Smartphone, sub: 'Shorts & Reels' },
                      { id: '1:1', label: '1:1 Square', icon: Square, sub: 'Feed Posts' },
                      { id: '16:9', label: '16:9 Landscape', icon: Monitor, sub: 'YouTube 4K' }
                    ].map(ar => {
                      const Icon = ar.icon;
                      return (
                        <button
                          type="button"
                          key={ar.id}
                          onClick={() => setAspectRatio(ar.id as any)}
                          className={`p-2.5 rounded-card border text-center transition-colors duration-150 ${
                            aspectRatio === ar.id
                              ? 'bg-paper-3 border-accent-border text-ink font-semibold'
                              : 'bg-paper-2 border-rule text-muted hover:text-ink'
                          }`}
                        >
                          <Icon className="w-4 h-4 mx-auto mb-1 text-accent" />
                          <div className="text-xs font-bold font-display tabular-nums">{ar.label}</div>
                          <div className="text-[10px] text-muted font-mono mt-0.5">{ar.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Soundwave Style Selector */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink-2">Waveform Engine</label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { id: 'BARS', label: 'Equalizer Bars' },
                      { id: 'LINE', label: 'Oscilloscope' },
                      { id: 'CIRCULAR', label: 'Audio Ring' },
                      { id: 'WAVE', label: 'Smooth Sine' }
                    ].map(style => (
                      <button
                        type="button"
                        key={style.id}
                        onClick={() => setWaveformStyle(style.id as any)}
                        className={`px-3 py-2 rounded-control border text-xs font-medium text-center transition-colors duration-150 ${
                          waveformStyle === style.id
                            ? 'bg-paper-3 border-accent-border text-ink font-semibold'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        {style.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Curated Color Palettes */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-ink-2">Curated Creator Palettes</label>
                    <span className="text-[10px] font-mono text-muted">1-Click Apply</span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {CURATED_PALETTES.map(p => (
                      <button
                        type="button"
                        key={p.name}
                        onClick={() => applyPalette(p.wave, p.bg)}
                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-control border text-xs transition-colors duration-150 ${
                          waveformColor === p.wave
                            ? 'border-accent-border bg-accent-soft text-ink font-semibold'
                            : 'border-rule bg-paper-2 text-muted hover:text-ink'
                        }`}
                      >
                        <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: p.wave }} />
                        <span>{p.name}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Subtitle / Caption Typography Preset */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink-2">Subtitle Typography Preset</label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'BOLD_PUNCH', label: 'Bold Punch', desc: 'Yellow Hormozi Punch' },
                      { id: 'NEON_GLOW', label: 'Neon Glow', desc: 'Glowing Cyber Cyan' },
                      { id: 'CLEAN_SUB', label: 'Clean Editorial', desc: 'Minimalist Sans' }
                    ].map(cap => (
                      <button
                        type="button"
                        key={cap.id}
                        onClick={() => setCaptionStyle(cap.id as any)}
                        className={`p-2 rounded-card border text-left transition-colors duration-150 ${
                          captionStyle === cap.id
                            ? 'bg-paper-3 border-accent-border text-ink font-semibold'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        <div className="text-xs font-bold">{cap.label}</div>
                        <div className="text-[10px] text-muted mt-0.5">{cap.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Title Overlay Template */}
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-ink-2">Episode Title Template</label>
                  <input
                    type="text"
                    value={titleTemplate}
                    onChange={e => setTitleTemplate(e.target.value)}
                    placeholder="Episode {{title}} — Insights"
                    className="w-full px-3.5 py-2 rounded-control bg-paper-2 border border-rule text-ink placeholder:text-muted text-xs focus:outline-none focus:border-accent font-sans"
                  />
                </div>

                {/* Progress Bar Toggle */}
                <div className="flex items-center justify-between p-3 rounded-card bg-paper-2 border border-rule">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      id="show_pb"
                      checked={showProgressBar}
                      onChange={e => setShowProgressBar(e.target.checked)}
                      className="rounded bg-canvas border-rule-2 text-accent focus:ring-0"
                    />
                    <label htmlFor="show_pb" className="text-xs text-ink-2 cursor-pointer font-medium">
                      Show Animated Audio Scrubber Progress Bar
                    </label>
                  </div>
                  {showProgressBar && (
                    <input
                      type="color"
                      value={progressBarColor}
                      onChange={e => setProgressBarColor(e.target.value)}
                      className="w-6 h-6 rounded bg-transparent cursor-pointer"
                    />
                  )}
                </div>

                {/* Action Footer */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 hover:text-ink text-xs font-semibold transition-colors duration-150"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                  >
                    {isSubmitting ? "Saving Preset..." : "Save Template Preset"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
