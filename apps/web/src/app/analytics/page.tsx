"use client";

import React, { useState, useEffect } from "react";
import {
  Download,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";
import { PlatformBadge } from "@/components/ui/SocialIcons";
import { api } from "@/lib/api";
import {
  AnalyticsOverview,
  AnalyticsTimeseriesItem,
  PlatformAnalyticsItem,
  ContentAnalyticsItem,
  PublicationAnalytics,
} from "@/types";

function formatNumber(num: number | null | undefined): string {
  if (num === null || num === undefined) return "—";
  if (num >= 1000000) return `${(num / 1000000).toFixed(1)}M`;
  if (num >= 1000) return `${(num / 1000).toFixed(1)}K`;
  return num.toLocaleString();
}

function formatPercentage(num: number | null | undefined): string {
  if (num === null || num === undefined) return "—";
  return `${num.toFixed(1)}%`;
}

export default function AnalyticsPage() {
  const [rangePreset, setRangePreset] = useState<"7d" | "14d" | "30d" | "90d">(
    "30d"
  );
  const [selectedPlatform, setSelectedPlatform] = useState<string>("all");
  const [selectedContentType, setSelectedContentType] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("views");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [overview, setOverview] = useState<AnalyticsOverview | null>(null);
  const [timeseries, setTimeseries] = useState<AnalyticsTimeseriesItem[]>([]);
  const [platforms, setPlatforms] = useState<PlatformAnalyticsItem[]>([]);
  const [contents, setContents] = useState<ContentAnalyticsItem[]>([]);

  const [selectedPubId, setSelectedPubId] = useState<string | null>(null);
  const [pubAnalytics, setPubAnalytics] = useState<PublicationAnalytics | null>(
    null
  );
  const [pubLoading, setPubLoading] = useState(false);
  const [refreshingPub, setRefreshingPub] = useState(false);
  const [refreshMessage, setRefreshMessage] = useState<string | null>(null);

  const [showBackfillModal, setShowBackfillModal] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [backfillCount, setBackfillCount] = useState<number | null>(null);

  const getDatesForPreset = (preset: string) => {
    const end = new Date();
    const start = new Date();
    if (preset === "7d") start.setDate(end.getDate() - 7);
    else if (preset === "14d") start.setDate(end.getDate() - 14);
    else if (preset === "30d") start.setDate(end.getDate() - 30);
    else if (preset === "90d") start.setDate(end.getDate() - 90);
    return {
      start: start.toISOString(),
      end: end.toISOString(),
    };
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const { start, end } = getDatesForPreset(rangePreset);
      const platFilter =
        selectedPlatform !== "all" ? selectedPlatform : undefined;
      const typeFilter =
        selectedContentType !== "all" ? selectedContentType : undefined;

      const [ovData, tsData, plData, ctData] = await Promise.all([
        api.getAnalyticsOverview({
          start,
          end,
          platform: platFilter,
          content_type: typeFilter,
        }),
        api.getAnalyticsTimeseries({ start, end, platform: platFilter }),
        api.getPlatformAnalytics({ start, end }),
        api.getContentAnalytics({
          start,
          end,
          content_type: typeFilter,
          sort_by: sortBy,
        }),
      ]);

      setOverview(ovData);
      setTimeseries(tsData.items || []);
      setPlatforms(plData || []);
      setContents(ctData || []);
    } catch (err: any) {
      console.error("Failed to load analytics:", err);
      setError(err.message || "Failed to load analytics data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [rangePreset, selectedPlatform, selectedContentType, sortBy]);

  const loadPublicationDetail = async (pubId: string) => {
    setSelectedPubId(pubId);
    setPubLoading(true);
    setRefreshMessage(null);
    try {
      const res = await api.getPublicationAnalytics(pubId);
      setPubAnalytics(res);
    } catch (e: any) {
      console.error("Failed to load publication analytics:", e);
    } finally {
      setPubLoading(false);
    }
  };

  const handleManualRefresh = async () => {
    if (!selectedPubId) return;
    setRefreshingPub(true);
    setRefreshMessage(null);
    try {
      const res = await api.refreshPublicationAnalytics(selectedPubId);
      setRefreshMessage(
        res.message || "Metrics sync queued. Refreshing data…"
      );
      setTimeout(() => {
        loadPublicationDetail(selectedPubId);
      }, 3000);
    } catch (e: any) {
      setRefreshMessage(e.message || "Refresh failed.");
    } finally {
      setRefreshingPub(false);
    }
  };

  const handleTriggerBackfill = async () => {
    setBackfilling(true);
    try {
      const { start, end } = getDatesForPreset(rangePreset);
      const res = await api.backfillAnalytics({
        start_date: start,
        end_date: end,
        platform: selectedPlatform !== "all" ? selectedPlatform : undefined,
        limit: 50,
      });
      setBackfillCount(res.queued_count);
      setTimeout(() => {
        setShowBackfillModal(false);
        setBackfillCount(null);
        loadData();
      }, 2000);
    } catch (e: any) {
      alert(e.message || "Backfill failed");
    } finally {
      setBackfilling(false);
    }
  };

  const exportUrl = api.getAnalyticsExportUrl({
    ...getDatesForPreset(rangePreset),
    platform: selectedPlatform !== "all" ? selectedPlatform : undefined,
  });

  return (
    <div className="space-y-6 pb-16">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Analytics &amp; performance
          </h1>
          <p className="text-sm text-muted mt-1">
            Multi-platform metric ingestion, historical snapshot tracking, and
            performance attribution.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Range Presets */}
          <div className="flex items-center bg-paper-2 border border-rule rounded-control p-1 text-xs">
            {(["7d", "14d", "30d", "90d"] as const).map((p) => (
              <button
                type="button"
                key={p}
                onClick={() => setRangePreset(p)}
                className={`h-7 px-2.5 rounded-[6px] font-medium font-mono tabular-nums transition-colors duration-150 ${
                  rangePreset === p
                    ? "bg-paper-3 text-ink border border-rule-2"
                    : "text-muted hover:text-ink border border-transparent"
                }`}
              >
                {p}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by platform"
            value={selectedPlatform}
            onChange={(e) => setSelectedPlatform(e.target.value)}
            className="h-9 bg-paper-2 border border-rule hover:border-rule-2 rounded-control px-3 text-xs font-medium text-ink-2 focus:outline-none"
          >
            <option value="all">All platforms</option>
            <option value="youtube">YouTube</option>
            <option value="instagram">Instagram</option>
            <option value="linkedin">LinkedIn</option>
            <option value="x">X</option>
            <option value="facebook">Facebook</option>
          </select>

          <select
            aria-label="Filter by content type"
            value={selectedContentType}
            onChange={(e) => setSelectedContentType(e.target.value)}
            className="h-9 bg-paper-2 border border-rule hover:border-rule-2 rounded-control px-3 text-xs font-medium text-ink-2 focus:outline-none"
          >
            <option value="all">All content types</option>
            <option value="VIDEO">Video</option>
            <option value="IMAGE">Image</option>
            <option value="CAROUSEL">Carousel</option>
            <option value="TEXT">Text</option>
          </select>

          <button
            type="button"
            onClick={() => setShowBackfillModal(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3 bg-paper-3 hover:bg-paper-4 border border-rule-2 text-ink rounded-control text-xs font-medium transition-colors duration-150"
          >
            <RefreshCw className="w-3.5 h-3.5 text-ink-2" />
            <span>Sync / Backfill</span>
          </button>

          <a
            href={exportUrl}
            download
            className="h-9 inline-flex items-center gap-1.5 px-3.5 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium transition-colors duration-150"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {error && (
        <div className="bg-error-soft border border-error-border rounded-card p-4 flex items-center gap-3 text-error text-xs">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Top Level Metric KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-paper-2 border border-rule rounded-card p-5 space-y-2">
          <span className="text-xs font-medium text-muted block">
            Total published posts
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-medium text-ink tracking-[-0.02em] font-mono tabular-nums">
              {loading
                ? "—"
                : overview
                ? overview.total_publications.toLocaleString()
                : "0"}
            </span>
            {overview?.period_comparison?.total_publications_change_pct !==
              null &&
              overview?.period_comparison?.total_publications_change_pct !==
                undefined && (
                <span
                  className={`text-xs font-medium font-mono tabular-nums ${
                    overview.period_comparison.total_publications_change_pct >=
                    0
                      ? "text-success"
                      : "text-error"
                  }`}
                >
                  {overview.period_comparison.total_publications_change_pct >= 0
                    ? "+"
                    : ""}
                  {overview.period_comparison.total_publications_change_pct}%
                </span>
              )}
          </div>
          <p className="text-xs text-muted tabular-nums">
            Across {platforms.filter((p) => p.publication_count > 0).length}{" "}
            active channels
          </p>
        </div>

        <div className="bg-paper-2 border border-rule rounded-card p-5 space-y-2">
          <span className="text-xs font-medium text-muted block">
            Total views / plays
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-medium text-ink tracking-[-0.02em] font-mono tabular-nums">
              {loading ? "—" : formatNumber(overview?.total_views)}
            </span>
            {overview?.period_comparison?.total_views_change_pct !== null &&
              overview?.period_comparison?.total_views_change_pct !==
                undefined && (
                <span
                  className={`text-xs font-medium font-mono tabular-nums ${
                    overview.period_comparison.total_views_change_pct >= 0
                      ? "text-success"
                      : "text-error"
                  }`}
                >
                  {overview.period_comparison.total_views_change_pct >= 0
                    ? "+"
                    : ""}
                  {overview.period_comparison.total_views_change_pct}%
                </span>
              )}
          </div>
          <p className="text-xs text-muted font-mono tabular-nums">
            Impressions: {formatNumber(overview?.total_impressions)}
          </p>
        </div>

        <div className="bg-paper-2 border border-rule rounded-card p-5 space-y-2">
          <span className="text-xs font-medium text-muted block">
            Total engagements
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-medium text-ink tracking-[-0.02em] font-mono tabular-nums">
              {loading ? "—" : formatNumber(overview?.total_engagements)}
            </span>
            {overview?.period_comparison?.total_engagements_change_pct !==
              null &&
              overview?.period_comparison?.total_engagements_change_pct !==
                undefined && (
                <span
                  className={`text-xs font-medium font-mono tabular-nums ${
                    overview.period_comparison.total_engagements_change_pct >= 0
                      ? "text-success"
                      : "text-error"
                  }`}
                >
                  {overview.period_comparison.total_engagements_change_pct >= 0
                    ? "+"
                    : ""}
                  {overview.period_comparison.total_engagements_change_pct}%
                </span>
              )}
          </div>
          <p className="text-xs text-muted">
            Likes, comments, shares, saves
          </p>
        </div>

        <div className="bg-paper-2 border border-rule rounded-card p-5 space-y-2">
          <span className="text-xs font-medium text-muted block">
            Average engagement rate
          </span>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-medium text-accent tracking-[-0.02em] font-mono tabular-nums">
              {loading
                ? "—"
                : formatPercentage(overview?.average_engagement_rate)}
            </span>
          </div>
          <p className="text-xs text-muted font-mono tabular-nums">
            Avg views/post:{" "}
            {formatNumber(overview?.average_views_per_publication)}
          </p>
        </div>
      </div>

      {/* Timeseries Daily Trend Chart */}
      <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-medium text-ink">
              Daily performance &amp; volume trend
            </h2>
            <p className="text-xs text-muted mt-0.5">
              Aggregated daily impressions and engagement velocity
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs font-medium">
            <div className="flex items-center gap-1.5 text-ink-2">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-accent inline-block" />
              <span>Views</span>
            </div>
            <div className="flex items-center gap-1.5 text-ink-2">
              <span className="w-2.5 h-2.5 rounded-[3px] bg-paper-4 border border-rule-2 inline-block" />
              <span>Engagements</span>
            </div>
          </div>
        </div>

        {timeseries.length === 0 ? (
          <div className="h-44 flex items-center justify-center text-xs text-muted border border-dashed border-rule-2 rounded-control">
            No publication data recorded in this period.
          </div>
        ) : (
          <div className="h-52 flex items-end gap-1 pt-6 pb-2 px-1 overflow-x-auto border-t border-rule">
            {timeseries.map((item, idx) => {
              const maxViews = Math.max(
                ...timeseries.map((t) => t.views || 0),
                10
              );
              const maxEng = Math.max(
                ...timeseries.map((t) => t.engagements || 0),
                5
              );
              const viewHeight = item.views
                ? Math.max(8, (item.views / maxViews) * 100)
                : 0;
              const engHeight = item.engagements
                ? Math.max(8, (item.engagements / maxEng) * 70)
                : 0;

              return (
                <div
                  key={item.date}
                  className="flex-1 min-w-[20px] flex flex-col items-center gap-1 group relative"
                >
                  {/* Hover Tooltip */}
                  <div className="absolute bottom-full mb-2 hidden group-hover:flex flex-col bg-paper-3 border border-rule-2 p-2.5 rounded-control text-xs text-ink-2 z-20 shadow-xl whitespace-nowrap font-mono tabular-nums">
                    <span className="font-medium text-ink">{item.date}</span>
                    <span>Views: {formatNumber(item.views)}</span>
                    <span>Engagements: {formatNumber(item.engagements)}</span>
                    <span>Posts: {item.publications_count}</span>
                  </div>

                  <div className="w-full flex items-end justify-center gap-0.5 h-36">
                    {item.views !== null && item.views !== undefined ? (
                      <div
                        style={{ height: `${viewHeight}%` }}
                        className="w-1/2 bg-accent/85 hover:bg-accent rounded-t-[3px] transition-colors duration-150"
                      />
                    ) : (
                      <div className="w-1/2 h-1 bg-paper-3 rounded-t-[3px]" />
                    )}
                    {item.engagements !== null &&
                    item.engagements !== undefined ? (
                      <div
                        style={{ height: `${engHeight}%` }}
                        className="w-1/2 bg-paper-4 hover:bg-muted rounded-t-[3px] transition-colors duration-150"
                      />
                    ) : (
                      <div className="w-1/2 h-1 bg-paper-3 rounded-t-[3px]" />
                    )}
                  </div>
                  {idx % Math.ceil(timeseries.length / 10) === 0 && (
                    <span className="text-[11px] font-mono tabular-nums text-muted mt-1">
                      {item.date.slice(5)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Two Column Layout: Platform Matrix & Top Content */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Platform Breakdown */}
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-medium text-ink">
              Platform performance matrix
            </h2>
            <span className="text-xs text-muted font-mono tabular-nums">
              {platforms.length} platforms
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-rule text-muted font-medium">
                  <th className="pb-3 font-medium">Platform</th>
                  <th className="pb-3 font-medium">Posts</th>
                  <th className="pb-3 font-medium">Views</th>
                  <th className="pb-3 font-medium">Engagements</th>
                  <th className="pb-3 font-medium">Eng. rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {platforms.map((p) => (
                  <tr
                    key={p.platform}
                    className="hover:bg-paper-3/50 transition-colors duration-150"
                  >
                    <td className="py-3 flex items-center gap-2.5 font-medium text-ink">
                      <PlatformBadge
                        platform={p.platform}
                        size="sm"
                        showLabel
                      />
                      {!p.supports_analytics && (
                        <span className="text-[11px] px-1.5 py-0.5 bg-paper-3 border border-rule text-muted rounded-keycap font-normal">
                          No API
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-ink-2 font-mono tabular-nums">
                      {p.publication_count}
                    </td>
                    <td className="py-3 text-ink-2 font-mono tabular-nums">
                      {formatNumber(p.total_views)}
                    </td>
                    <td className="py-3 text-ink-2 font-mono tabular-nums">
                      {formatNumber(p.total_engagements)}
                    </td>
                    <td className="py-3 text-success font-medium font-mono tabular-nums">
                      {formatPercentage(p.engagement_rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Content Attribution Leaderboard */}
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-medium text-ink">
                Top performing content
              </h2>
              <p className="text-xs text-muted">
                Attributed across variants and published posts
              </p>
            </div>
            <select
              aria-label="Sort top content"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="h-8 bg-paper-3 border border-rule-2 rounded-control px-2.5 text-xs font-medium text-ink-2 focus:outline-none"
            >
              <option value="views">Sort by views</option>
              <option value="engagements">Sort by engagements</option>
              <option value="engagement_rate">Sort by eng. rate</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {contents.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted border border-dashed border-rule-2 rounded-control">
                No published content found for selected filter criteria.
              </div>
            ) : (
              contents.slice(0, 5).map((cnt) => (
                <div
                  key={cnt.content_id}
                  className="p-3.5 bg-paper hover:bg-paper-3/60 border border-rule rounded-control flex items-center justify-between gap-3 transition-colors duration-150"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule flex items-center justify-center text-ink-2 text-[11px] font-mono font-medium shrink-0">
                      {cnt.content_type.slice(0, 3)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-ink truncate">
                        {cnt.title}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-[11px] px-1.5 py-0.5 bg-paper-3 border border-rule text-ink-2 rounded-keycap font-medium">
                          {cnt.content_type}
                        </span>
                        <div className="flex items-center gap-1">
                          {cnt.platforms.map((plat) => (
                            <span key={plat} title={plat}>
                              <PlatformBadge platform={plat} size="sm" />
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-right shrink-0">
                    <div>
                      <span className="text-xs font-medium text-ink font-mono tabular-nums block">
                        {formatNumber(cnt.total_views)}
                      </span>
                      <span className="text-[11px] text-muted">Views</span>
                    </div>
                    <div>
                      <span className="text-xs font-medium text-success font-mono tabular-nums block">
                        {formatPercentage(cnt.engagement_rate)}
                      </span>
                      <span className="text-[11px] text-muted">Eng. rate</span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Publication Drill-down Drawer */}
      {selectedPubId && (
        <div
          className="fixed inset-0 bg-canvas/75 backdrop-blur-sm z-50 flex justify-end"
          onClick={() => setSelectedPubId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Publication analytics"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-paper-2 border-l border-rule-2 h-full p-6 overflow-y-auto space-y-6 flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between border-b border-rule pb-4">
                <div className="flex items-center gap-2.5">
                  {pubAnalytics && (
                    <PlatformBadge
                      platform={pubAnalytics.publication.platform}
                      size="md"
                    />
                  )}
                  <div>
                    <h3 className="text-base font-medium text-ink">
                      Publication analytics
                    </h3>
                    <p className="text-xs text-muted capitalize">
                      {pubAnalytics?.publication.platform} ·{" "}
                      {pubAnalytics?.publication.status}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPubId(null)}
                  aria-label="Close drawer"
                  className="p-1.5 rounded-control hover:bg-paper-3 text-muted hover:text-ink transition-colors duration-150"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {pubLoading ? (
                <div className="py-20 text-center text-xs text-muted">
                  Loading metrics…
                </div>
              ) : pubAnalytics ? (
                <div className="space-y-6">
                  <div className="flex items-center justify-between p-3.5 bg-paper border border-rule rounded-control">
                    <div className="flex items-center gap-2">
                      {pubAnalytics.is_stale ? (
                        <AlertCircle className="w-4 h-4 text-warning" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 text-success" />
                      )}
                      <div>
                        <span className="text-xs font-medium text-ink block">
                          {pubAnalytics.is_stale
                            ? "Data stale (>24h)"
                            : "Fresh snapshot"}
                        </span>
                        <span className="text-xs text-muted font-mono tabular-nums">
                          Last synced:{" "}
                          {pubAnalytics.latest_snapshot
                            ? new Date(
                                pubAnalytics.latest_snapshot.captured_at
                              ).toLocaleString()
                            : "Never"}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleManualRefresh}
                      disabled={refreshingPub}
                      className="h-8 px-3 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium rounded-control inline-flex items-center gap-1.5 transition-colors duration-150"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          refreshingPub ? "animate-spin" : ""
                        }`}
                      />
                      <span>Refresh</span>
                    </button>
                  </div>

                  {refreshMessage && (
                    <div className="p-3 bg-accent-soft border border-accent-border text-ink text-xs rounded-control">
                      {refreshMessage}
                    </div>
                  )}

                  {(pubAnalytics.views_per_hour !== null ||
                    pubAnalytics.engagements_per_hour !== null) && (
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-paper border border-rule rounded-control">
                        <span className="text-xs text-muted block">
                          Velocity (views/hr)
                        </span>
                        <span className="text-lg font-medium text-accent font-mono tabular-nums">
                          +{pubAnalytics.views_per_hour || 0}
                        </span>
                      </div>
                      <div className="p-3 bg-paper border border-rule rounded-control">
                        <span className="text-xs text-muted block">
                          Velocity (eng/hr)
                        </span>
                        <span className="text-lg font-medium text-success font-mono tabular-nums">
                          +{pubAnalytics.engagements_per_hour || 0}
                        </span>
                      </div>
                    </div>
                  )}

                  {pubAnalytics.latest_snapshot ? (
                    <div className="space-y-3">
                      <h4 className="text-xs font-medium text-muted">
                        Current metrics
                      </h4>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Views
                          </span>
                          <span className="text-base font-medium text-ink font-mono tabular-nums">
                            {formatNumber(pubAnalytics.latest_snapshot.views)}
                          </span>
                        </div>
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Impressions
                          </span>
                          <span className="text-base font-medium text-ink font-mono tabular-nums">
                            {formatNumber(
                              pubAnalytics.latest_snapshot.impressions
                            )}
                          </span>
                        </div>
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Likes
                          </span>
                          <span className="text-base font-medium text-ink font-mono tabular-nums">
                            {formatNumber(pubAnalytics.latest_snapshot.likes)}
                          </span>
                        </div>
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Comments
                          </span>
                          <span className="text-base font-medium text-ink font-mono tabular-nums">
                            {formatNumber(
                              pubAnalytics.latest_snapshot.comments
                            )}
                          </span>
                        </div>
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Shares
                          </span>
                          <span className="text-base font-medium text-ink font-mono tabular-nums">
                            {formatNumber(pubAnalytics.latest_snapshot.shares)}
                          </span>
                        </div>
                        <div className="p-3 bg-paper border border-rule rounded-control">
                          <span className="text-muted block text-xs">
                            Engagement rate
                          </span>
                          <span className="text-base font-medium text-success font-mono tabular-nums">
                            {formatPercentage(
                              pubAnalytics.latest_snapshot.engagement_rate
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="p-6 text-center text-xs text-muted border border-dashed border-rule-2 rounded-control">
                      No metric snapshot captured yet. Click refresh to trigger
                      sync.
                    </div>
                  )}

                  {pubAnalytics.snapshots.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-medium text-muted">
                        Snapshot history ({pubAnalytics.snapshots.length})
                      </h4>
                      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                        {pubAnalytics.snapshots.map((snap) => (
                          <div
                            key={snap.id}
                            className="p-2.5 bg-paper border border-rule rounded-control flex items-center justify-between text-xs font-mono tabular-nums"
                          >
                            <span className="text-muted text-xs">
                              {new Date(snap.captured_at).toLocaleTimeString()}
                            </span>
                            <div className="flex items-center gap-3">
                              <span className="text-ink-2">
                                Views: {formatNumber(snap.views)}
                              </span>
                              <span className="text-success">
                                Likes: {formatNumber(snap.likes)}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            <div className="border-t border-rule pt-4">
              <button
                type="button"
                onClick={() => setSelectedPubId(null)}
                className="w-full h-9 bg-paper-3 hover:bg-paper-4 border border-rule text-ink text-xs font-medium rounded-control transition-colors duration-150"
              >
                Close drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backfill Modal */}
      {showBackfillModal && (
        <div
          className="fixed inset-0 bg-canvas/75 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setShowBackfillModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Trigger metric backfill"
            onClick={(e) => e.stopPropagation()}
            className="bg-paper-2 border border-rule-2 rounded-panel max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-medium text-ink">
              Trigger metric backfill &amp; sweep
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              Enqueue asynchronous background worker jobs to query platform APIs
              for published posts within the selected time window.
            </p>

            <div className="p-3 bg-paper border border-rule rounded-control text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-muted">Range</span>
                <span className="text-ink font-mono font-medium">
                  {rangePreset}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Platform</span>
                <span className="text-ink font-medium capitalize">
                  {selectedPlatform}
                </span>
              </div>
            </div>

            {backfillCount !== null && (
              <div className="p-3 bg-success-soft border border-success-border text-success text-xs rounded-control flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="tabular-nums">
                  Successfully queued {backfillCount} metrics sync job(s).
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setShowBackfillModal(false)}
                className="h-9 px-3.5 bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 hover:text-ink text-xs font-medium rounded-control transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleTriggerBackfill}
                disabled={backfilling}
                className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium rounded-control inline-flex items-center gap-1.5 transition-colors duration-150"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${backfilling ? "animate-spin" : ""}`}
                />
                <span>{backfilling ? "Queuing jobs…" : "Confirm sync"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
