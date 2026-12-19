"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  Check,
  CheckSquare,
  Square,
  RefreshCw,
  Filter,
} from "lucide-react";
import { PublicationItem } from "@/types";
import { api } from "@/lib/api";
import { PlatformBadge } from "@/components/ui/SocialIcons";

export default function ApprovalsPage() {
  const [publications, setPublications] = useState<PublicationItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [isBulkConfirmOpen, setIsBulkConfirmOpen] = useState<boolean>(false);
  const [isApproving, setIsApproving] = useState<boolean>(false);
  const [filterPlatform, setFilterPlatform] = useState<string>("all");

  useEffect(() => {
    loadApprovals();
  }, [filterPlatform]);

  const loadApprovals = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await api.getPublications();
      let items = res.items || [];

      // Filter to items needing review/approval (DRAFT or SCHEDULED)
      items = items.filter(
        (p) =>
          p.status === "DRAFT" ||
          p.status === "SCHEDULED" ||
          p.error_code === "GOVERNANCE_WARNING"
      );
      if (filterPlatform !== "all") {
        items = items.filter(
          (p) => p.platform.toLowerCase() === filterPlatform.toLowerCase()
        );
      }
      setPublications(items);
      setSelectedIds([]);
    } catch (err: any) {
      setError(err.message || "Failed to load approval items");
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedIds.length === publications.length) {
      setSelectedIds([]);
    } else {
      // Filter out any BLOCKED items from bulk selection
      const safeIds = publications
        .filter((p) => p.error_code !== "GOVERNANCE_BLOCKED")
        .map((p) => p.id);
      setSelectedIds(safeIds);
    }
  };

  const handleSingleApprove = async (pubId: string) => {
    try {
      setIsApproving(true);
      await api.approvePublication(pubId);
      setPublications((prev) => prev.filter((p) => p.id !== pubId));
      setSelectedIds((prev) => prev.filter((i) => i !== pubId));
    } catch (e: any) {
      alert(`Approval failed: ${e.message}`);
    } finally {
      setIsApproving(false);
    }
  };

  const handleBulkApprove = async () => {
    if (selectedIds.length === 0) return;
    try {
      setIsApproving(true);
      await api.approveBatchPublications(selectedIds);
      setIsBulkConfirmOpen(false);
      loadApprovals();
    } catch (e: any) {
      alert(`Bulk approval failed: ${e.message}`);
    } finally {
      setIsApproving(false);
    }
  };

  const platformLabels: Record<string, string> = {
    all: "All platforms",
    linkedin: "LinkedIn",
    instagram: "Instagram",
    x: "X",
    youtube: "YouTube",
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Approvals
          </h1>
          <p className="text-sm text-muted mt-1">
            Review and sign off on pending content, clips, carousels, and
            scheduled publications before release.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setIsBulkConfirmOpen(true)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium transition-colors duration-150 inline-flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                Approve ({selectedIds.length})
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={loadApprovals}
            className="h-9 px-3 text-ink-2 hover:text-ink bg-paper-3 hover:bg-paper-4 border border-rule-2 rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            title="Refresh list"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-paper-2 border border-rule rounded-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-muted" />
          <span className="text-muted font-medium mr-1">Platform</span>
          {["all", "linkedin", "instagram", "x", "youtube"].map((plat) => (
            <button
              type="button"
              key={plat}
              onClick={() => setFilterPlatform(plat)}
              className={`h-8 px-3 rounded-control font-medium text-xs transition-colors duration-150 ${
                filterPlatform === plat
                  ? "bg-paper-3 text-ink border border-rule-2"
                  : "text-muted hover:text-ink hover:bg-paper-3/60 border border-transparent"
              }`}
            >
              {platformLabels[plat]}
            </button>
          ))}
        </div>

        {publications.length > 0 && (
          <button
            type="button"
            onClick={handleSelectAll}
            className="text-xs text-ink-2 hover:text-ink inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            {selectedIds.length === publications.length ? (
              <CheckSquare className="w-4 h-4 text-accent" />
            ) : (
              <Square className="w-4 h-4 text-muted" />
            )}
            <span>Select all safe items</span>
          </button>
        )}
      </div>

      {/* Approval List */}
      {loading ? (
        <div className="py-16 text-center text-muted text-sm">
          Loading approval queue…
        </div>
      ) : error ? (
        <div className="py-12 text-center text-error text-sm">{error}</div>
      ) : publications.length === 0 ? (
        <div className="py-16 text-center bg-paper-2 border border-rule rounded-card p-8">
          <ShieldCheck
            className="w-10 h-10 text-success mx-auto mb-3 opacity-70"
            strokeWidth={1.5}
          />
          <h3 className="text-base font-medium text-ink">All clear</h3>
          <p className="text-xs text-muted mt-1">
            No publications currently pending review or approval.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {publications.map((pub) => {
            const isSelected = selectedIds.includes(pub.id);
            const isBlocked = pub.error_code === "GOVERNANCE_BLOCKED";

            return (
              <div
                key={pub.id}
                className={`p-4 rounded-card border transition-colors duration-150 flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                  isSelected
                    ? "bg-paper-3 border-accent-border"
                    : "bg-paper-2 border-rule"
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <button
                    type="button"
                    disabled={isBlocked}
                    onClick={() => handleToggleSelect(pub.id)}
                    aria-label={`Select ${pub.title || pub.id}`}
                    className="mt-1 text-muted hover:text-ink"
                  >
                    {isSelected ? (
                      <CheckSquare className="w-4 h-4 text-accent" />
                    ) : (
                      <Square className="w-4 h-4 text-muted" />
                    )}
                  </button>

                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2.5">
                      <PlatformBadge platform={pub.platform} size="sm" showLabel />
                      <span className="text-sm font-medium text-ink truncate">
                        {pub.title || `Publication ${pub.id}`}
                      </span>
                    </div>
                    <p className="text-xs text-ink-2 line-clamp-2">
                      {pub.description || "No description provided."}
                    </p>

                    {pub.scheduled_at && (
                      <div className="text-xs text-muted font-mono tabular-nums">
                        Scheduled:{" "}
                        {new Date(pub.scheduled_at).toLocaleString()}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                  <Link
                    href={`/content/${pub.content_id}`}
                    className="h-8 px-3 inline-flex items-center text-xs font-medium text-ink-2 hover:text-ink bg-paper-3 hover:bg-paper-4 border border-rule rounded-control transition-colors duration-150"
                  >
                    Inspect source
                  </Link>

                  <button
                    type="button"
                    disabled={isApproving || isBlocked}
                    onClick={() => handleSingleApprove(pub.id)}
                    className="h-8 px-3.5 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium transition-colors duration-150 inline-flex items-center gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Bulk Approval Confirmation Modal */}
      {isBulkConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsBulkConfirmOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Approve multiple items"
            onClick={(e) => e.stopPropagation()}
            className="bg-paper-2 border border-rule-2 rounded-panel p-6 max-w-md w-full space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-medium text-ink">
              Approve multiple items
            </h3>
            <p className="text-xs text-ink-2 leading-relaxed">
              Confirm approval for{" "}
              <strong className="text-ink font-mono tabular-nums">
                {selectedIds.length}
              </strong>{" "}
              selected items for publishing.
            </p>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setIsBulkConfirmOpen(false)}
                className="h-9 px-3.5 text-xs font-medium text-muted hover:text-ink rounded-control hover:bg-paper-3 transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isApproving}
                onClick={handleBulkApprove}
                className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium transition-colors duration-150"
              >
                {isApproving
                  ? "Approving…"
                  : `Approve ${selectedIds.length} items`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
