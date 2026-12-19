"use client";

import React, { useState } from "react";
import {
  X,
  Video,
  FileText,
  Scissors,
  Layers,
  Upload,
  AlertCircle,
  ArrowLeft,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

interface QuickCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function QuickCreateModal({
  isOpen,
  onClose,
}: QuickCreateModalProps) {
  const [activeMode, setActiveMode] = useState<
    "menu" | "upload_file" | "add_text"
  >("menu");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [textTitle, setTextTitle] = useState("");
  const [textContent, setTextContent] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  if (!isOpen) return null;

  const handleFileUpload = async () => {
    if (!selectedFile) return;
    try {
      setIsUploading(true);
      setError(null);
      const res = await api.uploadFile(selectedFile);
      onClose();
      router.push(`/content/${res.id}`);
    } catch (e: any) {
      setError(e.message || "Upload failed");
    } finally {
      setIsUploading(false);
    }
  };

  const handleTextUpload = async () => {
    if (!textTitle.trim() || !textContent.trim()) return;
    try {
      setIsUploading(true);
      setError(null);
      const res = await api.createTextContent(textTitle, textContent);
      onClose();
      router.push(`/content/${res.id}`);
    } catch (e: any) {
      setError(e.message || "Failed to create text note");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-canvas/75 backdrop-blur-sm p-4 flex justify-center items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Create new content"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-paper-2 border border-rule-2 rounded-panel shadow-2xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-5 h-14 border-b border-rule flex items-center justify-between">
          <h3 className="text-base font-medium text-ink">Create new content</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 text-muted hover:text-ink hover:bg-paper-3 rounded-control transition-colors duration-150"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5">
          {error && (
            <div className="mb-4 p-3 bg-error-soft border border-error-border rounded-control text-error text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {activeMode === "menu" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setActiveMode("upload_file")}
                className="p-4 rounded-card border border-rule bg-paper hover:bg-paper-3 hover:border-rule-2 text-left transition-colors duration-150 group"
              >
                <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule text-ink-2 group-hover:text-accent flex items-center justify-center mb-3 transition-colors duration-150">
                  <Video className="w-4 h-4" strokeWidth={1.6} />
                </div>
                <h4 className="text-sm font-medium text-ink">Upload media</h4>
                <p className="text-xs text-muted mt-1">
                  Video (MP4, MOV), image, or PDF
                </p>
              </button>

              <button
                type="button"
                onClick={() => setActiveMode("add_text")}
                className="p-4 rounded-card border border-rule bg-paper hover:bg-paper-3 hover:border-rule-2 text-left transition-colors duration-150 group"
              >
                <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule text-ink-2 group-hover:text-accent flex items-center justify-center mb-3 transition-colors duration-150">
                  <FileText className="w-4 h-4" strokeWidth={1.6} />
                </div>
                <h4 className="text-sm font-medium text-ink">Add text note</h4>
                <p className="text-xs text-muted mt-1">
                  Direct script, post draft, or markdown
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/repurpose");
                }}
                className="p-4 rounded-card border border-rule bg-paper hover:bg-paper-3 hover:border-rule-2 text-left transition-colors duration-150 group"
              >
                <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule text-ink-2 group-hover:text-accent flex items-center justify-center mb-3 transition-colors duration-150">
                  <Scissors className="w-4 h-4" strokeWidth={1.6} />
                </div>
                <h4 className="text-sm font-medium text-ink">Generate clips</h4>
                <p className="text-xs text-muted mt-1">
                  Extract short-form clips from video
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  router.push("/carousel");
                }}
                className="p-4 rounded-card border border-rule bg-paper hover:bg-paper-3 hover:border-rule-2 text-left transition-colors duration-150 group"
              >
                <div className="w-9 h-9 rounded-control bg-paper-3 border border-rule text-ink-2 group-hover:text-accent flex items-center justify-center mb-3 transition-colors duration-150">
                  <Layers className="w-4 h-4" strokeWidth={1.6} />
                </div>
                <h4 className="text-sm font-medium text-ink">
                  Generate carousel
                </h4>
                <p className="text-xs text-muted mt-1">
                  Design multi-slide PDF or PNG decks
                </p>
              </button>
            </div>
          ) : activeMode === "upload_file" ? (
            <div className="space-y-4">
              <div className="border border-dashed border-rule-2 hover:border-accent-border rounded-card p-8 text-center bg-paper transition-colors duration-150">
                <input
                  type="file"
                  id="quick-file-input"
                  className="hidden"
                  accept="video/*,image/*,application/pdf"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                />
                <label htmlFor="quick-file-input" className="cursor-pointer block">
                  <Upload
                    className="w-8 h-8 mx-auto text-muted mb-2"
                    strokeWidth={1.5}
                  />
                  <p className="text-sm font-medium text-ink">
                    {selectedFile
                      ? selectedFile.name
                      : "Choose video, image, or PDF"}
                  </p>
                  <p className="text-xs text-muted mt-1">
                    Max file size: 500 MB
                  </p>
                </label>
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => setActiveMode("menu")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-muted hover:text-ink rounded-control transition-colors duration-150"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={!selectedFile || isUploading}
                  onClick={handleFileUpload}
                  className="h-9 px-4 text-xs font-medium bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control transition-colors duration-150"
                >
                  {isUploading ? "Uploading…" : "Upload content"}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="quick-create-title"
                  className="block text-xs font-medium text-ink-2 mb-1.5"
                >
                  Title
                </label>
                <input
                  id="quick-create-title"
                  type="text"
                  value={textTitle}
                  onChange={(e) => setTextTitle(e.target.value)}
                  placeholder="e.g. 5 Content Strategy Principles for 2026"
                  className="w-full h-10 px-3 bg-paper-3 border border-rule-2 rounded-control text-sm text-ink placeholder-muted focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="quick-create-body"
                  className="block text-xs font-medium text-ink-2 mb-1.5"
                >
                  Content body
                </label>
                <textarea
                  id="quick-create-body"
                  rows={5}
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  placeholder="Write or paste your script, note, or article text"
                  className="w-full p-3 bg-paper-3 border border-rule-2 rounded-control text-sm text-ink placeholder-muted focus:outline-none"
                />
              </div>

              <div className="flex justify-between items-center pt-2">
                <button
                  type="button"
                  onClick={() => setActiveMode("menu")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs text-muted hover:text-ink rounded-control transition-colors duration-150"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  disabled={
                    !textTitle.trim() || !textContent.trim() || isUploading
                  }
                  onClick={handleTextUpload}
                  className="h-9 px-4 text-xs font-medium bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control transition-colors duration-150"
                >
                  {isUploading ? "Creating…" : "Save text content"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
