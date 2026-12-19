"use client";

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { 
  Plus, 
  Trash2, 
  Copy, 
  Sparkles, 
  Download, 
  Palette, 
  Type, 
  ChevronLeft, 
  ChevronRight,
  ArrowUp,
  ArrowDown,
  X,
  FileUp,
  Wand2,
  RefreshCw,
  CheckCircle2,
  FileText,
  Save,
  Layers,
  ExternalLink
} from 'lucide-react';
import { CarouselItem, CarouselSlideItem, ContentItem } from '@/types';
import { api } from '@/lib/api';

const TEMPLATE_STYLES: Record<string, { bg: string; text: string; accent: string; muted: string; name: string }> = {
  MINIMAL: { bg: '#0F172A', text: '#FFFFFF', accent: '#6366F1', muted: '#94A3B8', name: 'Minimal Slate' },
  EDITORIAL: { bg: '#18181B', text: '#F8FAFC', accent: '#F59E0B', muted: '#A1A1AA', name: 'Editorial Zinc' },
  BOLD: { bg: '#1E1B4B', text: '#FFFFFF', accent: '#06B6D4', muted: '#C4B5FD', name: 'Bold Midnight' },
  EDUCATIONAL: { bg: '#0B2027', text: '#F1F5F9', accent: '#10B981', muted: '#94A3B8', name: 'Educational Teal' }
};

