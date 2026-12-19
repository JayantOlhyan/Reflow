"use client";

import React, { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { 
  Sparkles, 
  Play, 
  Copy, 
  CheckCheck, 
  RefreshCw,
  Info,
  Layers,
  FileText,
  Clock,
  Send,
  RotateCcw,
  Tag,
  ChevronDown,
  ChevronUp,
  Quote,
  CheckCircle2,
  Film,
  Download,
  Trash2,
  Sliders,
  Scissors,
  ExternalLink,
  Type,
  Subtitles,
  Sparkle,
  UploadCloud,
  Globe,
  AlertTriangle,
  X,
  Lock,
  Share2,
  ChevronRight,
  Radio,
  Music,
  Volume2,
  Palette
} from 'lucide-react';
import { YoutubeIcon, InstagramIcon, TiktokIcon, LinkedinIcon, XIcon, FacebookIcon } from '@/components/ui/SocialIcons';
import { 
  ContentItem, 
  ContentVariant, 
  Transcript, 
  ContentBrief, 
  GeneratedContent, 
  ClipItem, 
  CaptionCue, 
  ClipCaptionsData,
  PlatformConnectionItem,
  PublicationItem
} from '@/types';
import { api } from '@/lib/api';

function RepurposeContent() {
  const searchParams = useSearchParams();
  const contentId = searchParams.get('id');

  const [content, setContent] = useState<ContentItem | null>(null);
  const [transcript, setTranscript] = useState<Transcript | null>(null);
  const [brief, setBrief] = useState<ContentBrief | null>(null);
  const [generatedList, setGeneratedList] = useState<GeneratedContent[]>([]);
  const [clipsList, setClipsList] = useState<ClipItem[]>([]);
  const [connections, setConnections] = useState<PlatformConnectionItem[]>([]);
  const [publications, setPublications] = useState<PublicationItem[]>([]);
  
  const [mainStudioTab, setMainStudioTab] = useState<'copy' | 'clips' | 'audiogram'>('copy');
  const [selectedFormat, setSelectedFormat] = useState('9:16');
  const [activeOutputTab, setActiveOutputTab] = useState('linkedin');

  // Audiogram Studio State
  const [audiogramAspect, setAudiogramAspect] = useState<'9:16' | '1:1' | '16:9'>('9:16');
  const [audiogramWaveform, setAudiogramWaveform] = useState<'BARS' | 'LINE'>('BARS');
  const [audiogramWaveColor, setAudiogramWaveColor] = useState<string>('#6366F1');
  const [audiogramBgColor, setAudiogramBgColor] = useState<string>('#0F172A');
  const [audiogramDuration, setAudiogramDuration] = useState<number>(30);
  const [isGeneratingAudiogram, setIsGeneratingAudiogram] = useState<boolean>(false);
  const [generatedAudiogramUrl, setGeneratedAudiogramUrl] = useState<string | null>(null);
  const [audiogramHistory, setAudiogramHistory] = useState<Array<{ id: string; url: string; aspect: string; size: number }>>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [isDiscoveringClips, setIsDiscoveringClips] = useState(false);
  const [generatingClipId, setGeneratingClipId] = useState<string | null>(null);
  const [isRenderingCaptions, setIsRenderingCaptions] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [isTranscriptExpanded, setIsTranscriptExpanded] = useState(false);

  // Selected Clip Candidate State
  const [selectedClip, setSelectedClip] = useState<ClipItem | null>(null);
  const [editedStartTime, setEditedStartTime] = useState<number>(0);
  const [editedEndTime, setEditedEndTime] = useState<number>(30);
  const [selectedClipRatio, setSelectedClipRatio] = useState<string>('9:16');
  
  // Phase 6 Captions & Subtitles State
  const [captionsData, setCaptionsData] = useState<ClipCaptionsData | null>(null);
  const [selectedCaptionStyle, setSelectedCaptionStyle] = useState<string>('BOLD_PUNCH');
  const [captionsEnabled, setCaptionsEnabled] = useState<boolean>(true);
  const [highlightKeywordsInput, setHighlightKeywordsInput] = useState<string>('');
  const [activeCaptionCue, setActiveCaptionCue] = useState<CaptionCue | null>(null);
  const [currentPlaybackTime, setCurrentPlaybackTime] = useState<number>(0);
  
  // Phase 7 & 8 Multi-Platform Publishing Flow State
  const [isPublishModalOpen, setIsPublishModalOpen] = useState(false);
  const [targetPublishClip, setTargetPublishClip] = useState<ClipItem | null>(null);
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['youtube']);
  const [activeModalPlatform, setActiveModalPlatform] = useState<string>('youtube');
  const [platformMetaMap, setPlatformMetaMap] = useState<Record<string, { connectionId: string; title: string; description: string; tags: string; privacy: 'PRIVATE' | 'UNLISTED' | 'PUBLIC' }>>({});
  const [isPublishing, setIsPublishing] = useState<boolean>(false);
  const [publishFeedback, setPublishFeedback] = useState<string | null>(null);
  const [retryingPubId, setRetryingPubId] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (contentId) {
      loadAllData(contentId);
    }
  }, [contentId]);

  const loadAllData = async (id: string) => {
    try {
      const c = await api.getContent(id);
      setContent(c);

      // Load Transcript
      try {
        const t = await api.getTranscript(id);
        setTranscript(t);
      } catch {}

      // Load Brief
      try {
        const b = await api.getContentBrief(id);
        setBrief(b);
      } catch {}

      // Load Generated Outputs
      try {
        const g = await api.getGeneratedContent(id);
        setGeneratedList(g);
      } catch {}

      // Load Clips
      try {
        const cl = await api.getContentClips(id);
        setClipsList(cl.items);
        if (cl.items.length > 0 && !selectedClip) {
          handleSelectClip(cl.items[0]);
        }
      } catch {}

      // Load Connections
      try {
        const conns = await api.getPlatformConnections();
        setConnections(conns.items || []);
      } catch {}

      // Load Publications
      try {
        const pubs = await api.getPublications(id);
        setPublications(pubs.items || []);
      } catch {}

    } catch (e) {
      console.warn("Failed to load content data:", e);
    }
  };

  const loadPublications = async (id: string) => {
    try {
      const pubs = await api.getPublications(id);
      setPublications(pubs.items || []);
    } catch {}
  };

  const loadClipCaptions = async (clipId: string) => {
    try {
      const cap = await api.getClipCaptions(clipId);
      setCaptionsData(cap);
      setSelectedCaptionStyle(cap.caption_style || 'BOLD_PUNCH');
      setCaptionsEnabled(cap.caption_enabled);
      setHighlightKeywordsInput((cap.highlight_keywords || []).join(', '));
    } catch (e) {
      console.warn("Failed to load clip captions:", e);
    }
  };

  const formats = [
    { id: '16:9', label: 'Landscape (16:9)', variantType: 'LANDSCAPE_16_9' },
    { id: '9:16', label: 'Vertical (9:16)', variantType: 'VERTICAL_9_16' },
    { id: '1:1', label: 'Square (1:1)', variantType: 'SQUARE_1_1' },
    { id: '4:5', label: 'Portrait (4:5)', variantType: 'PORTRAIT_4_5' },
  ];

  const matchedVariant = content?.variants?.find(v => v.variant_type === formats.find(f => f.id === selectedFormat)?.variantType);
  const primaryAsset = content?.assets && content.assets[0];
  const activeMediaUrl = matchedVariant
    ? api.getVariantUrl(content!.id, matchedVariant.id)
    : (primaryAsset ? api.getAssetUrl(content!.id, primaryAsset.id) : null);

  const activeGenItem = generatedList.find(g => g.platform.toLowerCase() === activeOutputTab.toLowerCase());
  const activePayload = activeGenItem?.payload || {};

  const handleGenerateAll = async () => {
    if (!contentId) return;
    setIsGenerating(true);
    setActionFeedback(null);
    try {
      await api.triggerAiGeneration(contentId, ["LINKEDIN", "INSTAGRAM", "X", "YOUTUBE"]);
      setActionFeedback("AI Content Intelligence generation queued! Polling for synthesized outputs...");
      setTimeout(() => loadAllData(contentId), 2000);
    } catch (e: any) {
      setActionFeedback(`Generation failed: ${e.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDiscoverClips = async () => {
    if (!contentId) return;
    setIsDiscoveringClips(true);
    setActionFeedback(null);
    try {
      await api.discoverClips(contentId, { force_refresh: true });
      setActionFeedback("AI moment discovery in progress! Extracting viral hooks...");
      setTimeout(async () => {
        const res = await api.getContentClips(contentId);
        setClipsList(res.items);
        if (res.items.length > 0) {
          handleSelectClip(res.items[0]);
        }
        setIsDiscoveringClips(false);
      }, 3000);
    } catch (e: any) {
      setActionFeedback(`Clip discovery failed: ${e.message}`);
      setIsDiscoveringClips(false);
    }
  };

  const handleGenerateAudiogram = async () => {
    if (!contentId) return;
    setIsGeneratingAudiogram(true);
    setActionFeedback("Synthesizing dynamic audiogram via local FFmpeg waveform engine...");
    try {
      const res = await api.generateAudiogram(contentId, {
        aspect_ratio: audiogramAspect,
        waveform_style: audiogramWaveform,
        waveform_color: audiogramWaveColor,
        background_color: audiogramBgColor,
        duration: audiogramDuration > 0 ? audiogramDuration : undefined
      });
      setGeneratedAudiogramUrl(res.url);
      setAudiogramHistory(prev => [
        { id: res.asset_id, url: res.url, aspect: res.aspect_ratio, size: res.file_size },
        ...prev
      ]);
      setActionFeedback(`Audiogram synthesized successfully (${res.aspect_ratio}, ${(res.file_size / (1024 * 1024)).toFixed(2)} MB)!`);
      if (contentId) {
        api.getContent(contentId).then(c => setContent(c)).catch(() => {});
      }
    } catch (e: any) {
      setActionFeedback(`Audiogram generation failed: ${e.message || String(e)}`);
    } finally {
      setIsGeneratingAudiogram(false);
    }
  };

  const handleSelectClip = (clip: ClipItem) => {
    setSelectedClip(clip);
    setEditedStartTime(clip.start_time);
    setEditedEndTime(clip.end_time);
    loadClipCaptions(clip.id);

    // Jump preview video to clip start time
    if (videoRef.current) {
      videoRef.current.currentTime = clip.start_time;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    setCurrentPlaybackTime(t);

    if (mainStudioTab === 'clips' && selectedClip && captionsEnabled && captionsData?.cues) {
      const relTime = t - selectedClip.start_time;
      const matchedCue = captionsData.cues.find(
        (c) => relTime >= c.start_time && relTime <= c.end_time
      );
      setActiveCaptionCue(matchedCue || null);
    } else {
      setActiveCaptionCue(null);
    }
  };

  const handleUpdateClipTiming = async () => {
    if (!selectedClip) return;
    try {
      const updated = await api.updateClip(selectedClip.id, {
        start_time: editedStartTime,
        end_time: editedEndTime
      });
      setSelectedClip(updated);
      setClipsList(prev => prev.map(c => c.id === updated.id ? updated : c));
      setActionFeedback("Clip interval updated.");
      loadClipCaptions(updated.id);
    } catch (e: any) {
      setActionFeedback(`Failed to update clip: ${e.message}`);
    }
  };

  const handleGenerateSingleClip = async (clipId: string, burnCaptions: boolean = false) => {
    setGeneratingClipId(clipId);
    setActionFeedback(null);
    try {
      const keywords = highlightKeywordsInput.split(',').map(k => k.trim()).filter(Boolean);
      await api.generateClip(clipId, { 
        aspect_ratios: [selectedClipRatio], 
        include_thumbnail: true,
        burn_captions: burnCaptions,
        caption_style: selectedCaptionStyle,
        highlight_keywords: keywords
      });
      setActionFeedback(`Clip transcoding enqueued (${selectedClipRatio}${burnCaptions ? ' with Burned Captions' : ''})!`);
      setTimeout(async () => {
        if (contentId) await loadAllData(contentId);
        setGeneratingClipId(null);
      }, 3500);
    } catch (e: any) {
      setActionFeedback(`Clip generation failed: ${e.message}`);
      setGeneratingClipId(null);
    }
  };

  const handleUpdateCaptionSettings = async () => {
    if (!selectedClip) return;
    const keywords = highlightKeywordsInput.split(',').map(k => k.trim()).filter(Boolean);
    try {
      const updated = await api.updateClipCaptions(selectedClip.id, {
        caption_style: selectedCaptionStyle,
        caption_enabled: captionsEnabled,
        highlight_keywords: keywords
      });
      setCaptionsData(updated);
      setActionFeedback("Caption styling preferences saved.");
    } catch (e: any) {
      setActionFeedback(`Failed to update caption settings: ${e.message}`);
    }
  };

  const handleRenderCaptions = async () => {
    if (!selectedClip) return;
    setIsRenderingCaptions(true);
    setActionFeedback(null);
    const keywords = highlightKeywordsInput.split(',').map(k => k.trim()).filter(Boolean);
    try {
      await api.renderClipCaptions(selectedClip.id, [selectedClipRatio], selectedCaptionStyle, keywords);
      setActionFeedback(`Caption burning job queued (${selectedCaptionStyle})! Rendering styled overlay cards...`);
      setTimeout(async () => {
        if (contentId) await loadAllData(contentId);
        setIsRenderingCaptions(false);
      }, 3500);
    } catch (e: any) {
      setActionFeedback(`Caption render failed: ${e.message}`);
      setIsRenderingCaptions(false);
    }
  };

  const handleDeleteClip = async (clipId: string) => {
    try {
      await api.deleteClip(clipId);
      setClipsList(prev => prev.filter(c => c.id !== clipId));
      if (selectedClip?.id === clipId) setSelectedClip(null);
      setActionFeedback("Clip deleted.");
    } catch (e: any) {
      setActionFeedback(`Delete failed: ${e.message}`);
    }
  };

  const handleRegeneratePlatform = async (platform: string) => {
    if (!contentId) return;
    setIsRegenerating(true);
    try {
      await api.regeneratePlatform(contentId, platform);
      await loadAllData(contentId);
      setActionFeedback(`Regenerated latest ${platform} output.`);
    } catch (e: any) {
      setActionFeedback(`Regeneration error: ${e.message}`);
    } finally {
      setIsRegenerating(false);
    }
  };

  const handleOpenPublishModal = (clip?: ClipItem) => {
    const target = clip || selectedClip;
    setTargetPublishClip(target || null);
    
    const initialPlatforms = ['youtube', 'instagram', 'linkedin', 'x', 'facebook', 'tiktok'];
    const newMap: Record<string, { connectionId: string; title: string; description: string; tags: string; privacy: 'PRIVATE' | 'UNLISTED' | 'PUBLIC' }> = {};

    initialPlatforms.forEach(p => {
      const conn = connections.find(c => c.platform.toLowerCase() === p && c.status === 'CONNECTED');
      const aiGen = generatedList.find(g => g.platform.toLowerCase() === p);
      let payload: any = {};
      if (aiGen && aiGen.payload) {
        payload = typeof aiGen.payload === 'string' ? JSON.parse(aiGen.payload) : aiGen.payload;
      }

      const defaultTitle = target?.title || content?.title || "Reflow Video";
      const defaultDesc = payload.caption || payload.hook || target?.hook || brief?.summary || "Created with Reflow.";
      const defaultTags = (payload.hashtags && payload.hashtags.length > 0) 
        ? payload.hashtags.join(', ')
        : (brief?.topics?.join(', ') || 'reflow, ai');

      newMap[p] = {
        connectionId: conn ? conn.id : '',
        title: defaultTitle,
        description: defaultDesc,
        tags: defaultTags,
        privacy: 'PRIVATE'
      };
    });

    setPlatformMetaMap(newMap);
    setSelectedPlatforms(['youtube']);
    setActiveModalPlatform('youtube');
    setPublishFeedback(null);
    setIsPublishModalOpen(true);
  };

  const handleConfirmPublish = async () => {
    if (!contentId || selectedPlatforms.length === 0) return;

    // Validate that each selected platform has a connected account
    const destinations = [];
    for (const p of selectedPlatforms) {
      const meta = platformMetaMap[p];
      if (!meta || !meta.connectionId) {
        setPublishFeedback(`No connected account selected for ${p.toUpperCase()}. Connect in Connections page or deselect.`);
        return;
      }
      if (!meta.title.trim() && p === 'youtube') {
        setPublishFeedback(`Title is required for YouTube.`);
        return;
      }
      destinations.push({
        platform_connection_id: meta.connectionId,
        title: meta.title.trim(),
        description: meta.description.trim(),
        privacy: meta.privacy,
        tags: meta.tags.split(',').map(t => t.trim()).filter(Boolean)
      });
    }

    setIsPublishing(true);
    setPublishFeedback(null);

    // Pick target variant
    let variantId = undefined;
    if (targetPublishClip) {
      const varItem = targetPublishClip.variants?.find(v => v.has_captions && v.variant_type.includes("9_16")) 
        || targetPublishClip.variants?.find(v => v.variant_type.includes("9_16"))
        || targetPublishClip.variants?.[0];
      variantId = varItem?.id;
    } else if (matchedVariant) {
      variantId = matchedVariant.id;
    }

    try {
      const res = await api.createBatchPublications({
        content_id: contentId,
        variant_id: variantId,
        destinations: destinations
      });

      setActionFeedback(`Batch publishing queued across ${res.queued_count} platform destination(s)!`);
      setIsPublishModalOpen(false);
      await loadPublications(contentId);

      // Start periodic status polling
      const pollInterval = setInterval(async () => {
        if (contentId) {
          const pRes = await api.getPublications(contentId);
          setPublications(pRes.items || []);
          const stillActive = pRes.items.some(p => p.status === 'QUEUED' || p.status === 'UPLOADING' || p.status === 'PUBLISHING');
          if (!stillActive) {
            clearInterval(pollInterval);
          }
        }
      }, 3000);

    } catch (err: any) {
      setPublishFeedback(`Batch publishing error: ${err.message}`);
    } finally {
      setIsPublishing(false);
    }
  };

  const handleRetryPublication = async (pubId: string) => {
    try {
      setRetryingPubId(pubId);
      await api.retryPublication(pubId);
      setActionFeedback("Retrying publication...");
      if (contentId) await loadPublications(contentId);
    } catch (err: any) {
      setActionFeedback(`Retry failed: ${err.message}`);
    } finally {
      setRetryingPubId(null);
    }
  };

  const handleCopy = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2000);
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Caption Styling Visualizer for Live Preview Overlay
  const getCaptionOverlayClass = (style: string) => {
    switch (style) {
      case 'BOLD_PUNCH':
        return 'bg-black/85 border border-warning-border text-warning font-black tracking-wide text-sm sm:text-base px-4 py-2 rounded-card';
      case 'CLEAN_SUBTITLE':
        return 'bg-paper/90 border border-accent-border text-ink font-bold text-xs sm:text-sm px-4 py-1.5 rounded-control';
      case 'KINETIC_HIGHLIGHT':
        return 'bg-canvas/90 border border-info-border text-ink font-black text-sm sm:text-base px-4 py-2 rounded-card';
      case 'MINIMAL_WHITE':
        return 'bg-black/60 border border-rule-2 text-ink font-medium text-xs sm:text-sm px-3 py-1 rounded-keycap';
      default:
        return 'bg-black/80 text-warning font-bold px-3 py-1.5 rounded-control';
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Step-by-Step Creation Wizard Indicator */}
      <div className="bg-paper border border-rule rounded-panel p-4 flex items-center justify-between overflow-x-auto text-xs font-semibold tabular-nums">
        <div className={`flex items-center gap-2 ${content ? 'text-success' : 'text-accent'}`}>
          <CheckCircle2 className="w-4 h-4" />
          <span>1. Select Source ({content ? content.title : 'None Selected'})</span>
        </div>
        <ChevronRight className="w-4 h-4 text-muted" />
        <div className={`flex items-center gap-2 ${mainStudioTab ? 'text-success' : 'text-muted'}`}>
          <CheckCircle2 className="w-4 h-4" />
          <span>2. Choose Format ({mainStudioTab === 'copy' ? 'Platform Copy' : 'Vertical Clips'})</span>
        </div>
        <ChevronRight className="w-4 h-4 text-muted" />
        <div className={`flex items-center gap-2 ${brief ? 'text-success' : 'text-muted'}`}>
          {brief ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
          <span>3. Review AI Suggestions ({clipsList.length} Candidates)</span>
        </div>
        <ChevronRight className="w-4 h-4 text-muted" />
        <div className="flex items-center gap-2 text-accent">
          <Send className="w-4 h-4" />
          <span>4. Render & Schedule</span>
        </div>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-medium text-ink tracking-[-0.02em] whitespace-nowrap">Repurpose Studio</h1>
            <span className="text-xs bg-accent-soft text-accent px-2 py-0.5 rounded-control border border-accent-border font-mono tabular-nums whitespace-nowrap shrink-0">
              v1.0 Ready
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">
            {content ? `Reflowing: "${content.title}"` : 'Select an asset from the Content Library to repurpose'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Main Studio Mode Toggle */}
          <div className="bg-paper-2 border border-rule p-1 rounded-card flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMainStudioTab('copy')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold transition-colors duration-150 ${
                mainStudioTab === 'copy' ? 'bg-paper-3 border border-rule-2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              <span>Native Copy</span>
            </button>
            <button
              type="button"
              onClick={() => setMainStudioTab('clips')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold transition-colors duration-150 ${
                mainStudioTab === 'clips' ? 'bg-paper-3 border border-rule-2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Clips & Captions</span>
            </button>
            <button
              type="button"
              onClick={() => setMainStudioTab('audiogram')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-control text-xs font-semibold transition-colors duration-150 ${
                mainStudioTab === 'audiogram' ? 'bg-paper-3 border border-rule-2 text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              <span>Audiogram Studio</span>
            </button>
          </div>

          {/* Publish Action Button */}
          <button
            type="button"
            onClick={() => handleOpenPublishModal()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule-2 text-ink text-xs font-semibold transition-colors duration-150"
          >
            <UploadCloud className="w-4 h-4 text-accent" />
            <span>Publish to Social</span>
          </button>

          {mainStudioTab === 'audiogram' ? (
            <button
              type="button"
              onClick={handleGenerateAudiogram}
              disabled={isGeneratingAudiogram || !contentId}
              className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
            >
              <Music className={`w-3.5 h-3.5 ${isGeneratingAudiogram ? 'animate-spin' : ''}`} />
              <span>{isGeneratingAudiogram ? "Rendering Waveforms..." : "Synthesize Audiogram"}</span>
            </button>
          ) : mainStudioTab === 'copy' ? (
            <button
              type="button"
              onClick={handleGenerateAll}
              disabled={isGenerating || !contentId}
              className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
            >
              <Sparkles className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span>{isGenerating ? "Synthesizing AI Intelligence..." : "Synthesize AI Intelligence"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDiscoverClips}
              disabled={isDiscoveringClips || !contentId}
              className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
            >
              <Scissors className={`w-3.5 h-3.5 ${isDiscoveringClips ? 'animate-spin' : ''}`} />
              <span>{isDiscoveringClips ? "Discovering Moments..." : "Discover AI Clips"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Feedback Banner */}
      {actionFeedback && (
        <div className="p-3 bg-accent-soft border border-accent-border rounded-card flex items-center justify-between text-xs text-ink">
          <div className="flex items-center gap-2">
            <Info className="w-4 h-4 text-accent" />
            <span>{actionFeedback}</span>
          </div>
          <button type="button" onClick={() => setActionFeedback(null)} className="text-muted hover:text-ink">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* Left Column (5 cols): Media Player, Live Preview, & Timing Controls */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-accent" />
                <span className="text-xs font-semibold text-ink">
                  {mainStudioTab === 'audiogram'
                    ? 'Audiogram Synthesis Canvas'
                    : mainStudioTab === 'clips'
                    ? 'Clip Timing & Live Captions'
                    : 'Original Media Canvas'}
                </span>
              </div>
              <span className="text-xs text-muted font-mono tabular-nums">
                {mainStudioTab === 'audiogram' ? audiogramAspect : mainStudioTab === 'clips' ? selectedClipRatio : selectedFormat}
              </span>
            </div>

            {/* Audiogram Dynamic Preview Canvas OR Video Player */}
            {mainStudioTab === 'audiogram' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between pb-1">
                  <span className="text-[11px] font-medium text-muted">
                    {generatedAudiogramUrl ? "Synthesized Audiogram Video" : "Live Visual Waveform Canvas"}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {generatedAudiogramUrl && (
                      <button
                        type="button"
                        onClick={() => setGeneratedAudiogramUrl(null)}
                        className="text-[10px] text-accent hover:text-ink underline font-mono"
                      >
                        Reset Canvas
                      </button>
                    )}
                    <span className="text-[10px] bg-accent-soft text-accent font-mono px-2 py-0.5 rounded-keycap tabular-nums">
                      {audiogramAspect} • {audiogramWaveform}
                    </span>
                  </div>
                </div>

                {generatedAudiogramUrl ? (
                  <div className={`relative rounded-card overflow-hidden border border-rule bg-black ${
                    audiogramAspect === '9:16' ? 'aspect-[9/16] max-w-[270px] mx-auto' :
                    audiogramAspect === '1:1' ? 'aspect-square max-w-[320px] mx-auto' :
                    'aspect-video w-full'
                  }`}>
                    <video src={generatedAudiogramUrl} controls autoPlay loop className="w-full h-full object-contain" />
                  </div>
                ) : (
                  <div
                    style={{ backgroundColor: audiogramBgColor }}
                    className={`relative rounded-panel overflow-hidden border border-rule-2 p-6 flex flex-col justify-between transition-colors duration-150 select-none ${
                      audiogramAspect === '9:16' ? 'aspect-[9/16] max-w-[270px] mx-auto min-h-[380px]' :
                      audiogramAspect === '1:1' ? 'aspect-square max-w-[320px] mx-auto min-h-[320px]' :
                      'aspect-video w-full min-h-[220px]'
                    }`}
                  >
                    {/* Top Header Card */}
                    <div className="space-y-1 z-10">
                      <div className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-accent" />
                        <span className="text-[10px] font-medium text-white/80">Reflow Studio Highlight</span>
                      </div>
                      <h4 className="text-xs font-bold text-white line-clamp-2 leading-snug">
                        {content?.title || "Episode Highlight & Core Takeaways"}
                      </h4>
                    </div>

                    {/* Center Simulated Waveform */}
                    <div className="my-auto py-4 flex flex-col items-center justify-center space-y-2 z-10">
                      {audiogramWaveform === 'BARS' ? (
                        <div className="flex items-end justify-center gap-1 h-14 w-full px-2">
                          {[40, 75, 55, 90, 60, 100, 45, 80, 65, 95, 50, 70, 85, 40, 90, 60, 75].map((h, i) => (
                            <div
                              key={i}
                              style={{
                                height: `${h}%`,
                                backgroundColor: audiogramWaveColor
                              }}
                              className="w-1.5 rounded-full transition-colors duration-150"
                            />
                          ))}
                        </div>
                      ) : (
                        <div className="w-full flex items-center justify-center h-14">
                          <svg className="w-full h-12 overflow-visible" viewBox="0 0 200 40">
                            <path
                              d="M0,20 Q25,5 50,20 T100,20 T150,20 T200,20"
                              fill="none"
                              stroke={audiogramWaveColor}
                              strokeWidth="3.5"
                              strokeLinecap="round"
                            />
                          </svg>
                        </div>
                      )}
                      <span className="text-[10px] font-mono text-white/70 tabular-nums">
                        {audiogramDuration}s Audio Window
                      </span>
                    </div>

                    {/* Bottom Audio Progress Bar */}
                    <div className="space-y-1.5 z-10">
                      <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
                        <div style={{ backgroundColor: audiogramWaveColor }} className="h-full w-2/3 rounded-full" />
                      </div>
                      <div className="flex justify-between text-[9px] font-mono text-white/60 tabular-nums">
                        <span>00:00</span>
                        <span>00:{audiogramDuration < 10 ? `0${audiogramDuration}` : audiogramDuration}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* Video Container with Synchronized Live Caption Overlay */
              <div className="relative aspect-video rounded-card bg-black overflow-hidden border border-rule flex items-center justify-center group">
                {activeMediaUrl ? (
                  <video
                    ref={videoRef}
                    src={activeMediaUrl}
                    controls
                    onTimeUpdate={handleTimeUpdate}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center p-6 space-y-2">
                    <Play className="w-8 h-8 text-muted mx-auto" />
                    <p className="text-xs text-muted">No media available to preview</p>
                  </div>
                )}

                {/* Synchronized Real-time Subtitle Overlay on Video */}
                {mainStudioTab === 'clips' && activeCaptionCue && (
                  <div className="absolute inset-x-0 bottom-12 flex justify-center px-4 pointer-events-none z-20">
                    <div className={getCaptionOverlayClass(selectedCaptionStyle)}>
                      <span>{activeCaptionCue.text}</span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Mode Specific Controls */}
            {mainStudioTab === 'clips' && selectedClip && (
              <div className="space-y-4 pt-1">
                {/* 1. Timing Fine-Tuning Slider Controls */}
                <div className="bg-paper-2 border border-rule rounded-card p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-ink">
                    <span className="flex items-center gap-1.5">
                      <Sliders className="w-3.5 h-3.5 text-accent" />
                      <span>Timeline Fine-Tuning</span>
                    </span>
                    <span className="font-mono text-accent tabular-nums">
                      Duration: {(editedEndTime - editedStartTime).toFixed(1)}s
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="text-[10px] text-muted block mb-1 font-mono">Start (sec)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={editedStartTime}
                        onChange={(e) => setEditedStartTime(parseFloat(e.target.value) || 0)}
                        className="w-full bg-paper border border-rule rounded-control px-2.5 py-1 text-ink font-mono tabular-nums focus:outline-none focus:border-accent"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-muted block mb-1 font-mono">End (sec)</label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        value={editedEndTime}
                        onChange={(e) => setEditedEndTime(parseFloat(e.target.value) || 0)}
                        className="w-full bg-paper border border-rule rounded-control px-2.5 py-1 text-ink font-mono tabular-nums focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={handleUpdateClipTiming}
                      className="px-3 py-1 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule text-ink text-xs font-semibold transition-colors duration-150"
                    >
                      Save Timing
                    </button>

                    <div className="flex items-center gap-2">
                      <select
                        value={selectedClipRatio}
                        onChange={(e) => setSelectedClipRatio(e.target.value)}
                        className="bg-paper border border-rule text-ink-2 text-xs rounded-control px-2 py-1.5 font-mono focus:outline-none focus:border-accent"
                      >
                        <option value="9:16">9:16 (Vertical Reel)</option>
                        <option value="1:1">1:1 (Square)</option>
                        <option value="4:5">4:5 (Portrait)</option>
                        <option value="16:9">16:9 (Landscape)</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => handleGenerateSingleClip(selectedClip.id, false)}
                        disabled={generatingClipId === selectedClip.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                      >
                        {generatingClipId === selectedClip.id ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Film className="w-3.5 h-3.5" />}
                        <span>Clean Clip</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* 2. Captions & Subtitles Styling Studio */}
                <div className="bg-paper-2 border border-rule rounded-card p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                      <Subtitles className="w-3.5 h-3.5 text-warning" />
                      <span>Captions & Subtitle Styling</span>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <span className="text-[11px] text-muted">Live Overlay</span>
                      <input
                        type="checkbox"
                        checked={captionsEnabled}
                        onChange={(e) => setCaptionsEnabled(e.target.checked)}
                        className="rounded border-rule-2 bg-paper text-accent focus:ring-0"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'BOLD_PUNCH', name: 'Bold Punch', desc: 'Viral Yellow/Dark', color: 'text-warning border-warning-border bg-warning-soft' },
                      { id: 'CLEAN_SUBTITLE', name: 'Clean Subtitle', desc: 'Minimal Slate', color: 'text-accent border-accent-border bg-accent-soft' },
                      { id: 'KINETIC_HIGHLIGHT', name: 'Kinetic', desc: 'Neon Cyan Highlights', color: 'text-info border-info-border bg-info-soft' },
                      { id: 'MINIMAL_WHITE', name: 'Minimal White', desc: 'Translucent Subtitle', color: 'text-ink border-rule-2 bg-paper-3' },
                    ].map((style) => (
                      <button
                        type="button"
                        key={style.id}
                        onClick={() => setSelectedCaptionStyle(style.id)}
                        className={`p-2.5 rounded-control border text-left transition-colors duration-150 ${
                          selectedCaptionStyle === style.id
                            ? style.color
                            : 'bg-paper border-rule text-muted hover:text-ink'
                        }`}
                      >
                        <div className="text-xs font-bold">{style.name}</div>
                        <div className="text-[10px] opacity-75">{style.desc}</div>
                      </button>
                    ))}
                  </div>

                  <div>
                    <label className="text-[10px] text-muted font-mono block mb-1">
                      Keyword Highlights (comma separated)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="e.g. content, repurposing, growth, AI"
                        value={highlightKeywordsInput}
                        onChange={(e) => setHighlightKeywordsInput(e.target.value)}
                        className="w-full bg-paper border border-rule rounded-control px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:outline-none focus:border-accent font-mono"
                      />
                      <button
                        type="button"
                        onClick={handleUpdateCaptionSettings}
                        className="px-3 py-1.5 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule text-ink text-xs font-semibold flex-shrink-0 transition-colors duration-150"
                      >
                        Apply
                      </button>
                    </div>
                  </div>

                  {/* Caption Action Buttons */}
                  <div className="flex items-center justify-between pt-1 border-t border-rule text-[11px]">
                    <div className="flex items-center gap-2">
                      <a
                        href={api.getClipSrtUrl(selectedClip.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-keycap bg-paper hover:bg-paper-3 text-ink-2 border border-rule font-mono flex items-center gap-1 transition-colors duration-150"
                      >
                        <Download className="w-3 h-3 text-muted" />
                        <span>.SRT</span>
                      </a>
                      <a
                        href={api.getClipVttUrl(selectedClip.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded-keycap bg-paper hover:bg-paper-3 text-ink-2 border border-rule font-mono flex items-center gap-1 transition-colors duration-150"
                      >
                        <Download className="w-3 h-3 text-muted" />
                        <span>.VTT</span>
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={handleRenderCaptions}
                      disabled={isRenderingCaptions}
                      className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                    >
                      {isRenderingCaptions ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkle className="w-3.5 h-3.5" />}
                      <span>{isRenderingCaptions ? "Burning..." : "Burn Captions MP4"}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Format Pickers for Copy mode */}
            {mainStudioTab === 'copy' && (
              <div className="grid grid-cols-2 gap-2 pt-1">
                {formats.map((fmt) => {
                  const hasVar = content?.variants?.some(v => v.variant_type === fmt.variantType);
                  return (
                    <button
                      type="button"
                      key={fmt.id}
                      onClick={() => setSelectedFormat(fmt.id)}
                      className={`px-3 py-2 rounded-card text-xs font-semibold border transition-colors duration-150 text-center flex flex-col items-center gap-0.5 ${
                        selectedFormat === fmt.id
                          ? 'bg-paper-3 border-accent-border text-ink'
                          : 'bg-paper-2 border-rule text-muted hover:text-ink'
                      }`}
                    >
                      <span>{fmt.label}</span>
                      <span className={`text-[10px] ${hasVar ? 'text-success' : 'text-muted'}`}>
                        {hasVar ? 'Ready' : 'Auto-Crop'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Collapsible Transcript Section */}
          <div className="bg-paper border border-rule rounded-panel p-5 space-y-3">
            <button
              type="button"
              onClick={() => setIsTranscriptExpanded(!isTranscriptExpanded)}
              className="w-full flex items-center justify-between text-left"
            >
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-accent" />
                <span className="text-xs font-semibold text-ink">Source Transcript</span>
                {transcript && (
                  <span className="text-[10px] bg-accent-soft text-accent px-2 py-0.5 rounded-keycap font-mono tabular-nums">
                    {transcript.segments.length} segments
                  </span>
                )}
              </div>
              {isTranscriptExpanded ? <ChevronUp className="w-4 h-4 text-muted" /> : <ChevronDown className="w-4 h-4 text-muted" />}
            </button>

            {isTranscriptExpanded && (
              <div className="pt-2 max-h-72 overflow-y-auto space-y-2 font-mono text-[11px] pr-1">
                {transcript?.segments?.length ? (
                  transcript.segments.map((seg) => (
                    <div 
                      key={seg.sequence} 
                      onClick={() => {
                        if (videoRef.current) {
                          videoRef.current.currentTime = seg.start_time;
                          videoRef.current.play().catch(() => {});
                        }
                      }}
                      className="p-2 rounded-control bg-paper-2 hover:bg-paper-3 cursor-pointer transition-colors duration-150 border border-rule flex gap-2"
                    >
                      <span className="text-accent font-semibold flex-shrink-0 tabular-nums">
                        [{formatSeconds(seg.start_time)} - {formatSeconds(seg.end_time)}]
                      </span>
                      <span className="text-ink-2">{seg.text}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-muted italic">No timestamped transcript generated yet.</p>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right Column (7 cols): Mode Dependent UI & Publishing History */}
        <div className="lg:col-span-7 space-y-5">
          {mainStudioTab === 'audiogram' ? (
            /* Audiogram Synthesis & Customization Studio */
            <div className="space-y-4">
              <div className="bg-paper border border-rule rounded-panel p-5 space-y-5">
                {/* Header */}
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <div className="flex items-center gap-2">
                    <Radio className="w-4 h-4 text-accent" />
                    <span className="text-xs font-semibold text-ink">
                      Audiogram Style Studio
                    </span>
                  </div>
                  <span className="text-[10px] bg-accent-soft text-accent border border-accent-border px-2 py-0.5 rounded-keycap font-mono">
                    Local FFmpeg Engine
                  </span>
                </div>

                {/* Preset Templates Quick-Select */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-muted block">
                    1. Choose Preset Template
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        id: 'vert_reels',
                        title: 'Vertical Reels',
                        subtitle: 'TikTok, Reels, Shorts',
                        aspect: '9:16' as const,
                        waveform: 'BARS' as const,
                        waveColor: '#EC4899',
                        bgColor: '#0F172A',
                        duration: 30
                      },
                      {
                        id: 'sq_feed',
                        title: 'Square Feed',
                        subtitle: 'Instagram, LinkedIn',
                        aspect: '1:1' as const,
                        waveform: 'LINE' as const,
                        waveColor: '#10B981',
                        bgColor: '#18181B',
                        duration: 60
                      },
                      {
                        id: 'land_yt',
                        title: 'YouTube Widescreen',
                        subtitle: 'Desktop & Community',
                        aspect: '16:9' as const,
                        waveform: 'BARS' as const,
                        waveColor: '#6366F1',
                        bgColor: '#09090B',
                        duration: 60
                      }
                    ].map((tpl) => {
                      const isSelected =
                        audiogramAspect === tpl.aspect &&
                        audiogramWaveform === tpl.waveform &&
                        audiogramWaveColor === tpl.waveColor;
                      return (
                        <button
                          type="button"
                          key={tpl.id}
                          onClick={() => {
                            setAudiogramAspect(tpl.aspect);
                            setAudiogramWaveform(tpl.waveform);
                            setAudiogramWaveColor(tpl.waveColor);
                            setAudiogramBgColor(tpl.bgColor);
                            setAudiogramDuration(tpl.duration);
                          }}
                          className={`p-3 rounded-card border text-left transition-colors duration-150 space-y-1 ${
                            isSelected
                              ? 'bg-paper-3 border-accent-border'
                              : 'bg-paper-2 border-rule hover:border-rule-2'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-ink">{tpl.title}</span>
                            <span className="text-[10px] font-mono text-accent bg-accent-soft px-1.5 py-0.5 rounded-keycap tabular-nums">
                              {tpl.aspect}
                            </span>
                          </div>
                          <p className="text-[10px] text-muted">{tpl.subtitle}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Aspect Ratio Selector */}
                <div className="space-y-2">
                  <span className="text-xs font-medium text-muted block">
                    2. Aspect Ratio
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: '9:16' as const, label: '9:16 Vertical (Stories/Reels)' },
                      { id: '1:1' as const, label: '1:1 Square (Feed)' },
                      { id: '16:9' as const, label: '16:9 Landscape (YouTube)' }
                    ].map((ratio) => (
                      <button
                        type="button"
                        key={ratio.id}
                        onClick={() => setAudiogramAspect(ratio.id)}
                        className={`py-2 px-3 rounded-card text-xs font-semibold border transition-colors duration-150 text-center tabular-nums ${
                          audiogramAspect === ratio.id
                            ? 'bg-paper-3 border-accent-border text-ink'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        {ratio.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Waveform Style & Duration */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-muted block">
                      3. Waveform Style
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setAudiogramWaveform('BARS')}
                        className={`py-2 px-3 rounded-card text-xs font-semibold border transition-colors duration-150 ${
                          audiogramWaveform === 'BARS'
                            ? 'bg-paper-3 border-accent-border text-ink'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        Equalizer Bars
                      </button>
                      <button
                        type="button"
                        onClick={() => setAudiogramWaveform('LINE')}
                        className={`py-2 px-3 rounded-card text-xs font-semibold border transition-colors duration-150 ${
                          audiogramWaveform === 'LINE'
                            ? 'bg-paper-3 border-accent-border text-ink'
                            : 'bg-paper-2 border-rule text-muted hover:text-ink'
                        }`}
                      >
                        Oscilloscope Wave
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-muted">
                        4. Clip Duration
                      </span>
                      <span className="text-xs font-mono text-accent font-bold tabular-nums">
                        {audiogramDuration}s
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="range"
                        min="10"
                        max="120"
                        step="5"
                        value={audiogramDuration}
                        onChange={(e) => setAudiogramDuration(parseInt(e.target.value))}
                        className="w-full accent-accent bg-paper-2 h-1.5 rounded-lg cursor-pointer"
                      />
                    </div>
                  </div>
                </div>

                {/* Color Customization */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <span className="text-xs font-medium text-muted block">
                      5. Waveform Accent Color
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { hex: '#EC4899', label: 'Rose' },
                        { hex: '#6366F1', label: 'Indigo' },
                        { hex: '#10B981', label: 'Emerald' },
                        { hex: '#F59E0B', label: 'Amber' },
                        { hex: '#3B82F6', label: 'Blue' },
                        { hex: '#8B5CF6', label: 'Purple' }
                      ].map((c) => (
                        <button
                          type="button"
                          key={c.hex}
                          onClick={() => setAudiogramWaveColor(c.hex)}
                          style={{ backgroundColor: c.hex }}
                          className={`w-6 h-6 rounded-full border-2 transition-transform duration-150 ${
                            audiogramWaveColor === c.hex
                              ? 'border-ink scale-110'
                              : 'border-transparent hover:scale-105'
                          }`}
                          title={c.label}
                        />
                      ))}
                      <input
                        type="text"
                        value={audiogramWaveColor}
                        onChange={(e) => setAudiogramWaveColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-paper-2 border border-rule rounded-keycap text-[11px] font-mono text-ink text-center ml-auto"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <span className="text-xs font-medium text-muted block">
                      6. Canvas Background
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {[
                        { hex: '#0F172A', label: 'Slate Dark' },
                        { hex: '#09090B', label: 'Midnight' },
                        { hex: '#18181B', label: 'Zinc' },
                        { hex: '#1E1B4B', label: 'Deep Indigo' }
                      ].map((c) => (
                        <button
                          type="button"
                          key={c.hex}
                          onClick={() => setAudiogramBgColor(c.hex)}
                          style={{ backgroundColor: c.hex }}
                          className={`w-6 h-6 rounded-full border-2 transition-transform duration-150 ${
                            audiogramBgColor === c.hex
                              ? 'border-ink scale-110'
                              : 'border-rule-2 hover:scale-105'
                          }`}
                          title={c.label}
                        />
                      ))}
                      <input
                        type="text"
                        value={audiogramBgColor}
                        onChange={(e) => setAudiogramBgColor(e.target.value)}
                        className="w-20 px-2 py-1 bg-paper-2 border border-rule rounded-keycap text-[11px] font-mono text-ink text-center ml-auto"
                      />
                    </div>
                  </div>
                </div>

                {/* Synthesis Trigger Button */}
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={handleGenerateAudiogram}
                    disabled={isGeneratingAudiogram || !contentId}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                  >
                    {isGeneratingAudiogram ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Synthesizing Audiogram (Rendering via FFmpeg)...</span>
                      </>
                    ) : (
                      <>
                        <Music className="w-4 h-4" />
                        <span className="tabular-nums">Synthesize Audiogram MP4 ({audiogramAspect})</span>
                      </>
                    )}
                  </button>
                  <p className="text-[10px] text-muted text-center mt-2 font-mono">
                    Safe local processing: bounded to 2 CPU threads • No external cloud dependencies
                  </p>
                </div>
              </div>

              {/* Rendered Audiograms History Card */}
              {audiogramHistory.length > 0 && (
                <div className="bg-paper border border-rule rounded-panel p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink tabular-nums">
                      Rendered Audiograms ({audiogramHistory.length})
                    </span>
                    <span className="text-[10px] text-success font-mono">Ready for Dispatch</span>
                  </div>

                  <div className="space-y-2">
                    {audiogramHistory.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        className="p-3 bg-paper-2 border border-rule rounded-card flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-control bg-accent-soft border border-accent-border flex items-center justify-center text-accent">
                            <Music className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-semibold text-ink block tabular-nums">
                              Audiogram ({item.aspect})
                            </span>
                            <span className="text-[10px] text-muted font-mono tabular-nums">
                              {(item.size / (1024 * 1024)).toFixed(2)} MB • MP4 Video
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setGeneratedAudiogramUrl(item.url)}
                            className="px-2.5 py-1 rounded-keycap bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 hover:text-ink text-xs font-medium transition-colors duration-150"
                          >
                            Preview
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center gap-1 px-2.5 py-1 rounded-keycap bg-accent-soft hover:bg-accent/20 text-accent border border-accent-border text-xs font-semibold transition-colors duration-150"
                          >
                            <Download className="w-3 h-3" />
                            <span>Download</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleOpenPublishModal()}
                            className="flex items-center gap-1 px-3 py-1 rounded-keycap bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                          >
                            <UploadCloud className="w-3 h-3" />
                            <span>Publish</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : mainStudioTab === 'clips' ? (
            /* Clips & Captions Mode */
            <div className="space-y-4">
              <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Film className="w-4 h-4 text-accent" />
                    <span className="text-xs font-semibold text-ink">Discovered Clip Candidates</span>
                  </div>
                  <span className="text-xs text-muted tabular-nums">
                    {clipsList.length} moments found
                  </span>
                </div>

                {clipsList.length === 0 ? (
                  <div className="text-center py-12 px-4 border border-dashed border-rule-2 rounded-card space-y-3 bg-paper-2">
                    <Sparkles className="w-8 h-8 text-accent mx-auto" />
                    <p className="text-sm font-semibold text-ink">No clip candidates discovered yet</p>
                    <p className="text-xs text-muted max-w-sm mx-auto">
                      Click &quot;Discover AI Clips&quot; to analyze transcript timestamps and extract high-value short-form hooks.
                    </p>
                    <button
                      type="button"
                      onClick={handleDiscoverClips}
                      disabled={isDiscoveringClips}
                      className="px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                    >
                      Discover AI Clips Now
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {clipsList.map((clip) => {
                      const isSelected = selectedClip?.id === clip.id;
                      const cleanVariant = clip.variants?.find(v => !v.has_captions && (v.variant_type.includes("9_16") || v.variant_type === "MASTER"));
                      const captionedVariant = clip.variants?.find(v => v.has_captions && v.variant_type.includes("9_16")) || clip.variants?.find(v => v.has_captions);

                      return (
                        <div
                          key={clip.id}
                          onClick={() => handleSelectClip(clip)}
                          className={`p-4 rounded-card border transition-colors duration-150 cursor-pointer space-y-2.5 ${
                            isSelected
                              ? 'bg-paper-3 border-accent-border'
                              : 'bg-paper-2 border-rule hover:border-rule-2'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-ink tracking-tight">{clip.title}</span>
                                <span className={`text-[10px] px-2 py-0.5 rounded-keycap font-mono font-semibold ${
                                  clip.status === 'READY' ? 'bg-success-soft text-success' :
                                  clip.status === 'PROCESSING' ? 'bg-warning-soft text-warning' :
                                  'bg-accent-soft text-accent'
                                }`}>
                                  {clip.status}
                                </span>
                                {clip.quality_score && (
                                  <span className="text-[10px] bg-accent-soft text-accent px-2 py-0.5 rounded-keycap font-mono tabular-nums">
                                    Score: {clip.quality_score}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-ink-2 italic">&ldquo;{clip.hook}&rdquo;</p>
                            </div>

                            <div className="flex items-center gap-2 flex-shrink-0">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleOpenPublishModal(clip);
                                }}
                                className="px-2.5 py-1 rounded-keycap bg-paper hover:bg-paper-3 text-ink border border-rule-2 text-xs font-semibold flex items-center gap-1 transition-colors duration-150"
                              >
                                <UploadCloud className="w-3 h-3 text-accent" />
                                <span>Publish</span>
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteClip(clip.id);
                                }}
                                className="p-1 rounded-keycap text-muted hover:text-error hover:bg-error-soft transition-colors duration-150"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between text-[11px] font-mono text-muted pt-1 border-t border-rule">
                            <span className="tabular-nums">
                              [{formatSeconds(clip.start_time)} - {formatSeconds(clip.end_time)}] ({(clip.end_time - clip.start_time).toFixed(1)}s)
                            </span>

                            {/* Dual Download Buttons */}
                            {clip.status === 'READY' && (
                              <div className="flex items-center gap-2">
                                {captionedVariant && (
                                  <a
                                    href={api.getClipVariantUrl(clip.id, captionedVariant.id)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex items-center gap-1 text-xs text-warning hover:text-ink font-semibold bg-warning-soft px-2.5 py-1 rounded-keycap border border-warning-border transition-colors duration-150"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Captioned MP4</span>
                                  </a>
                                )}
                                {cleanVariant && (
                                  <a
                                    href={api.getClipVariantUrl(clip.id, cleanVariant.id)}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="flex items-center gap-1 text-xs text-success hover:text-ink font-semibold bg-success-soft px-2.5 py-1 rounded-keycap border border-success-border transition-colors duration-150"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Clean MP4</span>
                                  </a>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Native Copy Mode */
            <>
              {brief && (
                <div className="bg-paper border border-rule rounded-panel p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-ink font-semibold text-xs">
                      <Quote className="w-4 h-4 text-accent" />
                      <span>Executive Content Brief</span>
                    </div>
                    <span className="text-[10px] text-muted font-mono">Phase 3 AI Analysis</span>
                  </div>

                  <p className="text-xs text-ink-2 leading-relaxed italic bg-paper-2 p-3.5 rounded-card border border-rule">
                    &ldquo;{brief.summary}&rdquo;
                  </p>

                  <div className="grid grid-cols-2 gap-4 pt-1 text-xs">
                    <div>
                      <span className="text-xs font-medium text-muted block mb-1.5">Key Insights</span>
                      <ul className="space-y-1">
                        {brief.key_points.map((pt, idx) => (
                          <li key={idx} className="flex items-start gap-1.5 text-ink-2 text-[11px]">
                            <span className="text-accent">•</span>
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-muted block mb-1.5">Themes & Topics</span>
                      <div className="flex flex-wrap gap-1.5">
                        {brief.topics.map((t, idx) => (
                          <span key={idx} className="text-[10px] bg-accent-soft text-accent px-2 py-0.5 rounded-keycap border border-accent-border font-medium">
                            #{t}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Native Platform Copy Cards */}
              <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-rule pb-3">
                  <div className="flex items-center gap-1 bg-paper-2 p-1 rounded-card border border-rule">
                    {[
                      { id: 'linkedin', label: 'LinkedIn', icon: LinkedinIcon },
                      { id: 'instagram', label: 'Instagram', icon: InstagramIcon },
                      { id: 'x', label: 'X (Twitter)', icon: XIcon },
                      { id: 'youtube', label: 'YouTube', icon: YoutubeIcon }
                    ].map((tab) => {
                      const Icon = tab.icon;
                      const hasData = generatedList.some(g => g.platform.toLowerCase() === tab.id);
                      return (
                        <button
                          type="button"
                          key={tab.id}
                          onClick={() => setActiveOutputTab(tab.id)}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-control text-xs font-medium whitespace-nowrap transition-colors duration-150 ${
                            activeOutputTab === tab.id
                              ? 'bg-paper-3 border border-rule-2 text-ink'
                              : 'text-muted hover:text-ink'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{tab.label}</span>
                          {hasData && <span className="w-1.5 h-1.5 rounded-full bg-success" />}
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRegeneratePlatform(activeOutputTab)}
                    disabled={isRegenerating}
                    className="flex items-center gap-1.5 text-xs text-muted hover:text-ink px-2.5 py-1.5 rounded-control bg-paper-2 border border-rule transition-colors duration-150 disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin text-accent' : ''}`} />
                    <span>Regenerate</span>
                  </button>
                </div>

                {activeGenItem ? (
                  <div className="space-y-4">
                    {activePayload.hook && (
                      <div className="space-y-1">
                        <span className="text-xs font-medium text-accent">Hook / Angle</span>
                        <div className="p-3 bg-paper-2 rounded-card border border-rule text-xs text-ink font-semibold leading-relaxed">
                          {activePayload.hook}
                        </div>
                      </div>
                    )}

                    {activePayload.caption && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-muted">Post Caption</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(activePayload.caption, 'caption')}
                            className="flex items-center gap-1 text-[11px] text-accent hover:text-ink transition-colors duration-150"
                          >
                            {copiedKey === 'caption' ? <CheckCheck className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedKey === 'caption' ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                        <div className="p-3.5 bg-paper-2 rounded-card border border-rule text-xs text-ink-2 whitespace-pre-wrap leading-relaxed">
                          {activePayload.caption}
                        </div>
                      </div>
                    )}

                    {activePayload.hashtags && activePayload.hashtags.length > 0 && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-medium text-muted">Optimized Hashtags</span>
                        <div className="flex flex-wrap gap-1.5">
                          {activePayload.hashtags.map((h: string, idx: number) => (
                            <span key={idx} className="text-xs bg-accent-soft text-accent px-2 py-0.5 rounded-control border border-accent-border font-mono">
                              #{h}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-center py-12 border border-dashed border-rule-2 rounded-card space-y-3 bg-paper-2">
                    <Sparkles className="w-8 h-8 text-accent mx-auto opacity-60" />
                    <p className="text-xs text-muted">No content generated for {activeOutputTab.toUpperCase()} yet.</p>
                    <button
                      type="button"
                      onClick={() => handleRegeneratePlatform(activeOutputTab)}
                      disabled={isRegenerating}
                      className="px-3.5 py-1.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150"
                    >
                      Generate for {activeOutputTab.toUpperCase()}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {/* Phase 7: Real Publication History Section */}
          <div className="bg-paper border border-rule rounded-panel p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-ink font-semibold text-xs">
                <Globe className="w-4 h-4 text-success" />
                <span>Publication History</span>
              </div>
              <span className="text-xs text-muted tabular-nums">{publications.length} records</span>
            </div>

            {publications.length === 0 ? (
              <div className="text-center py-6 border border-dashed border-rule-2 rounded-card text-xs text-muted">
                No publications sent to external platforms yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {publications.map((pub) => (
                  <div key={pub.id} className="p-3.5 rounded-card bg-paper-2 border border-rule flex items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-ink truncate max-w-[240px]">{pub.title}</span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-keycap font-semibold ${
                          pub.status === 'PUBLISHED' ? 'bg-success-soft text-success' :
                          pub.status === 'UPLOADING' || pub.status === 'QUEUED' ? 'bg-warning-soft text-warning' :
                          'bg-error-soft text-error'
                        }`}>
                          {pub.status}
                        </span>
                        <span className="text-[10px] text-muted font-mono">
                          {pub.platform} • {pub.privacy}
                        </span>
                      </div>
                      {pub.error_message && (
                        <p className="text-[11px] text-error font-mono">{pub.error_message}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 flex-shrink-0">
                      {pub.status === 'PUBLISHED' && pub.external_url && (
                        <a
                          href={pub.external_url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 px-3 py-1 rounded-control bg-error-soft hover:bg-error/20 text-error border border-error-border font-semibold transition-colors duration-150"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>View on YouTube</span>
                        </a>
                      )}

                      {pub.status === 'FAILED' && (
                        <button
                          type="button"
                          onClick={() => handleRetryPublication(pub.id)}
                          disabled={retryingPubId === pub.id}
                          className="flex items-center gap-1 px-2.5 py-1 rounded-control bg-accent-soft hover:bg-accent/20 text-accent border border-accent-border font-semibold transition-colors duration-150"
                        >
                          <RefreshCw className={`w-3 h-3 ${retryingPubId === pub.id ? 'animate-spin' : ''}`} />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Phase 7 & 8: Real Multi-Platform Social Publication Studio Modal */}
      {isPublishModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 rounded-panel w-full max-w-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div className="flex items-center gap-2 text-ink font-bold text-base">
                <Share2 className="w-5 h-5 text-accent" />
                <span>Multi-Platform Publishing Studio</span>
              </div>
              <button type="button" onClick={() => setIsPublishModalOpen(false)} className="text-muted hover:text-ink transition-colors duration-150">
                <X className="w-5 h-5" />
              </button>
            </div>

            {publishFeedback && (
              <div className="p-3 bg-error-soft border border-error-border rounded-card text-xs text-error">
                {publishFeedback}
              </div>
            )}

            {/* Platform Multi-Select Grid */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-2 block">1. Select Target Social Destinations</label>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {[
                  { id: 'youtube', label: 'YouTube', icon: YoutubeIcon },
                  { id: 'instagram', label: 'Instagram', icon: InstagramIcon },
                  { id: 'linkedin', label: 'LinkedIn', icon: LinkedinIcon },
                  { id: 'x', label: 'X', icon: XIcon },
                  { id: 'facebook', label: 'Facebook', icon: FacebookIcon },
                  { id: 'tiktok', label: 'TikTok', icon: TiktokIcon }
                ].map((p) => {
                  const Icon = p.icon;
                  const connObj = connections.find(c => c.platform.toLowerCase() === p.id);
                  const isConnected = connObj?.status === 'CONNECTED';
                  const contentType = (content?.content_type || 'VIDEO').toUpperCase();
                  const isTextOnly = contentType === 'TEXT' && !targetPublishClip;
                  const supportsCurrentAsset = connObj
                    ? isTextOnly
                      ? connObj.capabilities.includes('text_post')
                      : connObj.capabilities.includes('video_upload') || connObj.capabilities.includes('image_upload')
                    : true;
                  const isPlaceholder = connObj?.implementation_status === 'placeholder';
                  const isDisabled = isPlaceholder || !supportsCurrentAsset;
                  const isSelected = selectedPlatforms.includes(p.id) && !isDisabled;

                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={isDisabled}
                      title={isDisabled ? `${p.label} does not support ${isTextOnly ? 'text' : 'video/media'} publishing yet.` : undefined}
                      onClick={() => {
                        if (isDisabled) return;
                        if (isSelected) {
                          if (selectedPlatforms.length > 1) {
                            setSelectedPlatforms(prev => prev.filter(x => x !== p.id));
                            if (activeModalPlatform === p.id) {
                              const remaining = selectedPlatforms.filter(x => x !== p.id);
                              setActiveModalPlatform(remaining[0] || 'youtube');
                            }
                          }
                        } else {
                          setSelectedPlatforms(prev => [...prev, p.id]);
                          setActiveModalPlatform(p.id);
                        }
                      }}
                      className={`p-2.5 rounded-card border flex flex-col items-center gap-1.5 transition-colors duration-150 text-xs font-semibold ${
                        isDisabled
                          ? 'bg-paper-2/40 border-rule text-muted cursor-not-allowed opacity-60'
                          : isSelected
                          ? 'bg-paper-3 border-accent-border text-ink'
                          : isConnected
                          ? 'bg-paper-2 border-rule text-ink-2 hover:border-rule-2'
                          : 'bg-paper-2/50 border-dashed border-rule text-muted'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span className="text-[11px]">{p.label}</span>
                      {isDisabled ? (
                        <span className="text-[9px] text-muted font-mono">Unsupported</span>
                      ) : isSelected ? (
                        <CheckCircle2 className="w-3 h-3 text-accent" />
                      ) : isConnected ? (
                        <span className="w-1.5 h-1.5 rounded-full bg-success" />
                      ) : (
                        <span className="text-[9px] text-warning font-mono">Setup</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Destination Specific Editors */}
            <div className="space-y-3 bg-paper-2 border border-rule rounded-card p-4">
              {/* Platform Editor Tabs */}
              <div className="flex items-center justify-between border-b border-rule pb-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-ink-2">2. Customize Metadata:</span>
                  <div className="flex items-center gap-1">
                    {selectedPlatforms.map(p => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setActiveModalPlatform(p)}
                        className={`px-2.5 py-1 rounded-control text-[11px] font-semibold capitalize transition-colors duration-150 ${
                          activeModalPlatform === p
                            ? 'bg-paper-3 border border-rule-2 text-ink'
                            : 'text-muted hover:text-ink bg-paper'
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <span className="text-[10px] text-success font-mono bg-success-soft px-2 py-0.5 rounded-keycap border border-success-border">
                  Pre-flight Verified
                </span>
              </div>

              {/* Active Platform Metadata Form */}
              {(() => {
                const p = activeModalPlatform;
                const meta = platformMetaMap[p] || { connectionId: '', title: '', description: '', tags: '', privacy: 'PRIVATE' };
                const matchingConns = connections.filter(c => c.platform.toLowerCase() === p && c.status === 'CONNECTED');

                return (
                  <div className="space-y-3 text-xs">
                    {/* Account Selector */}
                    <div>
                      <label className="text-muted font-medium block mb-1">Target Connected Account</label>
                      {matchingConns.length > 0 ? (
                        <select
                          value={meta.connectionId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlatformMetaMap(prev => ({
                              ...prev,
                              [p]: { ...meta, connectionId: val }
                            }));
                          }}
                          className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink focus:outline-none focus:border-accent font-medium"
                        >
                          {matchingConns.map((conn) => (
                            <option key={conn.id} value={conn.id}>
                              {conn.account_name} ({conn.handle || conn.name})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="p-2.5 bg-warning-soft border border-warning-border rounded-control flex items-center justify-between text-warning text-[11px]">
                          <span className="flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>No connected {p.toUpperCase()} account.</span>
                          </span>
                          <a href="/connections" className="underline font-bold text-ink hover:text-ink-2">
                            Connect in Settings
                          </a>
                        </div>
                      )}
                    </div>

                    {/* Title (for YouTube, LinkedIn, Facebook, TikTok) */}
                    {['youtube', 'linkedin', 'facebook', 'tiktok'].includes(p) && (
                      <div>
                        <div className="flex justify-between mb-1">
                          <label className="text-muted font-medium">Post Title / Hook</label>
                          <span className="text-[10px] text-muted font-mono tabular-nums">{meta.title.length}/100</span>
                        </div>
                        <input
                          type="text"
                          maxLength={100}
                          value={meta.title}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlatformMetaMap(prev => ({
                              ...prev,
                              [p]: { ...meta, title: val }
                            }));
                          }}
                          className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink placeholder:text-muted focus:outline-none focus:border-accent"
                          placeholder={`Enter title for ${p}...`}
                        />
                      </div>
                    )}

                    {/* Caption / Description / Text */}
                    <div>
                      <div className="flex justify-between mb-1">
                        <label className="text-muted font-medium">
                          {p === 'x' ? 'Tweet Text (max 280)' : p === 'instagram' ? 'Instagram Caption' : 'Description / Copy'}
                        </label>
                        <span className="text-[10px] text-muted font-mono tabular-nums">
                          {meta.description.length}/{p === 'x' ? '280' : p === 'instagram' ? '2200' : '5000'}
                        </span>
                      </div>
                      <textarea
                        rows={3}
                        maxLength={p === 'x' ? 280 : p === 'instagram' ? 2200 : 5000}
                        value={meta.description}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPlatformMetaMap(prev => ({
                            ...prev,
                            [p]: { ...meta, description: val }
                          }));
                        }}
                        className="w-full bg-paper border border-rule rounded-control p-2.5 text-ink placeholder:text-muted focus:outline-none focus:border-accent resize-none font-mono text-[11px]"
                        placeholder={`Customized ${p} caption & copy...`}
                      />
                    </div>

                    {/* Tags & Privacy */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-muted font-medium block mb-1">Hashtags / Tags</label>
                        <input
                          type="text"
                          value={meta.tags}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlatformMetaMap(prev => ({
                              ...prev,
                              [p]: { ...meta, tags: val }
                            }));
                          }}
                          className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink placeholder:text-muted focus:outline-none focus:border-accent font-mono text-[11px]"
                          placeholder="tag1, tag2"
                        />
                      </div>

                      <div>
                        <label className="text-muted font-medium block mb-1">Privacy Level</label>
                        <select
                          value={meta.privacy}
                          onChange={(e) => {
                            const val = e.target.value as any;
                            setPlatformMetaMap(prev => ({
                              ...prev,
                              [p]: { ...meta, privacy: val }
                            }));
                          }}
                          className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink focus:outline-none focus:border-accent font-semibold"
                        >
                          <option value="PRIVATE">Private / Self-Only</option>
                          <option value="UNLISTED">Unlisted</option>
                          <option value="PUBLIC">Public</option>
                        </select>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-rule">
              <span className="text-[11px] text-muted flex items-center gap-1">
                <Lock className="w-3 h-3 text-success" />
                <span>Zero Plaintext Token Storage</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsPublishModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 hover:text-ink text-xs font-semibold transition-colors duration-150"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleConfirmPublish}
                  disabled={isPublishing || selectedPlatforms.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50"
                >
                  {isPublishing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <UploadCloud className="w-3.5 h-3.5" />}
                  <span className="tabular-nums">{isPublishing ? "Dispatching Jobs..." : `Publish to ${selectedPlatforms.length} Platform(s)`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RepurposePage() {
  return (
    <Suspense fallback={<div className="p-8 text-xs text-muted font-mono">Loading Repurpose Studio...</div>}>
      <RepurposeContent />
    </Suspense>
  );
}
