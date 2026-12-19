"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Scissors,
  AlertTriangle,
  FolderOpen,
  Calendar,
  ArrowRight,
  Clock,
  CheckCircle2,
  Bell,
} from "lucide-react";
import { api } from "@/lib/api";
import { PublicationItem, NotificationItem } from "@/types";
import { ErrorDiagnosticModal } from "@/components/ui/ErrorDiagnosticModal";
import { PlatformBadge } from "@/components/ui/SocialIcons";

export default function OverviewPage() {
  const [loading, setLoading] = useState(true);
  const [errorModal, setErrorModal] = useState<{
    open: boolean;
    message: string;
    tech?: string;
  }>({
    open: false,
    message: "",
  });
  const [overview, setOverview] = useState<{
    metrics: {
      total: number;
      published: number;
      scheduled: number;
      failed: number;
    };
    recent_activity: any[];
  }>({
    metrics: { total: 0, published: 0, scheduled: 0, failed: 0 },
    recent_activity: [],
  });

  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [publications, setPublications] = useState<PublicationItem[]>([]);

  async function loadData() {
    try {
      setLoading(true);
      const [data, notifRes, pubRes] = await Promise.all([
        api.getOverview(),
        api.getNotifications(10),
        api.getPublications(),
      ]);
      setOverview(data);
      setNotifications(notifRes.items || []);
      setPublications(pubRes.items || []);
    } catch (err: any) {
      console.warn("Could not load overview from server:", err);
      setErrorModal({
        open: true,
        message:
          "Unable to connect to Reflow API server. Processing queue metrics could not be retrieved.",
        tech: err.message || String(err),
      });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  const metrics = overview.metrics;
  const failedPubs = publications.filter(
    (p) => p.status === "FAILED" || p.status === "REAUTH_REQUIRED"
  );
  const pendingApprovals = publications.filter(
    (p) => p.status === "DRAFT" || p.error_code === "GOVERNANCE_WARNING"
  );
  const upcomingScheduled = publications
    .filter((p) => p.status === "SCHEDULED")
    .slice(0, 5);
  const recentPublished = publications
    .filter((p) => p.status === "PUBLISHED")
    .slice(0, 5);

  return (
    <>
      {/* Error Diagnostic Modal */}
      <ErrorDiagnosticModal
        isOpen={errorModal.open}
        onClose={() => setErrorModal({ open: false, message: "" })}
        onRetry={loadData}
        title="Dashboard Sync Failed"
        userMessage={errorModal.message}
        technicalError={errorModal.tech}
      />

      <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Overview
          </h1>
          <p className="text-sm text-muted mt-1">
            Pipeline status, scheduled dispatches, and recent releases.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/repurpose"
            className="h-9 inline-flex items-center gap-2 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-[13px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.98]"
          >
            <Scissors className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>Repurpose media</span>
          </Link>
          <Link
            href="/content"
            className="h-9 inline-flex items-center gap-2 px-4 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule-2 text-ink text-[13px] font-medium transition-colors duration-150"
          >
            <FolderOpen className="w-3.5 h-3.5 text-ink-2" strokeWidth={1.6} />
            <span>Content library</span>
          </Link>
        </div>
      </div>

      {/* Live Telemetry Strip */}
      <section aria-label="Pipeline telemetry" className="space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-5 rounded-card bg-paper-2 border border-rule space-y-1.5">
            <div className="text-xs text-muted font-medium">Content items</div>
            <div className="text-3xl font-medium text-ink font-mono tabular-nums tracking-[-0.02em]">
              {loading ? "—" : metrics.total.toLocaleString()}
            </div>
          </div>
          <div className="p-5 rounded-card bg-paper-2 border border-rule space-y-1.5">
            <div className="text-xs text-muted font-medium">Published</div>
            <div className="text-3xl font-medium text-success font-mono tabular-nums tracking-[-0.02em]">
              {loading ? "—" : metrics.published.toLocaleString()}
            </div>
          </div>
          <div className="p-5 rounded-card bg-paper-2 border border-rule space-y-1.5">
            <div className="text-xs text-muted font-medium">
              Scheduled queue
            </div>
            <div className="text-3xl font-medium text-accent font-mono tabular-nums tracking-[-0.02em]">
              {loading ? "—" : metrics.scheduled.toLocaleString()}
            </div>
          </div>
          <div className="p-5 rounded-card bg-paper-2 border border-rule space-y-1.5">
            <div className="text-xs text-muted font-medium">
              Failed dispatches
            </div>
            <div
              className={`text-3xl font-medium font-mono tabular-nums tracking-[-0.02em] ${
                metrics.failed > 0 ? "text-error" : "text-ink"
              }`}
            >
              {loading ? "—" : metrics.failed.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Needs Attention Callout */}
        {(failedPubs.length > 0 || pendingApprovals.length > 0) && (
          <div className="bg-error-soft border border-error-border rounded-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-error flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span className="tabular-nums">
                  Needs attention ({failedPubs.length + pendingApprovals.length})
                </span>
              </h2>
              <Link
                href="/approvals"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:text-accent transition-colors duration-150"
              >
                <span>Review approvals</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {failedPubs.map((p) => (
                <div
                  key={p.id}
                  className="p-3 bg-paper rounded-control border border-error-border flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <PlatformBadge platform={p.platform} size="sm" />
                    <div className="min-w-0">
                      <div className="font-medium text-ink truncate">
                        {p.title || p.id}
                      </div>
                      <div className="text-error text-xs mt-0.5 truncate">
                        {p.error_message || "Publishing failed."}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/publishing?id=${p.id}`}
                    className="h-7 px-2.5 inline-flex items-center gap-1 bg-paper-3 hover:bg-paper-4 border border-rule-2 text-ink rounded-control font-medium whitespace-nowrap transition-colors duration-150 shrink-0"
                  >
                    <span>Retry</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Operational Split */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Queue & Releases */}
        <section className="lg:col-span-2 bg-paper-2 border border-rule rounded-card overflow-hidden flex flex-col">
          <div className="px-5 h-12 border-b border-rule flex items-center justify-between">
            <h2 className="text-sm font-medium text-ink">
              Publishing queue &amp; recent releases
            </h2>
            <Link
              href="/calendar"
              className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink transition-colors duration-150"
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>View calendar</span>
            </Link>
          </div>

          <div className="divide-y divide-rule flex-1">
            {loading ? (
              <div className="p-6 text-sm text-muted">
                Loading publishing queue…
              </div>
            ) : upcomingScheduled.length === 0 && recentPublished.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <p className="text-sm text-ink-2">
                  No scheduled or published releases yet.
                </p>
                <p className="text-xs text-muted">
                  Create clips or posts in Repurpose Studio to queue your first
                  dispatch.
                </p>
                <div className="pt-2">
                  <Link
                    href="/repurpose"
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule-2 text-xs font-medium text-ink transition-colors duration-150"
                  >
                    <Scissors className="w-3.5 h-3.5" />
                    <span>Open Repurpose Studio</span>
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {upcomingScheduled.map((pub) => (
                  <Link
                    key={pub.id}
                    href={`/publishing?id=${pub.id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-paper-3/60 transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBadge platform={pub.platform} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink truncate">
                          {pub.title || `Publication ${pub.id}`}
                        </div>
                        <div className="text-xs text-muted font-mono tabular-nums mt-0.5">
                          {pub.scheduled_at
                            ? new Date(pub.scheduled_at).toLocaleString()
                            : "Queued"}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-accent-soft text-accent border border-accent-border shrink-0">
                      <Clock className="w-3 h-3" />
                      <span>Scheduled</span>
                    </span>
                  </Link>
                ))}

                {recentPublished.map((pub) => (
                  <Link
                    key={pub.id}
                    href={`/publishing?id=${pub.id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-paper-3/60 transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBadge platform={pub.platform} size="sm" />
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-ink truncate">
                          {pub.title || `Publication ${pub.id}`}
                        </div>
                        <div className="text-xs text-muted font-mono tabular-nums mt-0.5">
                          {pub.published_at
                            ? new Date(pub.published_at).toLocaleString()
                            : "Published"}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-success-soft text-success border border-success-border shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Published</span>
                    </span>
                  </Link>
                ))}
              </>
            )}
          </div>
        </section>

        {/* Recent Activity */}
        <section className="bg-paper-2 border border-rule rounded-card overflow-hidden flex flex-col">
          <div className="px-5 h-12 border-b border-rule flex items-center justify-between">
            <h2 className="text-sm font-medium text-ink">Recent activity</h2>
            <Link
              href="/system"
              className="text-xs text-muted hover:text-ink transition-colors duration-150"
            >
              Diagnostics
            </Link>
          </div>

          <div className="divide-y divide-rule flex-1">
            {loading ? (
              <div className="p-5 text-sm text-muted">Loading activity…</div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-muted space-y-2">
                <Bell
                  className="w-6 h-6 mx-auto opacity-40"
                  strokeWidth={1.5}
                />
                <p className="text-xs">No recent events recorded.</p>
              </div>
            ) : (
              notifications.slice(0, 6).map((item) => (
                <div key={item.id} className="px-5 py-3.5 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-ink truncate">
                      {item.title}
                    </span>
                    <span className="text-xs text-muted font-mono tabular-nums shrink-0">
                      {new Date(item.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                    {item.message}
                  </p>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
      </div>
    </>
  );
}
