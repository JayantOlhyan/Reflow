"use client";

import React, { useState, useEffect } from "react";
import {
  Share2,
  AlertCircle,
  RefreshCw,
  CheckCircle2,
  Lock,
  Plus,
  Radio,
  Folder,
  Trash2,
  Zap,
  X,
} from "lucide-react";
import { PlatformConnectionItem, InboundSourceItem } from "@/types";
import { api } from "@/lib/api";
import { PlatformBadge } from "@/components/ui/SocialIcons";

export default function ConnectionsPage() {
  const [activeTab, setActiveTab] = useState<"destinations" | "sources">(
    "destinations"
  );
  const [connections, setConnections] = useState<PlatformConnectionItem[]>([]);
  const [sources, setSources] = useState<InboundSourceItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Inbound Source Modal
  const [isSourceModalOpen, setIsSourceModalOpen] = useState(false);
  const [sourceName, setSourceName] = useState("");
  const [sourceType, setSourceType] = useState("PODCAST_RSS");
  const [sourceFeedUrl, setSourceFeedUrl] = useState("");
  const [sourceFolderPath, setSourceFolderPath] = useState("");
  const [isSavingSource, setIsSavingSource] = useState(false);

  const loadData = async () => {
    try {
      setLoading(true);
      const [connRes, srcRes] = await Promise.all([
        api.getPlatformConnections(),
        api.getInboundSources(),
      ]);
      setConnections(connRes.items || []);
      setSources(srcRes || []);
    } catch {
      setNotification({
        type: "error",
        message: "Failed to load connections data.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const connectedPlatform = params.get("connected");
      if (connectedPlatform) {
        setNotification({
          type: "success",
          message: `Successfully connected ${connectedPlatform.toUpperCase()} account.`,
        });
        window.history.replaceState({}, "", window.location.pathname);
      } else if (params.get("error")) {
        setNotification({
          type: "error",
          message: `OAuth authorization error: ${params.get("error")}`,
        });
        window.history.replaceState({}, "", window.location.pathname);
      }
    }
  }, []);

  const handleConnectPlatform = async (platform: string) => {
    try {
      setActionLoading(platform);
      const res = await api.startPlatformOAuth(platform);
      if (res.authorization_url) {
        window.location.href = res.authorization_url;
      }
    } catch (err: any) {
      setNotification({
        type: "error",
        message:
          err.message || `Failed to initiate ${platform} OAuth consent.`,
      });
      setActionLoading(null);
    }
  };

  const handleDisconnect = async (connectionId: string) => {
    if (!confirm("Are you sure you want to disconnect this platform account?"))
      return;
    try {
      setActionLoading(connectionId);
      await api.disconnectConnection(connectionId);
      setNotification({
        type: "success",
        message: "Account disconnected successfully.",
      });
      await loadData();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to disconnect account.",
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handlePollSource = async (sourceId: string) => {
    try {
      setActionLoading(`poll_${sourceId}`);
      const res = await api.pollInboundSource(sourceId);
      setNotification({
        type: "success",
        message: `Polled successfully. Ingested ${res.new_items_count || 0} new item(s).`,
      });
      await loadData();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Polling failed.",
      });
    } finally {
      setActionLoading(null);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    if (!confirm("Are you sure you want to delete this inbound source?"))
      return;
    try {
      await api.deleteInboundSource(sourceId);
      setSources((prev) => prev.filter((s) => s.id !== sourceId));
      setNotification({ type: "success", message: "Inbound source removed." });
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to delete source.",
      });
    }
  };

  const handleCreateSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceName.trim()) return;

    setIsSavingSource(true);
    try {
      const cfg: Record<string, any> = {};
      if (sourceType === "PODCAST_RSS") {
        cfg.feed_url = sourceFeedUrl;
      } else if (
        sourceType === "LOCAL_FOLDER" ||
        sourceType === "CLOUD_FOLDER"
      ) {
        cfg.folder_path = sourceFolderPath;
      }

      await api.createInboundSource({
        name: sourceName,
        source_type: sourceType,
        config: cfg,
        is_active: true,
      });

      setNotification({
        type: "success",
        message: `Added source '${sourceName}' successfully.`,
      });
      setIsSourceModalOpen(false);
      setSourceName("");
      setSourceFeedUrl("");
      setSourceFolderPath("");
      await loadData();
    } catch (err: any) {
      setNotification({
        type: "error",
        message: err.message || "Failed to create source.",
      });
    } finally {
      setIsSavingSource(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Connections &amp; channels
          </h1>
          <p className="text-sm text-muted mt-1">
            Manage outbound publishing destinations and automated inbound content
            sources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="h-9 text-xs text-success font-medium bg-success-soft px-3 rounded-control border border-success-border inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5" />
            <span>AES-256 encrypted at rest</span>
          </span>
          {activeTab === "sources" && (
            <button
              type="button"
              onClick={() => setIsSourceModalOpen(true)}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add inbound source</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-rule pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("destinations")}
          className={`h-9 inline-flex items-center gap-2 px-3.5 rounded-control text-xs font-medium transition-colors duration-150 ${
            activeTab === "destinations"
              ? "bg-paper-3 text-ink border border-rule-2"
              : "text-muted hover:text-ink hover:bg-paper-2 border border-transparent"
          }`}
        >
          <Share2 className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            Outbound destinations ({connections.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("sources")}
          className={`h-9 inline-flex items-center gap-2 px-3.5 rounded-control text-xs font-medium transition-colors duration-150 ${
            activeTab === "sources"
              ? "bg-paper-3 text-ink border border-rule-2"
              : "text-muted hover:text-ink hover:bg-paper-2 border border-transparent"
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span className="tabular-nums">
            Inbound sources ({sources.length})
          </span>
        </button>
      </div>

      {/* Notifications */}
      {notification && (
        <div
          className={`p-3.5 rounded-card flex items-center justify-between border ${
            notification.type === "success"
              ? "bg-success-soft border-success-border text-success"
              : "bg-error-soft border-error-border text-error"
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-medium">
            {notification.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notification.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotification(null)}
            className="text-xs hover:underline opacity-80"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Outbound Destinations Tab */}
      {activeTab === "destinations" && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {loading ? (
            <div className="col-span-full py-12 text-center text-muted">
              <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-muted" />
              <p className="text-sm">Loading destinations…</p>
            </div>
          ) : (
            connections.map((conn) => {
              const isConnected = conn.status === "CONNECTED";
              const oauthReady = conn.oauth_implemented !== false;
              const implStatus = conn.implementation_status || "placeholder";
              const isPlaceholder =
                implStatus === "placeholder" || !oauthReady;
              const statusLabel = isPlaceholder
                ? "Placeholder"
                : conn.live_verified
                ? "Live verified"
                : implStatus === "implemented"
                ? "Implemented (unverified)"
                : "Partial (unverified)";
              const statusTone = isPlaceholder
                ? "bg-paper-3 text-muted border-rule"
                : conn.live_verified
                ? "bg-success-soft text-success border-success-border"
                : "bg-warning-soft text-warning border-warning-border";

              return (
                <div
                  key={conn.id}
                  className={`bg-paper-2 border rounded-card p-5 space-y-4 transition-colors duration-150 ${
                    isConnected ? "border-success-border" : "border-rule"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <PlatformBadge platform={conn.platform} size="lg" />
                      <div className="min-w-0">
                        <h3 className="text-sm font-medium text-ink truncate">
                          {conn.name}
                        </h3>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isConnected ? "bg-success" : "bg-muted"
                            }`}
                          />
                          <span className="text-xs text-muted">
                            {isConnected
                              ? "Connected"
                              : isPlaceholder
                              ? "Unavailable"
                              : "Not connected"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isConnected ? (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(conn.id)}
                        disabled={actionLoading === conn.id}
                        className="h-8 px-2.5 rounded-control text-xs font-medium bg-error-soft hover:bg-error-border text-error border border-error-border transition-colors duration-150 shrink-0"
                      >
                        Disconnect
                      </button>
                    ) : !oauthReady ? (
                      <button
                        type="button"
                        disabled
                        title={
                          conn.limitations?.[0] ||
                          "OAuth integration is not implemented yet."
                        }
                        className="h-8 px-3 rounded-control text-xs font-medium bg-paper-3 text-muted border border-rule shrink-0"
                      >
                        Unavailable
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleConnectPlatform(conn.platform)}
                        disabled={actionLoading === conn.platform}
                        className="h-8 px-3 rounded-control text-xs font-medium bg-primary-fill hover:bg-primary-fill-hover text-primary-ink transition-colors duration-150 inline-flex items-center gap-1.5 shrink-0"
                      >
                        {actionLoading === conn.platform && (
                          <RefreshCw className="w-3 h-3 animate-spin" />
                        )}
                        <span>Connect</span>
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`px-2 py-0.5 rounded-keycap text-xs font-medium border ${statusTone}`}
                    >
                      {statusLabel}
                    </span>
                    {(conn.capabilities || []).map((cap) => (
                      <span
                        key={cap}
                        className="px-2 py-0.5 rounded-keycap text-xs font-mono bg-paper-3 text-ink-2 border border-rule"
                      >
                        {cap.replace("_", " ")}
                      </span>
                    ))}
                  </div>

                  {conn.limitations && conn.limitations.length > 0 && (
                    <p className="text-xs text-muted leading-relaxed">
                      {conn.limitations[0]}
                    </p>
                  )}

                  {isConnected && conn.account_name && (
                    <div className="bg-paper border border-rule rounded-control px-3 py-2 flex items-center justify-between text-xs">
                      <span className="text-muted">Account</span>
                      <span className="font-mono font-medium text-ink truncate max-w-[180px]">
                        {conn.account_name}
                      </span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Inbound Sources Tab */}
      {activeTab === "sources" && (
        <div className="space-y-4">
          {sources.length === 0 ? (
            <div className="text-center py-16 bg-paper-2 border border-rule rounded-card p-8 space-y-4">
              <div className="w-11 h-11 rounded-control bg-paper-3 border border-rule-2 flex items-center justify-center mx-auto text-muted">
                <Radio className="w-5 h-5" strokeWidth={1.6} />
              </div>
              <div>
                <h3 className="text-base font-medium text-ink">
                  No inbound sources added yet
                </h3>
                <p className="text-xs text-muted max-w-md mx-auto mt-1">
                  Add a Podcast RSS feed or folder watcher to automatically
                  ingest episodes into Reflow without manual uploading.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSourceModalOpen(true)}
                className="h-9 inline-flex items-center gap-1.5 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add first inbound source</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sources.map((src) => {
                const isPolling = actionLoading === `poll_${src.id}`;
                return (
                  <div
                    key={src.id}
                    className="p-5 rounded-card bg-paper-2 border border-rule hover:border-rule-2 transition-colors duration-150 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule flex items-center justify-center text-accent shrink-0">
                          {src.source_type === "PODCAST_RSS" ? (
                            <Radio className="w-4 h-4" strokeWidth={1.6} />
                          ) : (
                            <Folder className="w-4 h-4" strokeWidth={1.6} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-medium text-ink truncate">
                            {src.name}
                          </h3>
                          <span className="text-xs text-muted font-mono">
                            {src.source_type}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePollSource(src.id)}
                          disabled={isPolling}
                          className="h-8 inline-flex items-center gap-1.5 px-3 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule-2 text-ink text-xs font-medium transition-colors duration-150"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${
                              isPolling ? "animate-spin" : ""
                            }`}
                          />
                          <span>{isPolling ? "Polling…" : "Poll now"}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSource(src.id)}
                          aria-label={`Delete ${src.name}`}
                          className="h-8 w-8 inline-flex items-center justify-center rounded-control text-muted hover:text-error hover:bg-paper-3 border border-transparent hover:border-rule transition-colors duration-150"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="bg-paper border border-rule rounded-control p-3 text-xs space-y-1">
                      {src.source_type === "PODCAST_RSS" && (
                        <div className="truncate text-ink-2">
                          <span className="text-muted mr-1.5">RSS URL:</span>
                          <span className="font-mono">
                            {src.config?.feed_url || "None"}
                          </span>
                        </div>
                      )}
                      {(src.source_type === "LOCAL_FOLDER" ||
                        src.source_type === "CLOUD_FOLDER") && (
                        <div className="truncate text-ink-2">
                          <span className="text-muted mr-1.5">Watch path:</span>
                          <span className="font-mono">
                            {src.config?.folder_path || "None"}
                          </span>
                        </div>
                      )}
                      <div className="text-xs text-muted flex items-center justify-between pt-1">
                        <span className="tabular-nums">
                          Last polled:{" "}
                          {src.last_polled_at
                            ? new Date(src.last_polled_at).toLocaleString()
                            : "Never"}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-success">
                          <span className="w-1.5 h-1.5 rounded-full bg-success" />
                          Active polling (5m)
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Inbound Source Modal */}
      {isSourceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-canvas/75 backdrop-blur-sm"
          onClick={() => setIsSourceModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Add inbound content source"
            onClick={(e) => e.stopPropagation()}
            className="bg-paper-2 border border-rule-2 rounded-panel w-full max-w-lg p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-rule pb-3">
              <h3 className="text-base font-medium text-ink">
                Add inbound content source
              </h3>
              <button
                type="button"
                onClick={() => setIsSourceModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-control text-muted hover:text-ink hover:bg-paper-3 transition-colors duration-150"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSource} className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="source-name-input"
                  className="text-xs font-medium text-ink-2"
                >
                  Source name
                </label>
                <input
                  id="source-name-input"
                  type="text"
                  required
                  placeholder="e.g. The Tim Ferriss Show RSS"
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  className="w-full h-10 px-3 rounded-control bg-paper-3 border border-rule-2 text-ink text-xs placeholder-muted focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="source-type-select"
                  className="text-xs font-medium text-ink-2"
                >
                  Source type
                </label>
                <select
                  id="source-type-select"
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value)}
                  className="w-full h-10 px-3 rounded-control bg-paper-3 border border-rule-2 text-ink text-xs focus:outline-none"
                >
                  <option value="PODCAST_RSS">
                    Podcast RSS Feed (Audio/iTunes)
                  </option>
                  <option value="LOCAL_FOLDER">
                    Local Folder Watcher (Drop directory)
                  </option>
                  <option value="CLOUD_FOLDER">
                    Cloud Storage Watcher (S3 / Drive)
                  </option>
                </select>
              </div>

              {sourceType === "PODCAST_RSS" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="source-feed-input"
                    className="text-xs font-medium text-ink-2"
                  >
                    Public podcast RSS feed URL
                  </label>
                  <input
                    id="source-feed-input"
                    type="url"
                    required
                    placeholder="https://feeds.buzzsprout.com/123456.rss"
                    value={sourceFeedUrl}
                    onChange={(e) => setSourceFeedUrl(e.target.value)}
                    className="w-full h-10 px-3 rounded-control bg-paper-3 border border-rule-2 text-ink text-xs placeholder-muted focus:outline-none"
                  />
                </div>
              )}

              {(sourceType === "LOCAL_FOLDER" ||
                sourceType === "CLOUD_FOLDER") && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="source-path-input"
                    className="text-xs font-medium text-ink-2"
                  >
                    Folder watch path
                  </label>
                  <input
                    id="source-path-input"
                    type="text"
                    required
                    placeholder="/path/to/watch_folder"
                    value={sourceFolderPath}
                    onChange={(e) => setSourceFolderPath(e.target.value)}
                    className="w-full h-10 px-3 rounded-control bg-paper-3 border border-rule-2 text-ink text-xs placeholder-muted focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setIsSourceModalOpen(false)}
                  className="h-9 px-3.5 rounded-control bg-paper-3 hover:bg-paper-4 border border-rule text-ink-2 hover:text-ink text-xs font-medium transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSource}
                  className="h-9 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150"
                >
                  {isSavingSource ? "Saving…" : "Add source"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