function CarouselEditor() {
  const searchParams = useSearchParams();
  const urlCarouselId = searchParams.get('id');

  const [carouselList, setCarouselList] = useState<CarouselItem[]>([]);
  const [activeCarousel, setActiveCarousel] = useState<CarouselItem | null>(null);
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [activeInspectorTab, setActiveInspectorTab] = useState<'design' | 'text'>('text');
  
  // AI Modal State
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [contentList, setContentList] = useState<ContentItem[]>([]);
  const [selectedContentId, setSelectedContentId] = useState<string>('');
  const [targetSlideCount, setTargetSlideCount] = useState<number>(5);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('MINIMAL');
  const [customPrompt, setCustomPrompt] = useState<string>('');
  
  // Loading & Feedback
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);

  useEffect(() => {
    loadCarousels(urlCarouselId);
    loadSourceContents();
  }, [urlCarouselId]);

  const loadSourceContents = async () => {
    try {
      const res = await api.getContentList({ limit: 50 });
      setContentList(res.items || []);
    } catch {}
  };

  const loadCarousels = async (preferredId?: string | null) => {
    try {
      const res = await api.getCarousels();
      const items = res.items || [];
      setCarouselList(items);

      if (items.length > 0) {
        const found = preferredId ? items.find(c => c.id === preferredId) : items[0];
        const target = found || items[0];
        const fullCarousel = await api.getCarousel(target.id);
        setActiveCarousel(fullCarousel);
      } else {
        // Create initial default carousel if empty
        const initial = await api.createCarousel("My First Content Carousel", "MINIMAL");
        await api.addSlide(initial.id, "Automate Your Workflow", "Focus 80% of your energy on high-signal core ideas.", "GUIDE");
        await api.addSlide(initial.id, "Aspect Ratio Conversion", "Transform landscape video into 9:16 vertical clips.", "MEDIA");
        await api.addSlide(initial.id, "Native Platform Copies", "Adapt hooks and constraints for LinkedIn vs X.", "AI");
        const fresh = await api.getCarousel(initial.id);
        setActiveCarousel(fresh);
        setCarouselList([fresh]);
      }
    } catch (e) {
      console.warn("Failed to load carousels:", e);
    }
  };

  const slides = activeCarousel?.slides || [];
  const currentSlide: CarouselSlideItem | undefined = slides[currentSlideIndex] || slides[0];
  const currentTemplateKey = activeCarousel?.template?.toUpperCase() || 'MINIMAL';
  const currentTheme = TEMPLATE_STYLES[currentTemplateKey] || TEMPLATE_STYLES.MINIMAL;

  const handleCreateNewDeck = async () => {
    try {
      const title = prompt("Enter Deck Title:", "New Social Carousel") || "New Social Carousel";
      const created = await api.createCarousel(title, selectedTemplate);
      await api.addSlide(created.id, "Catchy Headline", "Add your high-signal takeaway here.", "TIP");
      const fresh = await api.getCarousel(created.id);
      setActiveCarousel(fresh);
      setCarouselList([fresh, ...carouselList]);
      setCurrentSlideIndex(0);
      setNotification(`Created new deck: ${fresh.title}`);
    } catch (e: any) {
      setNotification(`Failed to create deck: ${e.message}`);
    }
  };

  const handleAddSlide = async () => {
    if (!activeCarousel) return;
    try {
      const updated = await api.addSlide(
        activeCarousel.id,
        "New Slide Title",
        "Add key points and insights here.",
        "INSIGHT"
      );
      setActiveCarousel(updated);
      setCurrentSlideIndex(updated.slides.length - 1);
    } catch (e: any) {
      setNotification(`Add slide error: ${e.message}`);
    }
  };

  const handleDeleteSlide = async (slideId: string, index: number) => {
    if (!activeCarousel || slides.length <= 1) return;
    try {
      const updated = await api.deleteSlide(activeCarousel.id, slideId);
      setActiveCarousel(updated);
      setCurrentSlideIndex(Math.max(0, index - 1));
    } catch (e: any) {
      setNotification(`Delete error: ${e.message}`);
    }
  };

  const handleDuplicateSlide = async (slide: CarouselSlideItem) => {
    if (!activeCarousel) return;
    try {
      const updated = await api.addSlide(
        activeCarousel.id,
        `${slide.headline} (Copy)`,
        slide.body,
        slide.tag || "INSIGHT"
      );
      setActiveCarousel(updated);
      setCurrentSlideIndex(updated.slides.length - 1);
    } catch (e: any) {
      setNotification(`Duplicate error: ${e.message}`);
    }
  };

  const handleMoveSlide = async (index: number, direction: 'up' | 'down') => {
    if (!activeCarousel) return;
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= slides.length) return;

    const newSlideOrder = [...slides];
    const temp = newSlideOrder[index];
    newSlideOrder[index] = newSlideOrder[targetIdx];
    newSlideOrder[targetIdx] = temp;

    try {
      const updated = await api.reorderSlides(activeCarousel.id, newSlideOrder.map(s => s.id));
      setActiveCarousel(updated);
      setCurrentSlideIndex(targetIdx);
    } catch (e: any) {
      setNotification(`Reorder error: ${e.message}`);
    }
  };

  const handleSaveSlideChanges = async (field: 'headline' | 'body' | 'tag', value: string) => {
    if (!activeCarousel || !currentSlide) return;
    setIsSaving(true);
    try {
      const updated = await api.updateSlide(activeCarousel.id, currentSlide.id, {
        [field]: value
      });
      setActiveCarousel(updated);
    } catch (e: any) {
      setNotification(`Save error: ${e.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangeTemplate = async (templateKey: string) => {
    if (!activeCarousel) return;
    try {
      const updated = await api.updateCarousel(activeCarousel.id, { template: templateKey });
      setActiveCarousel(updated);
      setNotification(`Switched template to ${TEMPLATE_STYLES[templateKey].name}`);
    } catch (e: any) {
      setNotification(`Template update error: ${e.message}`);
    }
  };

  const handleGenerateAI = async () => {
    if (!activeCarousel) return;
    setIsGenerating(true);
    setNotification(null);
    try {
      await api.generateCarouselAI(
        activeCarousel.id,
        targetSlideCount,
        selectedTemplate,
        customPrompt || undefined
      );
      setNotification("AI generation queued! Loading synthesized slides...");
      setIsAiModalOpen(false);

      // Poll for completion
      setTimeout(async () => {
        const fresh = await api.getCarousel(activeCarousel.id);
        setActiveCarousel(fresh);
        setCurrentSlideIndex(0);
        setIsGenerating(false);
        setNotification(`Deck '${fresh.title}' generated with ${fresh.slides.length} slides!`);
      }, 1500);
    } catch (e: any) {
      setNotification(`Generation failed: ${e.message}`);
      setIsGenerating(false);
    }
  };

  const handleRenderAndExport = async () => {
    if (!activeCarousel) return;
    setIsRendering(true);
    try {
      await api.renderCarousel(activeCarousel.id);
      const fresh = await api.getCarousel(activeCarousel.id);
      setActiveCarousel(fresh);
      setExportModalOpen(true);
    } catch (e: any) {
      setNotification(`Render failed: ${e.message}`);
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-ink tracking-tight">
              {activeCarousel ? activeCarousel.title : "Carousel Studio"}
            </h1>
            {activeCarousel && (
              <span className="text-[11px] bg-accent-soft text-accent px-2 py-0.5 rounded-control font-mono tabular-nums border border-accent-border">
                v{activeCarousel.version}
              </span>
            )}
          </div>
          <p className="text-xs text-muted mt-0.5">
            Design, plan with AI, and export multi-slide carousel decks (1080x1080) for LinkedIn and Instagram.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleCreateNewDeck}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 hover:text-ink text-xs font-semibold transition-colors duration-150"
          >
            <Plus className="w-3.5 h-3.5 text-accent" />
            <span>New Deck</span>
          </button>
          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-2 px-3.5 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink hover:text-ink text-xs font-semibold transition-colors duration-150"
          >
            <Sparkles className="w-3.5 h-3.5 text-accent" />
            <span>AI Generate Deck</span>
          </button>
          <button
            type="button"
            onClick={handleRenderAndExport}
            disabled={isRendering || !slides.length}
            className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
          >
            {isRendering ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{isRendering ? "Rendering..." : "Export (PDF / PNG)"}</span>
          </button>
        </div>
      </div>

      {notification && (
        <div className="bg-accent-soft border border-accent-border rounded-card p-3 text-xs text-ink flex items-center justify-between">
          <span>{notification}</span>
          <button type="button" onClick={() => setNotification(null)} className="text-muted hover:text-ink">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 3-Column Studio Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column (3 cols): Slide Deck Thumbnails */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between px-1">
            <span className="text-xs font-medium text-muted tabular-nums">
              Slides ({slides.length})
            </span>
            <button
              type="button"
              onClick={handleAddSlide}
              className="flex items-center gap-1 px-2 py-1 rounded-control bg-paper-2 hover:bg-paper-3 text-ink-2 hover:text-ink border border-rule text-xs font-semibold transition-colors duration-150"
            >
              <Plus className="w-3 h-3 text-accent" />
              <span>Add</span>
            </button>
          </div>

          <div className="space-y-2.5 max-h-[620px] overflow-y-auto pr-1">
            {slides.map((slide, idx) => {
              const isSelected = currentSlideIndex === idx;
              return (
                <div
                  key={slide.id}
                  onClick={() => setCurrentSlideIndex(idx)}
                  className={`group relative p-3 rounded-card border cursor-pointer transition-colors duration-150 ${
                    isSelected
                      ? 'bg-paper-3 border-accent-border'
                      : 'bg-paper border-rule hover:border-rule-2'
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] text-muted mb-1">
                    <span className="font-mono font-semibold text-accent tabular-nums">
                      {idx + 1 < 10 ? `0${idx + 1}` : idx + 1}
                    </span>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleMoveSlide(idx, 'up'); }}
                          className="p-0.5 hover:text-ink"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      {idx < slides.length - 1 && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleMoveSlide(idx, 'down'); }}
                          className="p-0.5 hover:text-ink"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); handleDuplicateSlide(slide); }}
                        className="p-0.5 hover:text-ink"
                        title="Duplicate"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {slides.length > 1 && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); handleDeleteSlide(slide.id, idx); }}
                          className="p-0.5 hover:text-error"
                          title="Delete"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <h4 className="text-xs font-semibold text-ink truncate">{slide.headline || 'Untitled Slide'}</h4>
                  <p className="text-[11px] text-muted truncate mt-0.5">{slide.body}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Column (6 cols): Live Pixel-Perfect Slide Canvas */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center bg-paper border border-rule rounded-panel p-6 relative min-h-[550px]">
          {/* Navigation Bar */}
          <div className="w-full flex items-center justify-between mb-4 px-2">
            <button
              type="button"
              disabled={currentSlideIndex === 0}
              onClick={() => setCurrentSlideIndex(Math.max(0, currentSlideIndex - 1))}
              className="flex items-center gap-1 text-xs text-muted hover:text-ink disabled:opacity-30 transition-colors duration-150"
            >
              <ChevronLeft className="w-4 h-4" /> Prev
            </button>
            <span className="text-xs font-semibold text-ink-2 tabular-nums">
              Slide {currentSlideIndex + 1} of {slides.length}
            </span>
            <button
              type="button"
              disabled={currentSlideIndex === slides.length - 1}
              onClick={() => setCurrentSlideIndex(Math.min(slides.length - 1, currentSlideIndex + 1))}
              className="flex items-center gap-1 text-xs text-muted hover:text-ink disabled:opacity-30 transition-colors duration-150"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 1080x1080 Aspect-Ratio Slide Card */}
          {currentSlide ? (
            <div
              className="w-full max-w-md aspect-square rounded-panel p-8 flex flex-col justify-between relative border border-rule-2 transition-colors duration-150 overflow-hidden"
              style={{ backgroundColor: currentTheme.bg, color: currentTheme.text }}
            >
              {/* Header Badge */}
              <div className="flex items-center justify-between z-10">
                <span 
                  className="text-xs font-semibold px-2.5 py-1 rounded-keycap font-mono"
                  style={{ backgroundColor: currentTheme.accent, color: '#FFFFFF' }}
                >
                  {currentSlide.tag || 'Insight'}
                </span>
                <span className="text-xs font-mono tabular-nums" style={{ color: currentTheme.muted }}>
                  {currentSlideIndex + 1 < 10 ? `0${currentSlideIndex + 1}` : currentSlideIndex + 1} / {slides.length < 10 ? `0${slides.length}` : slides.length}
                </span>
              </div>

              {/* Center Content */}
              <div className="space-y-4 my-auto z-10">
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-tight">
                  {currentSlide.headline}
                </h2>
                <p 
                  className="text-sm leading-relaxed whitespace-pre-line"
                  style={{ color: currentTheme.muted }}
                >
                  {currentSlide.body}
                </p>
              </div>

              {/* Footer */}
              <div 
                className="flex items-center justify-between pt-4 border-t text-[11px] font-mono z-10"
                style={{ borderColor: 'rgba(255,255,255,0.1)', color: currentTheme.muted }}
              >
                <span>Reflow Engine</span>
                <span className="inline-flex items-center gap-1">
                  <span>Swipe</span>
                  <ChevronRight className="w-3 h-3" />
                </span>
              </div>
            </div>
          ) : (
            <div className="text-xs text-muted">No slides in this deck. Add a slide to begin.</div>
          )}
        </div>

        {/* Right Column (3 cols): Properties Inspector & Live Editor */}
        <div className="lg:col-span-3 bg-paper border border-rule rounded-panel p-5 space-y-5">
          <div className="flex items-center gap-1 bg-paper-2 p-1 rounded-card border border-rule">
            <button
              type="button"
              onClick={() => setActiveInspectorTab('text')}
              className={`flex-1 py-1.5 rounded-control text-xs font-semibold text-center transition-colors duration-150 ${
                activeInspectorTab === 'text' ? 'bg-paper-3 border border-rule-2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Text
            </button>
            <button
              type="button"
              onClick={() => setActiveInspectorTab('design')}
              className={`flex-1 py-1.5 rounded-control text-xs font-semibold text-center transition-colors duration-150 ${
                activeInspectorTab === 'design' ? 'bg-paper-3 border border-rule-2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              Templates
            </button>
          </div>

          {activeInspectorTab === 'text' && currentSlide ? (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted block mb-1">Slide Headline</label>
                <input
                  type="text"
                  value={currentSlide.headline}
                  onChange={(e) => {
                    const val = e.target.value;
                    const copy = [...slides];
                    copy[currentSlideIndex].headline = val;
                    setActiveCarousel({ ...activeCarousel!, slides: copy });
                  }}
                  onBlur={(e) => handleSaveSlideChanges('headline', e.target.value)}
                  className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted block mb-1">Slide Body</label>
                <textarea
                  rows={5}
                  value={currentSlide.body}
                  onChange={(e) => {
                    const val = e.target.value;
                    const copy = [...slides];
                    copy[currentSlideIndex].body = val;
                    setActiveCarousel({ ...activeCarousel!, slides: copy });
                  }}
                  onBlur={(e) => handleSaveSlideChanges('body', e.target.value)}
                  className="w-full bg-paper-2 border border-rule rounded-control p-3 text-xs text-ink focus:outline-none focus:border-accent leading-relaxed"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-muted block mb-1">Category Tag / Pill</label>
                <input
                  type="text"
                  value={currentSlide.tag || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    const copy = [...slides];
                    copy[currentSlideIndex].tag = val;
                    setActiveCarousel({ ...activeCarousel!, slides: copy });
                  }}
                  onBlur={(e) => handleSaveSlideChanges('tag', e.target.value)}
                  className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-xs text-ink focus:outline-none focus:border-accent"
                />
              </div>

              <div className="pt-2 text-[11px] text-muted font-mono flex items-center gap-1">
                <Save className="w-3.5 h-3.5 text-success" />
                <span>{isSaving ? "Saving..." : "Auto-saved to database"}</span>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className="text-xs font-medium text-muted block mb-2">Design Templates</label>
                <div className="space-y-2">
                  {Object.entries(TEMPLATE_STYLES).map(([key, style]) => {
                    const isCurrent = currentTemplateKey === key;
                    return (
                      <button
                        type="button"
                        key={key}
                        onClick={() => handleChangeTemplate(key)}
                        className={`w-full p-3 rounded-card border text-left flex items-center justify-between transition-colors duration-150 ${
                          isCurrent
                            ? 'border-accent-border bg-accent-soft'
                            : 'border-rule bg-paper-2 hover:border-rule-2'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div 
                            className="w-5 h-5 rounded-keycap border border-rule-2"
                            style={{ backgroundColor: style.bg }}
                          />
                          <div>
                            <span className="text-xs font-semibold text-ink block">{style.name}</span>
                            <span className="text-[10px] text-muted font-mono tabular-nums">1080 x 1080 px</span>
                          </div>
                        </div>
                        {isCurrent && <CheckCircle2 className="w-4 h-4 text-accent" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI Carousel Generation Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 rounded-panel max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wand2 className="w-4 h-4 text-accent" />
                <h3 className="text-base font-bold text-ink">AI Carousel Planner</h3>
              </div>
              <button type="button" onClick={() => setIsAiModalOpen(false)} className="p-1 text-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5">
              <div>
                <label className="text-xs font-medium text-ink-2 block mb-1">Source Content Asset (Optional)</label>
                <select
                  value={selectedContentId}
                  onChange={(e) => setSelectedContentId(e.target.value)}
                  className="w-full bg-paper-2 border border-rule rounded-card p-2.5 text-xs text-ink focus:outline-none focus:border-accent"
                >
                  <option value="">None (Use prompt below)</option>
                  {contentList.map((c) => (
                    <option key={c.id} value={c.id}>
                      [{c.content_type}] {c.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-ink-2 block mb-1">Custom Instructions / Topic</label>
                <textarea
                  rows={3}
                  value={customPrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                  placeholder="e.g. Focus on practical backend architecture tradeoffs and scaling takeaways"
                  className="w-full bg-paper-2 border border-rule rounded-card p-3 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-accent"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-ink-2 block mb-1">Slide Count</label>
                  <select
                    value={targetSlideCount}
                    onChange={(e) => setTargetSlideCount(Number(e.target.value))}
                    className="w-full bg-paper-2 border border-rule rounded-card p-2 text-xs text-ink focus:outline-none focus:border-accent"
                  >
                    {[4, 5, 6, 7, 8, 10, 12].map(n => (
                      <option key={n} value={n}>{n} Slides</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-ink-2 block mb-1">Template Style</label>
                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value)}
                    className="w-full bg-paper-2 border border-rule rounded-card p-2 text-xs text-ink focus:outline-none focus:border-accent"
                  >
                    {Object.entries(TEMPLATE_STYLES).map(([k, s]) => (
                      <option key={k} value={k}>{s.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule">
              <button
                type="button"
                onClick={() => setIsAiModalOpen(false)}
                className="px-4 py-2 rounded-control text-xs font-medium text-muted hover:text-ink transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGenerateAI}
                disabled={isGenerating}
                className="flex items-center gap-1.5 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold disabled:opacity-50 transition-colors duration-150"
              >
                {isGenerating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>{isGenerating ? "Planning..." : "Generate Deck"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export & Download Modal */}
      {exportModalOpen && activeCarousel && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 rounded-panel max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-success" />
                <h3 className="text-base font-bold text-ink">Carousel Exports Ready</h3>
              </div>
              <button type="button" onClick={() => setExportModalOpen(false)} className="p-1 text-muted hover:text-ink">
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-ink-2">
              The carousel has been rendered into high-resolution 1080x1080 PNG slides and compiled into a single multi-page PDF document.
            </p>

            <div className="space-y-2.5 pt-2">
              {activeCarousel.exports?.map((exp) => (
                <div key={exp.id} className="p-3 bg-paper-2 rounded-card border border-rule flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <FileText className={`w-5 h-5 ${exp.format === 'PDF' ? 'text-error' : 'text-info'}`} />
                    <div>
                      <span className="text-xs font-semibold text-ink block tabular-nums">
                        {exp.format === 'PDF' ? `Multi-Page Document (${activeCarousel.slides.length} Slides)` : 'High-Res Slide PNG'}
                      </span>
                      <span className="text-[10px] text-muted font-mono tabular-nums">
                        {exp.format} • {(exp.file_size / 1024).toFixed(1)} KB
                      </span>
                    </div>
                  </div>
                  <a
                    href={api.getExportDownloadUrl(activeCarousel.id, exp.id)}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="flex items-center gap-1 px-3 py-1.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download</span>
                  </a>
                </div>
              ))}
            </div>

            <div className="flex justify-end pt-3 border-t border-rule">
              <button
                type="button"
                onClick={() => setExportModalOpen(false)}
                className="px-4 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 hover:text-ink text-xs font-medium transition-colors duration-150"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CarouselStudioPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-muted">Loading Carousel Studio...</div>}>
      <CarouselEditor />
    </Suspense>
  );
}
