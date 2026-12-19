"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Plus, 
  Clock, 
  Share2, 
  AlertCircle, 
  CheckCircle2, 
  RefreshCw, 
  ExternalLink, 
  X, 
  Film, 
  Trash2, 
  CalendarDays, 
  SlidersHorizontal,
  Lock,
  RotateCcw,
  ArrowRight
} from 'lucide-react';
import { 
  CalendarEventItem, 
  ContentItem, 
  PlatformConnectionItem, 
  PublicationItem 
} from '@/types';
import { api } from '@/lib/api';
import { 
  YoutubeIcon, 
  InstagramIcon, 
  TiktokIcon, 
  LinkedinIcon, 
  XIcon, 
  FacebookIcon 
} from '@/components/ui/SocialIcons';

const COMMON_TIMEZONES = [
  { value: 'UTC', label: 'UTC (Coordinated Universal Time)' },
  { value: 'Asia/Kolkata', label: 'Asia/Kolkata (IST, UTC+5:30)' },
  { value: 'America/New_York', label: 'America/New_York (EST/EDT, UTC-5/-4)' },
  { value: 'America/Los_Angeles', label: 'America/Los_Angeles (PST/PDT, UTC-8/-7)' },
  { value: 'America/Chicago', label: 'America/Chicago (CST/CDT, UTC-6/-5)' },
  { value: 'Europe/London', label: 'Europe/London (GMT/BST, UTC+0/+1)' },
  { value: 'Europe/Paris', label: 'Europe/Paris (CET/CEST, UTC+1/+2)' },
  { value: 'Asia/Tokyo', label: 'Asia/Tokyo (JST, UTC+9)' },
  { value: 'Asia/Dubai', label: 'Asia/Dubai (GST, UTC+4)' },
  { value: 'Australia/Sydney', label: 'Australia/Sydney (AEST/AEDT, UTC+10/+11)' }
];

