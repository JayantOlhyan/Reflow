"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Search,
  Video,
  Layers,
  Image as ImageIcon,
  FileText,
  Upload,
  X,
  Trash2,
  RefreshCw,
  FolderOpen,
  FileCode,
  AlertCircle,
  CheckCircle2,
  Play,
  RotateCcw,
  ArrowUpRight,
} from "lucide-react";
import { ContentItem } from "@/types";
import { api } from "@/lib/api";

export default function ContentLibraryPage() {
  const [activeTab, setActiveTab] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"file" | "text">("file");
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ContentItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadContent();
  }, [activeTab, searchQuery]);

  // Active Polling when any item is in PROCESSING state
  useEffect(() => {
    const hasProcessing = items.some(
      (i) => i.status?.toUpperCase() === "PROCESSING"
    );
    if (!hasProcessing) return;

    const interval = setInterval(async () => {
      try {
        const res = await api.getContentList({
          type: activeTab === "draft" ? undefined : activeTab,
          status: activeTab === "draft" ? "DRAFT" : undefined,
          search: searchQuery || undefined,
        });
        setItems(res.items || []);
        setTotalCount(res.total || 0);
      } catch (e) {
        console.warn("Polling error:", e);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [items, activeTab, searchQuery]);

  const loadContent = async () => {
    try {
      setLoading(true);
      const res = await api.getContentList({
        type: activeTab === "draft" ? undefined : activeTab,
        status: activeTab === "draft" ? "DRAFT" : undefined,
        search: searchQuery || undefined,
      });
      setItems(res.items || []);
      setTotalCount(res.total || 0);
    } catch (err) {
      console.warn("Failed to fetch content list:", err);
    } finally {
      setLoading(false);
    }
  };

  const tabs = [
    { id: "all", label: "All" },
    { id: "video", label: "Videos" },
    { id: "image", label: "Images" },
    { id: "pdf", label: "PDFs" },
    { id: "text", label: "Text" },
    { id: "draft", label: "Drafts" },
  ];

  const formatFileSize = (bytes?: number) => {
    if (!bytes) return null;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDuration = (seconds?: number) => {
    if (!seconds) return null;
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
      setUploadError(null);
    }
  };

  const handleUploadSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setUploadError(null);
    setIsUploading(true);

    try {
      if (uploadMode === "file") {
        if (!selectedFile) {
          throw new Error("Please select a file to upload.");
        }
        const formData = new FormData(e.currentTarget);
        const title = formData.get("title") as string;
        await api.uploadFile(selectedFile, title || selectedFile.name);
      } else {
        const formData = new FormData(e.currentTarget);
        const title = formData.get("textTitle") as string;
        const text = formData.get("textContent") as string;
        if (!text) throw new Error("Please enter text content.");
        await api.createTextContent(title || "Untitled Note", text);
      }

      setIsUploadModalOpen(false);
      setSelectedFile(null);
      await loadContent();
    } catch (err: any) {
      setUploadError(
        err.message || "Upload failed. Please verify format and size."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleReprocess = async (id: string) => {
    try {
      await api.reprocessMedia(id);
      await loadContent();
    } catch (err: any) {
      alert(`Reprocess failed: ${err.message}`);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !confirm(
        "Are you sure you want to delete this asset? Original and all generated variants will be permanently removed."
      )
    )
      return;
    try {
      await api.deleteContent(id);
      setItems(items.filter((item) => item.id !== id));
      setTotalCount((prev) => Math.max(0, prev - 1));
    } catch (err: any) {
      alert(`Delete failed: ${err.message}`);
    }
  };

  const renderAssetThumbnail = (item: ContentItem) => {
    const primaryAsset = item.assets && item.assets[0];
    const cType = (item.content_type || item.type || "").toUpperCase();
    const isProcessing = item.status?.toUpperCase() === "PROCESSING";

    const thumbVariant = item.variants?.find(
      (v) => v.variant_type === "THUMBNAIL"
    );
    const thumbUrl = thumbVariant
      ? api.getVariantUrl(item.id, thumbVariant.id)
      : null;

    if (thumbUrl) {
      return (
        <img
          src={thumbUrl}
          alt={item.title}
          className="w-full h-full object-cover"
        />
      );
    }

    if (cType === "IMAGE") {
      const assetUrl = primaryAsset
        ? api.getAssetUrl(item.id, primaryAsset.id)
        : null;
      if (assetUrl) {
        return (
          <img
            src={assetUrl}
            alt={item.title}
            className="w-full h-full object-cover"
          />
        );
      }
    }

    if (cType === "VIDEO") {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-canvas text-muted">
          <div className="w-9 h-9 rounded-full bg-paper-3 border border-rule-2 flex items-center justify-center text-ink">
            {isProcessing ? (
              <RefreshCw className="w-4 h-4 animate-spin text-accent" />
            ) : (
              <Play className="w-4 h-4 ml-0.5" />
            )}
          </div>
          <span className="text-xs text-muted font-mono mt-2 truncate max-w-[80%] px-2">
            {isProcessing
              ? "Generating variants…"
              : primaryAsset?.original_filename || "Video asset"}
          </span>
        </div>
      );
    }

    if (cType === "PDF") {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-canvas p-4 text-center">
          <FileText className="w-8 h-8 text-accent mb-1.5" strokeWidth={1.5} />
          <span className="text-xs font-medium text-ink-2 truncate max-w-full">
            {primaryAsset?.original_filename || item.title}
          </span>
          <span className="text-[11px] text-muted font-mono mt-0.5">
            PDF document
          </span>
        </div>
      );
    }

    if (cType === "TEXT") {
      return (
        <div className="w-full h-full flex flex-col justify-start bg-canvas p-4 font-mono text-xs text-ink-2 overflow-hidden leading-relaxed">
          <div className="flex items-center gap-1.5 text-accent font-medium mb-1">
            <FileCode className="w-3.5 h-3.5" />
            <span>Text note</span>
          </div>
          <p className="line-clamp-4 text-muted text-[11px]">
            {item.text_content || "Plain text content record."}
          </p>
        </div>
      );
    }

    return (
      <div className="w-full h-full flex items-center justify-center bg-canvas">
        <Layers className="w-7 h-7 text-muted opacity-50" strokeWidth={1.5} />
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Main Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            Content library
          </h1>
          <p className="text-sm text-muted mt-1">
            Ingested source media, documents, and generated aspect ratio
            variants
            {totalCount > 0 ? ` (${totalCount.toLocaleString()})` : ""}.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setSelectedFile(null);
            setUploadError(null);
            setIsUploadModalOpen(true);
          }}
          className="h-9 inline-flex items-center gap-2 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150 self-start sm:self-auto"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Upload content</span>
        </button>
      </div>

      {/* Tabs and Controls Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1 bg-paper-2 p-1 rounded-control border border-rule overflow-x-auto">
          {tabs.map((tab) => (
            <button
              type="button"
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`h-8 px-3 rounded-[6px] text-xs font-medium transition-colors duration-150 whitespace-nowrap ${
                activeTab === tab.id
                  ? "bg-paper-3 text-ink border border-rule-2"
                  : "text-muted hover:text-ink border border-transparent"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:flex-initial">
            <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search content"
              aria-label="Search content"
              className="h-9 bg-paper-2 border border-rule hover:border-rule-2 rounded-control pl-8 pr-3 text-xs text-ink placeholder-muted focus:outline-none w-full sm:w-56 transition-colors duration-150"
            />
          </div>

          <button
            type="button"
            onClick={loadContent}
            aria-label="Refresh content library"
            className="h-9 w-9 inline-flex items-center justify-center text-muted hover:text-ink rounded-control bg-paper-2 border border-rule hover:border-rule-2 transition-colors duration-150"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Grid or Empty State */}
      {loading ? (
        <div className="py-20 text-center text-xs text-muted flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin text-muted" />
          <span>Loading content library…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-20 text-center bg-paper-2 border border-dashed border-rule-2 rounded-card p-8 space-y-3">
          <FolderOpen
            className="w-9 h-9 text-muted mx-auto opacity-60"
            strokeWidth={1.5}
          />
          <h3 className="text-sm font-medium text-ink">
            No content items found
          </h3>
          <p className="text-xs text-muted max-w-sm mx-auto">
            {searchQuery
              ? "No assets match your search criteria."
              : "Your repository is empty. Upload a video, image, PDF, or text note to begin."}
          </p>
          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="h-9 inline-flex items-center gap-2 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150 mt-2"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload first asset</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {items.map((item) => {
            const primaryAsset = item.assets && item.assets[0];
            const cType = (item.content_type || item.type || "").toUpperCase();
            const statusUpper = item.status?.toUpperCase();
            const isProcessing = statusUpper === "PROCESSING";
            const isFailed = statusUpper === "FAILED";
            const variantsCount =
              item.variants?.filter((v) => v.variant_type !== "THUMBNAIL")
                .length || 0;

            return (
              <div
                key={item.id}
                className="group bg-paper-2 border border-rule hover:border-rule-2 rounded-card overflow-hidden transition-colors duration-150 flex flex-col"
              >
                <div className="relative aspect-[16/10] bg-canvas overflow-hidden border-b border-rule">
                  {renderAssetThumbnail(item)}

                  <div className="absolute top-2.5 left-2.5 flex items-center gap-1.5 bg-canvas/85 backdrop-blur-xs px-2 py-1 rounded-[6px] border border-rule-2 text-[11px] font-medium text-ink">
                    {cType === "VIDEO" && (
                      <Video className="w-3 h-3 text-accent" />
                    )}
                    {cType === "IMAGE" && (
                      <ImageIcon className="w-3 h-3 text-success" />
                    )}
                    {cType === "PDF" && (
                      <FileText className="w-3 h-3 text-warning" />
                    )}
                    {cType === "TEXT" && (
                      <FileCode className="w-3 h-3 text-info" />
                    )}
                    <span className="capitalize">{cType.toLowerCase()}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    title="Delete asset"
                    aria-label={`Delete ${item.title}`}
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-[6px] bg-canvas/85 hover:bg-error text-ink-2 hover:text-ink border border-rule transition-colors duration-150 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>

                  <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                    {isProcessing ? (
                      <span className="bg-info-soft text-info border border-info-border backdrop-blur-xs px-2 py-0.5 rounded-[6px] text-[11px] font-medium">
                        Processing…
                      </span>
                    ) : isFailed ? (
                      <button
                        type="button"
                        onClick={() => handleReprocess(item.id)}
                        className="bg-error-soft text-error border border-error-border backdrop-blur-xs px-2 py-0.5 rounded-[6px] text-[11px] font-medium flex items-center gap-1 hover:bg-error-border transition-colors duration-150"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    ) : (
                      <span className="bg-canvas/85 border border-rule backdrop-blur-xs px-2 py-0.5 rounded-[6px] text-[11px] font-mono tabular-nums text-ink-2">
                        {primaryAsset?.duration
                          ? formatDuration(primaryAsset.duration)
                          : primaryAsset?.file_size
                          ? formatFileSize(primaryAsset.file_size)
                          : "Ready"}
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <Link href={`/content/${item.id}`}>
                      <h3 className="text-sm font-medium text-ink line-clamp-1 hover:text-accent transition-colors duration-150">
                        {item.title}
                      </h3>
                    </Link>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted font-mono tabular-nums mt-1">
                      {primaryAsset?.width && primaryAsset?.height ? (
                        <span>
                          {primaryAsset.width}×{primaryAsset.height}
                        </span>
                      ) : null}
                      {primaryAsset?.fps ? (
                        <span>{primaryAsset.fps} fps</span>
                      ) : null}
                      {variantsCount > 0 ? (
                        <span className="text-success font-sans font-medium">
                          {variantsCount} variants
                        </span>
                      ) : null}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-rule flex items-center justify-between">
                    <span className="text-xs text-muted font-mono tabular-nums">
                      {item.created_at
                        ? new Date(item.created_at).toLocaleDateString()
                        : "Persisted"}
                    </span>

                    <Link
                      href={`/content/${item.id}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[6px] bg-paper-3 hover:bg-paper-4 border border-rule text-ink text-xs font-medium transition-colors duration-150"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="w-3 h-3 text-muted" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-canvas/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setIsUploadModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Ingest content asset"
            onClick={(e) => e.stopPropagation()}
            className="bg-paper-2 border border-rule-2 rounded-panel max-w-md w-full p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-ink">
                Ingest content asset
              </h3>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 text-muted hover:text-ink rounded-control hover:bg-paper-3 transition-colors duration-150"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Ingestion Mode Toggle */}
            <div className="flex items-center gap-1 p-1 bg-paper rounded-control border border-rule">
              <button
                type="button"
                onClick={() => setUploadMode("file")}
                className={`flex-1 h-8 rounded-[6px] text-xs font-medium transition-colors duration-150 ${
                  uploadMode === "file"
                    ? "bg-paper-3 text-ink border border-rule-2"
                    : "text-muted hover:text-ink border border-transparent"
                }`}
              >
                File upload
              </button>
              <button
                type="button"
                onClick={() => setUploadMode("text")}
                className={`flex-1 h-8 rounded-[6px] text-xs font-medium transition-colors duration-150 ${
                  uploadMode === "text"
                    ? "bg-paper-3 text-ink border border-rule-2"
                    : "text-muted hover:text-ink border border-transparent"
                }`}
              >
                Text / markdown
              </button>
            </div>

            {uploadError && (
              <div className="bg-error-soft border border-error-border rounded-control p-3 text-xs text-error flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              {uploadMode === "file" ? (
                <>
                  <div>
                    <label
                      htmlFor="upload-asset-title"
                      className="text-xs font-medium text-ink-2 block mb-1.5"
                    >
                      Asset title (optional)
                    </label>
                    <input
                      id="upload-asset-title"
                      type="text"
                      name="title"
                      placeholder="e.g. Masterclass Video 01"
                      className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink placeholder-muted focus:outline-none"
                    />
                  </div>

                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleFileChange}
                    accept=".mp4,.mov,.webm,.mkv,.png,.jpg,.jpeg,.webp,.pdf,.txt,.md"
                    className="hidden"
                  />

                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border border-dashed border-rule-2 hover:border-accent-border rounded-card p-6 text-center transition-colors duration-150 cursor-pointer bg-paper"
                  >
                    <Upload
                      className="w-6 h-6 text-muted mx-auto mb-2"
                      strokeWidth={1.5}
                    />
                    {selectedFile ? (
                      <div className="space-y-1">
                        <p className="text-xs font-medium text-success flex items-center justify-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{selectedFile.name}</span>
                        </p>
                        <p className="text-xs text-muted font-mono tabular-nums">
                          {formatFileSize(selectedFile.size)} ·{" "}
                          {selectedFile.type || "Binary"}
                        </p>
                      </div>
                    ) : (
                      <>
                        <p className="text-xs text-ink-2 font-medium">
                          Choose a file from disk
                        </p>
                        <p className="text-xs text-muted mt-1">
                          MP4, MOV, PNG, JPG, PDF, TXT (up to 500 MB)
                        </p>
                      </>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="upload-text-title"
                      className="text-xs font-medium text-ink-2 block mb-1.5"
                    >
                      Title
                    </label>
                    <input
                      id="upload-text-title"
                      type="text"
                      name="textTitle"
                      required
                      placeholder="e.g. Content Repurposing Strategies"
                      className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink placeholder-muted focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="upload-text-body"
                      className="text-xs font-medium text-ink-2 block mb-1.5"
                    >
                      Text / markdown body
                    </label>
                    <textarea
                      id="upload-text-body"
                      name="textContent"
                      rows={5}
                      required
                      placeholder="Write or paste your article, transcript, or ideas"
                      className="w-full bg-paper-3 border border-rule-2 rounded-control p-3 text-xs text-ink placeholder-muted focus:outline-none font-mono"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setIsUploadModalOpen(false)}
                  className="h-9 px-3.5 rounded-control text-xs font-medium text-muted hover:text-ink hover:bg-paper-3 transition-colors duration-150"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUploading}
                  className="h-9 px-4 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150 inline-flex items-center gap-1.5"
                >
                  {isUploading && (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>
                    {isUploading ? "Uploading…" : "Save content"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
