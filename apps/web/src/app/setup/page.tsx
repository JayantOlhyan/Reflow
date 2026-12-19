"use client";

import React, { useState, useEffect } from "react";
import {
  RefreshCw,
  Server,
  HardDrive,
  Cpu,
  Layers,
  Sparkles,
  Link2,
  ArrowRight,
  ArrowLeft,
  Check,
  ChevronRight,
} from "lucide-react";
import { api } from "@/lib/api";
import Link from "next/link";
import { GeminiIcon, OpenAIIcon } from "@/components/ui/SocialIcons";

interface CheckItem {
  id: string;
  label: string;
  description: string;
  status: "PASS" | "WARNING" | "FAIL" | "CHECKING";
  details?: string;
  icon: any;
  actionUrl?: string;
  actionText?: string;
}

export default function SetupPage() {
  const [currentStep, setCurrentStep] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [overallStatus, setOverallStatus] = useState<
    "READY" | "ACTION REQUIRED" | "CHECKING"
  >("CHECKING");

  const [geminiKey, setGeminiKey] = useState<string>("");
  const [openaiKey, setOpenaiKey] = useState<string>("");
  const [keySaveMessage, setKeySaveMessage] = useState<string | null>(null);

  const [checklist, setChecklist] = useState<CheckItem[]>([
    {
      id: "database",
      label: "PostgreSQL Database",
      description: "Relational storage for contents and publications",
      status: "CHECKING",
      icon: Server,
    },
    {
      id: "storage",
      label: "Media Storage Engine",
      description: "Persistent volume access for raw assets and clips",
      status: "CHECKING",
      icon: HardDrive,
    },
    {
      id: "ffmpeg",
      label: "FFmpeg Transcoder",
      description: "Frame-accurate sub-clipping and thumbnail rendering",
      status: "CHECKING",
      icon: Cpu,
    },
    {
      id: "redis",
      label: "Redis Job Queue",
      description: "Asynchronous task queue and worker synchronization",
      status: "CHECKING",
      icon: Layers,
    },
    {
      id: "ai",
      label: "AI Provider Keys (BYOK)",
      description: "Gemini or OpenAI API key configured",
      status: "CHECKING",
      icon: Sparkles,
    },
    {
      id: "connections",
      label: "Platform Connections",
      description: "Active OAuth connections for publishing",
      status: "CHECKING",
      icon: Link2,
    },
  ]);

  useEffect(() => {
    runChecklist();
  }, []);

  const runChecklist = async () => {
    setLoading(true);
    try {
      const readyRes = await api.getReadinessStatus();
      const deps = readyRes.dependencies || {};
      const connections = await api.getConnections().catch(() => []);
      const activeConnections = connections.filter(
        (c: any) => c.status === "CONNECTED"
      );

      setChecklist((prev) =>
        prev.map((item) => {
          if (item.id === "database") {
            return {
              ...item,
              status: deps.database?.status === "healthy" ? "PASS" : "FAIL",
              details: deps.database?.details,
            };
          }
          if (item.id === "storage") {
            return {
              ...item,
              status: deps.storage?.status === "healthy" ? "PASS" : "FAIL",
              details: deps.storage?.details,
            };
          }
          if (item.id === "ffmpeg") {
            return {
              ...item,
              status: deps.ffmpeg?.status === "healthy" ? "PASS" : "FAIL",
              details: deps.ffmpeg?.details,
            };
          }
          if (item.id === "redis") {
            return {
              ...item,
              status: deps.redis?.status === "healthy" ? "PASS" : "FAIL",
              details: deps.redis?.details,
            };
          }
          if (item.id === "ai") {
            const aiHealthy = deps.ai_providers?.status === "healthy";
            return {
              ...item,
              status: aiHealthy ? "PASS" : "WARNING",
              details: aiHealthy
                ? "AI Provider key detected and verified"
                : "No AI provider key configured",
            };
          }
          if (item.id === "connections") {
            const hasConn = activeConnections.length > 0;
            return {
              ...item,
              status: hasConn ? "PASS" : "WARNING",
              details: hasConn
                ? `${activeConnections.length} platform(s) connected`
                : "Zero active platform connections",
            };
          }
          return item;
        })
      );

      const isReady = readyRes.status === "healthy";
      setOverallStatus(isReady ? "READY" : "ACTION REQUIRED");
    } catch (e) {
      console.warn("Failed to check readiness:", e);
      setOverallStatus("ACTION REQUIRED");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveKeys = async () => {
    try {
      await api.updateSystemSettings({
        gemini_api_key: geminiKey || undefined,
        openai_api_key: openaiKey || undefined,
      });
      setKeySaveMessage("API keys updated successfully.");
      runChecklist();
    } catch (e: any) {
      setKeySaveMessage(`Failed: ${e.message}`);
    }
  };

  const steps = [
    { num: 1, name: "System Check" },
    { num: 2, name: "Storage" },
    { num: 3, name: "AI Configuration" },
    { num: 4, name: "Connections" },
    { num: 5, name: "Brand Rules" },
    { num: 6, name: "Launch" },
  ];

  return (
    <div className="max-w-5xl space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-rule pb-5">
        <div>
          <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
            System setup
          </h1>
          <p className="text-sm text-muted mt-1">
            Verify backend services, media storage, AI keys, and platform
            credentials.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className={`px-3 py-1 rounded-full text-xs font-medium border ${
              overallStatus === "READY"
                ? "bg-success-soft text-success border-success-border"
                : "bg-warning-soft text-warning border-warning-border"
            }`}
          >
            Status: {overallStatus}
          </span>
          <button
            type="button"
            onClick={runChecklist}
            className="h-9 px-3 text-ink-2 hover:text-ink bg-paper-3 hover:bg-paper-4 border border-rule-2 rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span>Re-check</span>
          </button>
        </div>
      </div>

      {/* Step Indicator */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
        {steps.map((s) => (
          <button
            type="button"
            key={s.num}
            onClick={() => setCurrentStep(s.num)}
            className={`p-3 rounded-control border text-left transition-colors duration-150 ${
              currentStep === s.num
                ? "bg-paper-3 border-accent-border text-ink"
                : currentStep > s.num
                ? "bg-paper-2 border-rule-2 text-ink-2"
                : "bg-paper-2 border-rule text-muted hover:text-ink-2"
            }`}
          >
            <div className="text-[11px] font-mono tabular-nums text-muted">
              Step {s.num}
            </div>
            <div className="text-xs font-medium truncate mt-0.5">{s.name}</div>
          </button>
        ))}
      </div>

      {/* STEP 1: SYSTEM READINESS CHECK */}
      {currentStep === 1 && (
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-6">
          <h2 className="text-base font-medium text-ink">
            Step 1: Core service health checks
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {checklist.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.id}
                  className="p-4 bg-paper rounded-control border border-rule flex items-start gap-3"
                >
                  <div className="p-2 rounded-control bg-paper-3 border border-rule text-muted mt-0.5 shrink-0">
                    <Icon className="w-4 h-4" strokeWidth={1.6} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-medium text-ink truncate">
                        {item.label}
                      </h4>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-keycap border shrink-0 ${
                          item.status === "PASS"
                            ? "bg-success-soft text-success border-success-border"
                            : item.status === "WARNING"
                            ? "bg-warning-soft text-warning border-warning-border"
                            : "bg-error-soft text-error border-error-border"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <p className="text-xs text-muted mt-1">
                      {item.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <span>Next: Storage setup</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: MEDIA STORAGE */}
      {currentStep === 2 && (
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <h2 className="text-base font-medium text-ink">
            Step 2: Media storage directory
          </h2>
          <p className="text-xs text-ink-2 leading-relaxed">
            Reflow stores raw media assets, audio extractions, FFmpeg sub-clips,
            and carousel PDF exports on local persistent storage under{" "}
            <code className="text-accent font-mono">./storage/</code>.
          </p>

          <div className="p-4 bg-paper rounded-control border border-rule space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-muted">Storage provider</span>
              <span className="text-ink font-mono">LOCAL_DISK</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Base path</span>
              <span className="text-ink font-mono">./storage/content/</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Max upload limit</span>
              <span className="text-ink font-mono tabular-nums">500 MB</span>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="h-9 px-3 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5 rounded-control transition-colors duration-150"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <span>Next: AI keys</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 3: AI PROVIDER KEYS */}
      {currentStep === 3 && (
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <h2 className="text-base font-medium text-ink">
            Step 3: Configure AI API keys (BYOK)
          </h2>
          <p className="text-xs text-muted">
            Configure Google Gemini or OpenAI API keys for transcript summary,
            clipping analysis, and copy generation.
          </p>

          {keySaveMessage && (
            <div className="p-3 bg-accent-soft border border-accent-border rounded-control text-ink text-xs">
              {keySaveMessage}
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label
                htmlFor="setup-gemini-key"
                className="inline-flex items-center gap-2 text-xs font-medium text-ink-2 mb-1.5"
              >
                <GeminiIcon className="w-3.5 h-3.5 text-info" />
                <span>Google Gemini API key</span>
              </label>
              <input
                id="setup-gemini-key"
                type="password"
                value={geminiKey}
                onChange={(e) => setGeminiKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full h-10 px-3 bg-paper-3 border border-rule-2 rounded-control text-xs text-ink font-mono placeholder-muted focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="setup-openai-key"
                className="inline-flex items-center gap-2 text-xs font-medium text-ink-2 mb-1.5"
              >
                <OpenAIIcon className="w-3.5 h-3.5 text-ink" />
                <span>OpenAI API key (optional)</span>
              </label>
              <input
                id="setup-openai-key"
                type="password"
                value={openaiKey}
                onChange={(e) => setOpenaiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full h-10 px-3 bg-paper-3 border border-rule-2 rounded-control text-xs text-ink font-mono placeholder-muted focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveKeys}
              className="h-9 px-4 bg-paper-3 hover:bg-paper-4 text-ink rounded-control text-xs font-medium border border-rule-2 transition-colors duration-150"
            >
              Save API keys
            </button>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(2)}
              className="h-9 px-3 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5 rounded-control transition-colors duration-150"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(4)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <span>Next: Connections</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 4: PLATFORM CONNECTIONS */}
      {currentStep === 4 && (
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <h2 className="text-base font-medium text-ink">
            Step 4: Platform OAuth connections
          </h2>
          <p className="text-xs text-muted">
            Connect target social channels to enable automated multi-platform
            publishing.
          </p>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-paper rounded-control border border-rule">
            <div>
              <div className="text-sm font-medium text-ink">
                Platform credentials &amp; OAuth
              </div>
              <div className="text-xs text-muted mt-0.5">
                Manage YouTube, LinkedIn, X, Instagram, and TikTok credentials.
              </div>
            </div>
            <Link
              href="/connections"
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 self-start sm:self-auto transition-colors duration-150"
            >
              <span>Open connections</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(3)}
              className="h-9 px-3 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5 rounded-control transition-colors duration-150"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(5)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <span>Next: Brand rules</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 5: BRAND RULES */}
      {currentStep === 5 && (
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <h2 className="text-base font-medium text-ink">
            Step 5: Brand profile &amp; quality rules
          </h2>
          <p className="text-xs text-muted">
            Define tone, forbidden terms, and mandatory hashtags to ensure
            automated content adheres to governance policies.
          </p>

          <div className="p-4 bg-paper rounded-control border border-rule text-xs space-y-2">
            <div className="flex justify-between">
              <span className="text-muted">Default governance policy</span>
              <span className="text-success font-medium">ACTIVE (Strict)</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Claim verification</span>
              <span className="text-ink">Enabled</span>
            </div>
          </div>

          <div className="flex justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(4)}
              className="h-9 px-3 text-xs text-muted hover:text-ink inline-flex items-center gap-1.5 rounded-control transition-colors duration-150"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
            <button
              type="button"
              onClick={() => setCurrentStep(6)}
              className="h-9 px-4 bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium inline-flex items-center gap-1.5 transition-colors duration-150"
            >
              <span>Next: Launch workspace</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* STEP 6: LAUNCH WORKSPACE */}
      {currentStep === 6 && (
        <div className="bg-paper-2 border border-rule rounded-card p-8 text-center space-y-6">
          <div className="w-12 h-12 bg-success-soft border border-success-border text-success rounded-card flex items-center justify-center mx-auto">
            <Check className="w-6 h-6" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-xl font-medium text-ink tracking-[-0.02em]">
              Onboarding complete
            </h2>
            <p className="text-xs text-muted max-w-md mx-auto">
              Your Reflow deployment is configured and ready. You can now upload
              your first source video or text note.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3 pt-1">
            <Link
              href="/content"
              className="h-9 px-4 inline-flex items-center bg-primary-fill hover:bg-primary-fill-hover text-primary-ink rounded-control text-xs font-medium transition-colors duration-150"
            >
              Open content library
            </Link>
            <Link
              href="/"
              className="h-9 px-4 inline-flex items-center bg-paper-3 hover:bg-paper-4 text-ink rounded-control text-xs font-medium border border-rule-2 transition-colors duration-150"
            >
              Go to overview
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