export default function CalendarPage() {
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day'>('month');
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [selectedTimezone, setSelectedTimezone] = useState<string>('UTC');
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEventItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Detail / Reschedule Drawer State
  const [selectedEvent, setSelectedEvent] = useState<CalendarEventItem | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState<boolean>(false);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleTime, setRescheduleTime] = useState<string>('12:00');
  const [isRescheduling, setIsRescheduling] = useState<boolean>(false);
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Schedule Modal State
  const [isScheduleModalOpen, setIsScheduleModalOpen] = useState<boolean>(false);
  const [contents, setContents] = useState<ContentItem[]>([]);
  const [connections, setConnections] = useState<PlatformConnectionItem[]>([]);
  const [selectedContentId, setSelectedContentId] = useState<string>('');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(['youtube']);
  const [activeModalTab, setActiveModalTab] = useState<string>('youtube');
  const [scheduleDate, setScheduleDate] = useState<string>('');
  const [scheduleTime, setScheduleTime] = useState<string>('15:00');
  const [platformMetaMap, setPlatformMetaMap] = useState<Record<string, { connectionId: string; title: string; description: string; tags: string; privacy: 'PRIVATE' | 'UNLISTED' | 'PUBLIC' }>>({});
  const [isSubmittingSchedule, setIsSubmittingSchedule] = useState<boolean>(false);
  const [scheduleFeedback, setScheduleFeedback] = useState<string | null>(null);

  // Detect user timezone on mount
  useEffect(() => {
    try {
      const userTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (userTz) setSelectedTimezone(userTz);
    } catch {}

    // Pre-fill tomorrow as default schedule date
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    setScheduleDate(tomorrow.toISOString().split('T')[0]);
    setRescheduleDate(tomorrow.toISOString().split('T')[0]);
  }, []);

  // Compute view date range
  const dateRange = useMemo(() => {
    const start = new Date(currentDate);
    const end = new Date(currentDate);

    if (viewMode === 'month') {
      start.setDate(1);
      // Start from Monday of the week containing 1st
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);

      end.setMonth(currentDate.getMonth() + 1);
      end.setDate(0); // last day of month
      // Extend to end of the week (Sunday)
      const endDay = end.getDay();
      if (endDay !== 0) {
        end.setDate(end.getDate() + (7 - endDay));
      }
    } else if (viewMode === 'week') {
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      end.setDate(start.getDate() + 6);
    } else {
      // Day view
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    }

    return {
      startStr: start.toISOString().split('T')[0],
      endStr: end.toISOString().split('T')[0],
      displayMonth: currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })
    };
  }, [currentDate, viewMode]);

  // Load calendar events
  const loadCalendarEvents = async () => {
    try {
      setLoading(true);
      const res = await api.getCalendarEvents({
        start: dateRange.startStr,
        end: dateRange.endStr,
        timezone: selectedTimezone
      });
      setEvents(res.items || []);

      // Also load upcoming
      const now = new Date();
      const nextWeek = new Date();
      nextWeek.setDate(now.getDate() + 14);
      const upRes = await api.getCalendarEvents({
        start: now.toISOString().split('T')[0],
        end: nextWeek.toISOString().split('T')[0],
        timezone: selectedTimezone,
        status: 'SCHEDULED'
      });
      setUpcomingEvents(upRes.items || []);
    } catch (err: any) {
      setNotification({ type: 'error', message: 'Failed to load scheduled publications.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCalendarEvents();
  }, [dateRange, selectedTimezone]);

  // Load content and platform connections for modal
  const openScheduleModal = async () => {
    try {
      const [cntList, connList] = await Promise.all([
        api.getContentList(),
        api.getPlatformConnections()
      ]);
      setContents(cntList.items || []);
      setConnections(connList.items || []);

      if (cntList.items && cntList.items.length > 0) {
        const first = cntList.items[0];
        setSelectedContentId(first.id);
        if (first.variants && first.variants.length > 0) {
          setSelectedVariantId(first.variants[0].id);
        } else if (first.clips && first.clips.length > 0 && first.clips[0].variants && first.clips[0].variants.length > 0) {
          setSelectedVariantId(first.clips[0].variants[0].id);
        }
      }

      // Initialize platform map
      const initialPlatforms = ['youtube', 'instagram', 'linkedin', 'x', 'facebook', 'tiktok'];
      const newMap: Record<string, any> = {};
      initialPlatforms.forEach(p => {
        const conn = connList.items?.find((c: any) => c.platform.toLowerCase() === p && c.status === 'CONNECTED');
        newMap[p] = {
          connectionId: conn ? conn.id : '',
          title: 'Scheduled Social Post',
          description: 'Scheduled with Reflow automated calendar.',
          tags: 'reflow, schedule, viral',
          privacy: 'PRIVATE'
        };
      });

      setPlatformMetaMap(newMap);
      setSelectedPlatforms(['youtube']);
      setActiveModalTab('youtube');
      setScheduleFeedback(null);
      setIsScheduleModalOpen(true);
    } catch (err: any) {
      setNotification({ type: 'error', message: 'Failed to initialize scheduling modal.' });
    }
  };

  const handleConfirmSchedule = async () => {
    if (!selectedContentId || selectedPlatforms.length === 0) return;
    if (!scheduleDate || !scheduleTime) {
      setScheduleFeedback('Please specify both a target date and time.');
      return;
    }

    const isoLocal = `${scheduleDate}T${scheduleTime}:00`;
    const destinations = [];

    for (const p of selectedPlatforms) {
      const meta = platformMetaMap[p];
      if (!meta || !meta.connectionId) {
        setScheduleFeedback(`No connected account for ${p.toUpperCase()}. Select an account or deselect.`);
        return;
      }
      destinations.push({
        platform_connection_id: meta.connectionId,
        title: meta.title.trim(),
        description: meta.description.trim(),
        privacy: meta.privacy,
        tags: meta.tags.split(',').map((t: string) => t.trim()).filter(Boolean)
      });
    }

    setIsSubmittingSchedule(true);
    setScheduleFeedback(null);

    try {
      const res = await api.schedulePublications({
        content_id: selectedContentId,
        variant_id: selectedVariantId || undefined,
        scheduled_time: isoLocal,
        timezone: selectedTimezone,
        destinations: destinations
      });

      setNotification({
        type: 'success',
        message: `Successfully scheduled ${res.scheduled_count} publication(s) for ${scheduleDate} ${scheduleTime} (${selectedTimezone})!`
      });
      setIsScheduleModalOpen(false);
      await loadCalendarEvents();
    } catch (err: any) {
      setScheduleFeedback(`Scheduling failed: ${err.message}`);
    } finally {
      setIsSubmittingSchedule(false);
    }
  };

  const handleOpenDetail = (ev: CalendarEventItem) => {
    setSelectedEvent(ev);
    if (ev.scheduled_at_local) {
      const parts = ev.scheduled_at_local.split(' ');
      setRescheduleDate(parts[0] || '');
      setRescheduleTime(parts[1] ? parts[1].substring(0, 5) : '12:00');
    }
    setIsDetailOpen(true);
  };

  const handleReschedule = async () => {
    if (!selectedEvent) return;
    if (!rescheduleDate || !rescheduleTime) {
      alert('Please specify a new date and time.');
      return;
    }

    setIsRescheduling(true);
    try {
      const isoLocal = `${rescheduleDate}T${rescheduleTime}:00`;
      await api.reschedulePublication(selectedEvent.publication_id, {
        scheduled_time: isoLocal,
        timezone: selectedTimezone
      });
      setNotification({ type: 'success', message: 'Publication rescheduled successfully.' });
      setIsDetailOpen(false);
      await loadCalendarEvents();
    } catch (err: any) {
      alert(`Rescheduling failed: ${err.message}`);
    } finally {
      setIsRescheduling(false);
    }
  };

  const handleCancelPublication = async () => {
    if (!selectedEvent) return;
    if (!confirm('Are you sure you want to cancel this scheduled publication?')) return;

    setIsCancelling(true);
    try {
      await api.cancelPublication(selectedEvent.publication_id);
      setNotification({ type: 'success', message: 'Publication cancelled.' });
      setIsDetailOpen(false);
      await loadCalendarEvents();
    } catch (err: any) {
      alert(`Cancellation failed: ${err.message}`);
    } finally {
      setIsCancelling(false);
    }
  };

  const navigateDate = (dir: 'prev' | 'next' | 'today') => {
    const next = new Date(currentDate);
    if (dir === 'today') {
      setCurrentDate(new Date());
      return;
    }

    if (viewMode === 'month') {
      next.setMonth(next.getMonth() + (dir === 'next' ? 1 : -1));
    } else if (viewMode === 'week') {
      next.setDate(next.getDate() + (dir === 'next' ? 7 : -7));
    } else {
      next.setDate(next.getDate() + (dir === 'next' ? 1 : -1));
    }
    setCurrentDate(next);
  };

  const getPlatformIcon = (platform: string) => {
    switch (platform.toLowerCase()) {
      case 'youtube': return <YoutubeIcon className="w-4 h-4 text-error" />;
      case 'instagram': return <InstagramIcon className="w-4 h-4 text-accent" />;
      case 'linkedin': return <LinkedinIcon className="w-4 h-4 text-info" />;
      case 'x': return <XIcon className="w-3.5 h-3.5 text-ink-2" />;
      case 'facebook': return <FacebookIcon className="w-4 h-4 text-info" />;
      case 'tiktok': return <TiktokIcon className="w-4 h-4 text-info" />;
      default: return <Share2 className="w-4 h-4 text-muted" />;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SCHEDULED':
        return <span className="text-[10px] font-semibold text-warning bg-warning-soft px-2 py-0.5 rounded-keycap border border-warning-border">Scheduled</span>;
      case 'QUEUED':
        return <span className="text-[10px] font-semibold text-info bg-info-soft px-2 py-0.5 rounded-keycap border border-info-border">Queued</span>;
      case 'PUBLISHED':
        return <span className="text-[10px] font-semibold text-success bg-success-soft px-2 py-0.5 rounded-keycap border border-success-border">Published</span>;
      case 'FAILED':
        return <span className="text-[10px] font-semibold text-error bg-error-soft px-2 py-0.5 rounded-keycap border border-error-border">Failed</span>;
      case 'CANCELLED':
        return <span className="text-[10px] font-semibold text-muted bg-paper-2 px-2 py-0.5 rounded-keycap border border-rule">Cancelled</span>;
      default:
        return <span className="text-[10px] font-semibold text-muted bg-paper-2 px-2 py-0.5 rounded-keycap border border-rule">{status}</span>;
    }
  };

  // Generate day columns for Month & Week view
  const daysInGrid = useMemo(() => {
    const days = [];
    const current = new Date(dateRange.startStr);
    const end = new Date(dateRange.endStr);

    while (current <= end) {
      const dateKey = current.toISOString().split('T')[0];
      const isCurrentMonth = current.getMonth() === currentDate.getMonth();
      const isToday = dateKey === new Date().toISOString().split('T')[0];

      // Filter events on this day
      const dayEvents = events.filter(e => {
        const evDate = e.scheduled_at_local ? e.scheduled_at_local.split(' ')[0] : '';
        return evDate === dateKey;
      });

      days.push({
        date: new Date(current),
        dateKey,
        dayNum: current.getDate(),
        dayName: current.toLocaleString('default', { weekday: 'short' }),
        isCurrentMonth,
        isToday,
        events: dayEvents
      });

      current.setDate(current.getDate() + 1);
    }
    return days;
  }, [dateRange, events, currentDate]);

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold font-display text-ink tracking-tight flex items-center gap-2.5">
            <CalendarDays className="w-6 h-6 text-accent" />
            <span>Content Scheduler & Calendar</span>
          </h1>
          <p className="text-xs text-muted mt-0.5">
            Real server-side scheduling engine. Publications persist in PostgreSQL and dispatch through Redis background workers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Timezone Selector */}
          <div className="flex items-center gap-1.5 bg-paper border border-rule px-3 py-1.5 rounded-control text-xs text-ink-2">
            <Clock className="w-3.5 h-3.5 text-accent" />
            <select
              value={selectedTimezone}
              onChange={(e) => setSelectedTimezone(e.target.value)}
              className="bg-transparent text-ink font-medium focus:outline-none cursor-pointer"
            >
              {COMMON_TIMEZONES.map(tz => (
                <option key={tz.value} value={tz.value} className="bg-paper text-ink">
                  {tz.label}
                </option>
              ))}
            </select>
          </div>

          {/* Schedule Post CTA */}
          <button
            type="button"
            onClick={openScheduleModal}
            className="flex items-center gap-2 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Post</span>
          </button>
        </div>
      </div>

      {/* Notification */}
      {notification && (
        <div className={`p-4 rounded-card flex items-center justify-between border ${
          notification.type === 'success' ? 'bg-success-soft border-success-border text-success' : 'bg-error-soft border-error-border text-error'
        }`}>
          <div className="flex items-center gap-2 text-xs">
            {notification.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            <span>{notification.message}</span>
          </div>
          <button type="button" onClick={() => setNotification(null)} className="text-xs hover:underline opacity-80">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Calendar View Container */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Calendar Grid (3 Columns) */}
        <div className="lg:col-span-3 bg-paper border border-rule rounded-panel overflow-hidden flex flex-col">
          {/* Calendar Toolbar */}
          <div className="p-4 border-b border-rule flex flex-wrap items-center justify-between gap-3 bg-paper-2">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-semibold text-ink">
                {dateRange.displayMonth}
              </h2>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => navigateDate('prev')}
                  className="p-1.5 rounded-control bg-paper hover:bg-paper-3 text-muted hover:text-ink border border-rule transition-colors duration-150"
                  title="Previous"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateDate('today')}
                  className="px-2.5 py-1 text-xs font-medium rounded-control bg-paper hover:bg-paper-3 text-ink-2 hover:text-ink border border-rule transition-colors duration-150"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => navigateDate('next')}
                  className="p-1.5 rounded-control bg-paper hover:bg-paper-3 text-muted hover:text-ink border border-rule transition-colors duration-150"
                  title="Next"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center gap-1 bg-paper p-1 rounded-control border border-rule">
              {(['month', 'week', 'day'] as const).map((mode) => (
                <button
                  type="button"
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  className={`px-3 py-1 rounded-keycap text-xs font-medium capitalize transition-colors duration-150 ${
                    viewMode === mode
                      ? 'bg-paper-3 text-ink border border-rule-2'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 border-b border-rule text-center bg-paper-2 text-xs font-medium text-muted py-2">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
              <div key={day}>{day}</div>
            ))}
          </div>

          {/* Month / Week Grid Days */}
          <div className="grid grid-cols-7 min-h-[560px] divide-x divide-y divide-rule bg-canvas">
            {daysInGrid.map((cell) => (
              <div
                key={cell.dateKey}
                className={`p-2 min-h-[110px] space-y-1.5 transition-colors duration-150 ${
                  cell.isCurrentMonth ? 'bg-canvas' : 'bg-paper/40 text-muted'
                } ${cell.isToday ? 'ring-1 ring-inset ring-accent-border bg-accent-soft' : ''}`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-xs font-mono font-semibold tabular-nums rounded-full w-5 h-5 flex items-center justify-center ${
                      cell.isToday
                        ? 'bg-primary-fill text-primary-ink'
                        : cell.isCurrentMonth
                        ? 'text-ink-2'
                        : 'text-muted'
                    }`}
                  >
                    {cell.dayNum}
                  </span>
                  {cell.events.length > 0 && (
                    <span className="text-[10px] font-medium text-muted tabular-nums">
                      {cell.events.length} post{cell.events.length > 1 ? 's' : ''}
                    </span>
                  )}
                </div>

                {/* Event Pills */}
                <div className="space-y-1 overflow-y-auto max-h-[100px] pr-0.5">
                  {cell.events.map((ev) => {
                    const timePart = ev.scheduled_at_local ? ev.scheduled_at_local.split(' ')[1]?.substring(0, 5) : '';
                    return (
                      <div
                        key={ev.id}
                        onClick={() => handleOpenDetail(ev)}
                        className="p-1.5 rounded-control bg-paper hover:bg-paper-2 border border-rule cursor-pointer text-xs space-y-1 transition-colors duration-150"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 truncate">
                            {getPlatformIcon(ev.platform)}
                            <span className="text-[11px] font-semibold text-ink truncate">
                              {ev.title || ev.content_title}
                            </span>
                          </div>
                          <span className="text-[9px] font-mono text-muted shrink-0 tabular-nums">
                            {timePart}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[9px] text-muted truncate max-w-[80px]">
                            {ev.account_name || ev.handle || ev.platform}
                          </span>
                          {getStatusBadge(ev.status)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Upcoming Posts Sidebar (1 Column) */}
        <div className="space-y-4">
          <div className="bg-paper border border-rule rounded-panel p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <Clock className="w-4 h-4 text-accent" />
                <span>Upcoming Posts</span>
              </h3>
              <span className="text-[10px] font-mono text-success bg-success-soft px-2 py-0.5 rounded-keycap border border-success-border">
                Server-Side Active
              </span>
            </div>

            {upcomingEvents.length === 0 ? (
              <div className="py-8 text-center space-y-2">
                <CalendarIcon className="w-8 h-8 text-muted mx-auto" />
                <p className="text-xs text-muted font-medium">No upcoming scheduled posts.</p>
                <button
                  type="button"
                  onClick={openScheduleModal}
                  className="text-xs text-accent hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <span>Schedule one now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[500px] overflow-y-auto pr-1">
                {upcomingEvents.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => handleOpenDetail(ev)}
                    className="p-3 bg-paper-2 hover:bg-paper-3 border border-rule rounded-card cursor-pointer space-y-2 transition-colors duration-150"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {getPlatformIcon(ev.platform)}
                        <span className="text-xs font-semibold text-ink truncate max-w-[130px]">
                          {ev.title || ev.content_title}
                        </span>
                      </div>
                      {getStatusBadge(ev.status)}
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-muted font-mono tabular-nums">
                      <span>{ev.scheduled_at_local}</span>
                      <span className="text-muted">{ev.timezone}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Schedule Post Modal */}
      {isScheduleModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 rounded-panel w-full max-w-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div className="flex items-center gap-2 text-ink font-semibold text-base">
                <CalendarDays className="w-5 h-5 text-accent" />
                <span>Schedule Multi-Platform Post</span>
              </div>
              <button type="button" onClick={() => setIsScheduleModalOpen(false)} className="text-muted hover:text-ink transition-colors duration-150">
                <X className="w-5 h-5" />
              </button>
            </div>

            {scheduleFeedback && (
              <div className="p-3 bg-error-soft border border-error-border rounded-control text-xs text-error">
                {scheduleFeedback}
              </div>
            )}

            <div className="space-y-4 text-xs">
              {/* 1. Content & Variant Picker */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-muted font-medium block mb-1">Source Content Asset</label>
                  <select
                    value={selectedContentId}
                    onChange={(e) => {
                      setSelectedContentId(e.target.value);
                      const c = contents.find(x => x.id === e.target.value);
                      if (c && c.variants && c.variants.length > 0) {
                        setSelectedVariantId(c.variants[0].id);
                      }
                    }}
                    className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-ink font-medium focus:outline-none focus:border-accent-border"
                  >
                    {contents.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.content_type})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-muted font-medium block mb-1">Date & Timezone</label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="date"
                      value={scheduleDate}
                      onChange={(e) => setScheduleDate(e.target.value)}
                      className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-ink font-medium focus:outline-none focus:border-accent-border font-mono text-xs tabular-nums"
                    />
                    <input
                      type="time"
                      value={scheduleTime}
                      onChange={(e) => setScheduleTime(e.target.value)}
                      className="w-28 bg-paper-2 border border-rule rounded-control px-3 py-2 text-ink font-medium focus:outline-none focus:border-accent-border font-mono text-xs tabular-nums"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Platform Destination Selector */}
              <div className="space-y-1.5">
                <label className="text-muted font-medium block">Target Social Destinations</label>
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
                    const selectedContent = contents.find(c => c.id === selectedContentId);
                    const isTextOnly = (selectedContent?.content_type || '').toUpperCase() === 'TEXT' && !selectedVariantId;
                    const supportsAsset = connObj
                      ? isTextOnly
                        ? connObj.capabilities.includes('text_post')
                        : connObj.capabilities.includes('video_upload') || connObj.capabilities.includes('image_upload')
                      : true;
                    const isDisabled = connObj?.implementation_status === 'placeholder' || !supportsAsset;
                    const isSelected = selectedPlatforms.includes(p.id) && !isDisabled;

                    return (
                      <button
                        key={p.id}
                        type="button"
                        disabled={isDisabled}
                        title={isDisabled ? `${p.label} does not support ${isTextOnly ? 'text' : 'video/media'} publishing.` : undefined}
                        onClick={() => {
                          if (isDisabled) return;
                          if (isSelected) {
                            if (selectedPlatforms.length > 1) {
                              setSelectedPlatforms(prev => prev.filter(x => x !== p.id));
                              if (activeModalTab === p.id) {
                                const remaining = selectedPlatforms.filter(x => x !== p.id);
                                setActiveModalTab(remaining[0] || 'youtube');
                              }
                            }
                          } else {
                            setSelectedPlatforms(prev => [...prev, p.id]);
                            setActiveModalTab(p.id);
                          }
                        }}
                        className={`p-2.5 rounded-card border flex flex-col items-center gap-1.5 transition-colors duration-150 text-xs font-medium ${
                          isDisabled
                            ? 'bg-paper-2/40 border-rule text-muted cursor-not-allowed opacity-60'
                            : isSelected
                            ? 'bg-accent-soft border-accent-border text-ink'
                            : isConnected
                            ? 'bg-paper-2 border-rule text-ink-2 hover:border-rule-2'
                            : 'bg-paper-2/50 border-dashed border-rule text-muted'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="text-[11px]">{p.label}</span>
                        {isDisabled ? (
                          <span className="text-[8px] text-muted font-mono">Unsupported</span>
                        ) : isSelected ? (
                          <CheckCircle2 className="w-3 h-3 text-accent" />
                        ) : isConnected ? (
                          <span className="w-1.5 h-1.5 rounded-full bg-success" />
                        ) : (
                          <span className="text-[8px] text-warning font-mono">Connect</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Destination Specific Metadata */}
              <div className="space-y-3 bg-paper-2 border border-rule rounded-card p-4">
                <div className="flex items-center justify-between border-b border-rule pb-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-ink-2">Customize Copy:</span>
                    <div className="flex items-center gap-1">
                      {selectedPlatforms.map(p => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setActiveModalTab(p)}
                          className={`px-2.5 py-1 rounded-keycap text-[11px] font-medium capitalize transition-colors duration-150 ${
                            activeModalTab === p
                              ? 'bg-paper-3 text-ink border border-rule-2'
                              : 'text-muted hover:text-ink bg-paper'
                          }`}
                        >
                          {p}
                        </button>
                      ))}
                    </div>
                  </div>
                  <span className="text-[10px] font-mono text-success">
                    IANA: {selectedTimezone}
                  </span>
                </div>

                {(() => {
                  const p = activeModalTab;
                  const meta = platformMetaMap[p] || { connectionId: '', title: '', description: '', tags: '', privacy: 'PRIVATE' };
                  const matchingConns = connections.filter(c => c.platform.toLowerCase() === p && c.status === 'CONNECTED');

                  return (
                    <div className="space-y-3 text-xs">
                      <div>
                        <label className="text-muted font-medium block mb-1">Target Account</label>
                        {matchingConns.length > 0 ? (
                          <select
                            value={meta.connectionId}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPlatformMetaMap(prev => ({ ...prev, [p]: { ...meta, connectionId: val } }));
                            }}
                            className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink font-medium"
                          >
                            {matchingConns.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.account_name} ({c.handle || c.name})
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div className="p-2.5 bg-warning-soft border border-warning-border rounded-control flex items-center justify-between text-warning text-[11px]">
                            <span>No connected {p.toUpperCase()} account.</span>
                            <a href="/connections" className="underline font-semibold text-ink">Connect</a>
                          </div>
                        )}
                      </div>

                      {['youtube', 'linkedin', 'facebook', 'tiktok'].includes(p) && (
                        <div>
                          <label className="text-muted font-medium block mb-1">Title</label>
                          <input
                            type="text"
                            value={meta.title}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPlatformMetaMap(prev => ({ ...prev, [p]: { ...meta, title: val } }));
                            }}
                            className="w-full bg-paper border border-rule rounded-control px-3 py-2 text-ink"
                          />
                        </div>
                      )}

                      <div>
                        <label className="text-muted font-medium block mb-1">
                          {p === 'x' ? 'Tweet Text (max 280)' : 'Caption & Description'}
                        </label>
                        <textarea
                          rows={3}
                          maxLength={p === 'x' ? 280 : 5000}
                          value={meta.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPlatformMetaMap(prev => ({ ...prev, [p]: { ...meta, description: val } }));
                          }}
                          className="w-full bg-paper border border-rule rounded-control p-2.5 text-ink font-mono text-[11px] resize-none"
                        />
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-between pt-3 border-t border-rule">
              <span className="text-[11px] text-muted flex items-center gap-1">
                <Lock className="w-3 h-3 text-success" />
                <span>UTC Authority Engine</span>
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsScheduleModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-control bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 text-xs font-medium transition-colors duration-150"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleConfirmSchedule}
                  disabled={isSubmittingSchedule || selectedPlatforms.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-semibold transition-colors duration-150 disabled:opacity-50 cursor-pointer tabular-nums"
                >
                  {isSubmittingSchedule ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CalendarIcon className="w-3.5 h-3.5" />}
                  <span>{isSubmittingSchedule ? "Persisting Schedule..." : `Schedule (${selectedPlatforms.length} Destinations)`}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Event Detail & Reschedule Drawer */}
      {isDetailOpen && selectedEvent && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-paper border border-rule-2 rounded-panel w-full max-w-lg p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div className="flex items-center gap-2.5 text-ink font-semibold text-base">
                {getPlatformIcon(selectedEvent.platform)}
                <span className="capitalize">{selectedEvent.platform} Publication</span>
              </div>
              <button type="button" onClick={() => setIsDetailOpen(false)} className="text-muted hover:text-ink transition-colors duration-150">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="bg-paper-2 p-3.5 rounded-card border border-rule space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-muted">Content:</span>
                  <span className="font-semibold text-ink">{selectedEvent.content_title}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Account:</span>
                  <span className="font-mono text-ink-2">{selectedEvent.account_name || selectedEvent.handle || 'Default Account'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Status:</span>
                  <div>{getStatusBadge(selectedEvent.status)}</div>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted">Scheduled Time:</span>
                  <span className="font-mono text-accent font-semibold tabular-nums">{selectedEvent.scheduled_at_local} ({selectedEvent.timezone})</span>
                </div>
                {selectedEvent.external_url && (
                  <div className="flex items-center justify-between pt-1 border-t border-rule">
                    <span className="text-muted">Live Post:</span>
                    <a
                      href={selectedEvent.external_url}
                      target="_blank"
                      rel="noreferrer"
                      className="text-accent hover:underline flex items-center gap-1 font-semibold"
                    >
                      <span>View on {selectedEvent.platform}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}
              </div>

              {/* Reschedule Section (if in SCHEDULED state) */}
              {selectedEvent.status === 'SCHEDULED' && (
                <div className="space-y-2 pt-2 border-t border-rule">
                  <label className="text-xs font-semibold text-ink-2 block">Reschedule Publication</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="date"
                      value={rescheduleDate}
                      onChange={(e) => setRescheduleDate(e.target.value)}
                      className="w-full bg-paper-2 border border-rule rounded-control px-3 py-2 text-ink font-mono text-xs tabular-nums"
                    />
                    <input
                      type="time"
                      value={rescheduleTime}
                      onChange={(e) => setRescheduleTime(e.target.value)}
                      className="w-28 bg-paper-2 border border-rule rounded-control px-3 py-2 text-ink font-mono text-xs tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={handleReschedule}
                      disabled={isRescheduling}
                      className="px-3.5 py-2 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control font-semibold transition-colors duration-150 flex items-center gap-1"
                    >
                      {isRescheduling && <RefreshCw className="w-3 h-3 animate-spin" />}
                      <span>Save</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-rule">
              {selectedEvent.status === 'SCHEDULED' ? (
                <button
                  type="button"
                  onClick={handleCancelPublication}
                  disabled={isCancelling}
                  className="px-3 py-1.5 rounded-control bg-error-soft hover:bg-error-soft text-error border border-error-border text-xs font-semibold transition-colors duration-150"
                >
                  {isCancelling ? "Cancelling..." : "Cancel Schedule"}
                </button>
              ) : (
                <div />
              )}

              <button
                type="button"
                onClick={() => setIsDetailOpen(false)}
                className="px-4 py-2 bg-paper-2 hover:bg-paper-3 border border-rule text-ink-2 rounded-control text-xs font-medium transition-colors duration-150"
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
