"use client";

import React, { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Layers,
  Search,
  RefreshCw,
  ExternalLink,
  RotateCcw,
  AlertTriangle,
  X,
  ArrowRight,
} from "lucide-react";
import { PublicationItem } from "@/types";
import { api } from "@/lib/api";
import { PlatformBadge } from "@/components/ui/SocialIcons";

function PublishingContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams?.get("id");

  const [publications, setPublications] = useState<PublicationItem[]>([]);
  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedPub, setSelectedPub] = useState<PublicationItem | null>(null);
  const [isRetrying, setIsRetrying] = useState<boolean>(false);

  useEffect(() => {
    loadPublications();
  }, [activeTab]);

  useEffect(() => {
    if (highlightId && publications.length > 0) {
      const found = publications.find((p) => p.id === highlightId);
      if (found) setSelectedPub(found);
    }
  }, [highlightId, publications]);

  const loadPublications = async () => {
    try {
      setLoading(true);
      const res = await api.getPublications();
      let items = res.items || [];

      if (activeTab !== "all") {
        items = items.filter(
          (p) => p.status.toLowerCase() === activeTab.toLowerCase()
        );
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        items = items.filter(
          (p) =>
            (p.title || "").toLowerCase().includes(q) ||
            (p.platform || "").toLowerCase().includes(q)
        );
      }
      setPublications(items);
    } catch (e) {
      console.warn("Failed to load publications:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (pubId: string) => {
    try {
      setIsRetrying(true);
      const updated = await api.retryPublication(pubId);
      setPublications((prev) =>
        prev.map((p) => (p.id === pubId ? updated : p))
      );
      setSelectedPub(updated);
    } catch (e: any) {
      alert(`Retry failed: ${e.message}`);
    } finally {
      setIsRetrying(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status.toUpperCase()) {
      case "PUBLISHED":
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium bg-success-soft text-success border border-success-border rounded-full">
            Published
          </span>
        );
      case "PUBLISHING":
      case "UPLOADING":
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium bg-info-soft text-info border border-info-border rounded-full">
            Publishing…
          </span>
        );
      case "SCHEDULED":
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium bg-accent-soft text-accent border border-accent-border rounded-full">
            Scheduled
          </span>
        );
      case "FAILED":
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium bg-error-soft text-error border border-error-border rounded-full">
            Failed
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 text-xs font-medium bg-paper-3 text-ink-2 border border-rule rounded-full">
            {status}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Publishing workspace
          </h1>
          <p className="text-sm text-muted mt-1">
            Monitor post lifecycles, scheduled dispatches, external links, and
            failed retries.
          </p>
        </div>

        <button
          type="button"
          onClick={loadPublications}
          className="h-9 px-3.5 text-ink-2 hover:text-ink bg-paper-3 hover:bg-paper-4 border border-rule-2 rounded-control text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-center transition-colors duration-150"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh queue</span>
        </button>
      </div>

      {/* Tabs & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rule pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          {[
            { id: "all", label: "All posts" },
            { id: "draft", label: "Drafts" },
            { id: "scheduled", label: "Scheduled" },
            { id: "publishing", label: "Publishing" },
            { id: "published", label: "Published" },
            { id: "failed", label: "Failed" },
          ].map((t) => (
            <button
              type="button"
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`h-8 px-3 text-xs font-medium rounded-control transition-colors duration-150 whitespace-nowrap ${
                activeTab === t.id
                  ? "bg-paper-3 text-ink border border-rule-2"
                  : "text-muted hover:text-ink hover:bg-paper-2 border border-transparent"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter by title or platform"
            aria-label="Filter publications"
            className="w-full h-9 bg-paper-2 border border-rule hover:border-rule-2 rounded-control pl-8 pr-3 text-xs text-ink placeholder-muted focus:outline-none transition-colors duration-150"
          />
        </div>
      </div>

      {/* Publications Table */}
      {loading ? (
        <div className="py-16 text-center text-muted text-sm">
          Loading publishing queue…
        </div>
      ) : publications.length === 0 ? (
        <div className="py-16 text-center bg-paper-2 border border-rule rounded-card p-8">
          <Layers
            className="w-10 h-10 text-muted mx-auto mb-3 opacity-50"
            strokeWidth={1.5}
          />
          <h3 className="text-base font-medium text-ink">
            No publications found
          </h3>
          <p className="text-xs text-muted mt-1">
            No post records match the selected status filter.
          </p>
        </div>
      ) : (
        <div className="bg-paper-2 border border-rule rounded-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-paper-3/60 border-b border-rule text-muted font-medium text-xs">
                <tr>
                  <th className="px-4 py-3 font-medium">Platform &amp; title</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Scheduled</th>
                  <th className="px-4 py-3 font-medium">Published</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule">
                {publications.map((pub) => (
                  <tr
                    key={pub.id}
                    className="hover:bg-paper-3/50 transition-colors duration-150"
                  >
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <PlatformBadge platform={pub.platform} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-ink text-sm line-clamp-1">
                            {pub.title || `Publication ${pub.id}`}
                          </div>
                          <div className="text-xs text-muted line-clamp-1">
                            {pub.description}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">{getStatusBadge(pub.status)}</td>
                    <td className="px-4 py-3.5 text-ink-2 font-mono tabular-nums whitespace-nowrap">
                      {pub.scheduled_at
                        ? new Date(pub.scheduled_at).toLocaleString()
                        : "Immediate"}
                    </td>
                    <td className="px-4 py-3.5 text-ink-2 font-mono tabular-nums whitespace-nowrap">
                      {pub.published_at
                        ? new Date(pub.published_at).toLocaleString()
                        : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedPub(pub)}
                          className="h-8 px-3 bg-paper-3 hover:bg-paper-4 border border-rule text-ink rounded-control font-medium transition-colors duration-150"
                        >
                          Inspect
                        </button>
                        {pub.external_url && (
                          <a
                            href={pub.external_url}
                            target="_blank"
                            rel="noreferrer"
                            className="h-8 inline-flex items-center gap-1 px-3 bg-accent-soft hover:bg-accent-border text-accent border border-accent-border rounded-control font-medium transition-colors duration-150"
                          >
                            <span>Link</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Publication Detail Modal */}
      {selectedPub && (
        <div
          className="fixed inset-0 z-50 bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedPub(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Publication detail"
            onClick={(e) => e.stopPropagation()}
            className="bg-paper-2 border border-rule-2 rounded-panel p-6 max-w-lg w-full space-y-4 max-h-[90vh] overflow-y-auto shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <div className="flex items-center gap-2.5">
                <PlatformBadge
                  platform={selectedPub.platform}
                  size="sm"
                  showLabel
                />
                <h3 className="text-base font-medium text-ink">
                  Publication detail
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPub(null)}
                aria-label="Close detail"
                className="p-1.5 text-muted hover:text-ink hover:bg-paper-3 rounded-control transition-colors duration-150"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div>
                <div className="text-muted text-xs">Title</div>
                <div className="text-sm font-medium text-ink mt-0.5">
                  {selectedPub.title || "Untitled"}
                </div>
              </div>

              <div>
                <div className="text-muted text-xs">Caption / content</div>
                <div className="p-3 bg-paper rounded-control border border-rule text-ink-2 leading-relaxed whitespace-pre-wrap mt-1">
                  {selectedPub.description || "No caption text."}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="text-muted text-xs">Status</div>
                  <div className="mt-1">{getStatusBadge(selectedPub.status)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs">Attempts</div>
                  <div className="text-ink font-mono tabular-nums mt-1">
                    {selectedPub.attempt_count || 1}
                  </div>
                </div>
              </div>

              {selectedPub.external_post_id && (
                <div>
                  <div className="text-muted text-xs">External post ID</div>
                  <div className="text-accent font-mono mt-0.5">
                    {selectedPub.external_post_id}
                  </div>
                </div>
              )}

              {selectedPub.error_message && (
                <div className="p-3 bg-error-soft border border-error-border rounded-control text-error space-y-1.5">
                  <div className="font-medium flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" />
                    <span>
                      Failure explanation (
                      {selectedPub.error_code || "PUBLISH_ERROR"})
                    </span>
                  </div>
                  <div className="text-xs leading-relaxed">
                    {selectedPub.error_message}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-rule">
              <Link
                href={`/content/${selectedPub.content_id}`}
                onClick={() => setSelectedPub(null)}
                className="inline-flex items-center gap-1 text-xs text-accent hover:text-accent-hover font-medium transition-colors duration-150"
              >
                <span>Go to source content</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>

              <div className="flex items-center gap-2">
                {(selectedPub.status === "FAILED" ||
                  selectedPub.status === "REAUTH_REQUIRED") && (
                  <button
                    type="button"
                    disabled={isRetrying}
                    onClick={() => handleRetry(selectedPub.id)}
                    className="h-9 px-3.5 bg-error hover:opacity-90 text-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-opacity duration-150"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{isRetrying ? "Retrying…" : "Retry post"}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedPub(null)}
                  className="h-9 px-3.5 bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 hover:text-ink rounded-control text-xs font-medium transition-colors duration-150"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function PublishingWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-center text-muted text-sm">
          Loading publishing workspace…
        </div>
      }
    >
      <PublishingContent />
    </Suspense>
  );
}
