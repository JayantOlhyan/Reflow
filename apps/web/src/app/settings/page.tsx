"use client";

import React, { useState, useEffect } from "react";
import { HardDrive, Save, Check } from "lucide-react";
import { api } from "@/lib/api";
import {
  GeminiIcon,
  OpenAIIcon,
  AnthropicIcon,
} from "@/components/ui/SocialIcons";

export default function SettingsPage() {
  const [saved, setSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [apiKeys, setApiKeys] = useState({
    gemini: "",
    openai: "",
    anthropic: "",
    storageProvider: "local",
    storagePath: "/app/storage",
  });
  const [statusFlags, setStatusFlags] = useState({
    geminiConfigured: false,
    openaiConfigured: false,
    anthropicConfigured: false,
  });

  useEffect(() => {
    async function loadSettings() {
      try {
        setLoading(true);
        const res = await api.getSystemSettings();
        if (res?.settings) {
          setStatusFlags({
            geminiConfigured: res.settings.gemini_configured,
            openaiConfigured: res.settings.openai_configured,
            anthropicConfigured: res.settings.anthropic_configured,
          });
          setApiKeys((prev) => ({
            ...prev,
            storageProvider: res.settings.storage_provider || "local",
            storagePath: res.settings.storage_dir || "/app/storage",
          }));
        }
      } catch (err) {
        console.warn("Failed to load settings:", err);
      } finally {
        setLoading(false);
      }
    }
    loadSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateSystemSettings({
        gemini_api_key: apiKeys.gemini,
        openai_api_key: apiKeys.openai,
        anthropic_api_key: apiKeys.anthropic,
        storage_provider: apiKeys.storageProvider,
      });
      setSaved(true);
      if (apiKeys.gemini)
        setStatusFlags((p) => ({ ...p, geminiConfigured: true }));
      if (apiKeys.openai)
        setStatusFlags((p) => ({ ...p, openaiConfigured: true }));
      setTimeout(() => setSaved(false), 2500);
    } catch (err: any) {
      alert("Failed to save settings: " + (err.message || err));
    }
  };

  return (
    <div className="space-y-6 pb-12 max-w-4xl">
      {/* Header */}
      <div className="border-b border-rule pb-5">
        <h1 className="text-2xl font-medium text-ink tracking-[-0.02em]">
          Settings &amp; credentials
        </h1>
        <p className="text-sm text-muted mt-1">
          Configure AI provider keys, media storage, and self-hosted
          environment settings.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        {/* AI Provider Section */}
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-ink">
                AI providers (BYOK)
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Keys are encrypted at rest and never routed through external SaaS
                proxies.
              </p>
            </div>
            <span className="text-xs text-success font-medium bg-success-soft px-2.5 py-1 rounded-control border border-success-border shrink-0">
              {loading ? "Checking…" : "Zero SaaS markup"}
            </span>
          </div>

          <div className="space-y-4 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="gemini-key-input"
                  className="text-xs font-medium text-ink-2 inline-flex items-center gap-2"
                >
                  <span className="w-5 h-5 rounded-[5px] bg-paper-3 border border-rule inline-flex items-center justify-center text-info">
                    <GeminiIcon className="w-3.5 h-3.5" />
                  </span>
                  <span>Google Gemini API key</span>
                </label>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-keycap border ${
                    statusFlags.geminiConfigured
                      ? "text-success bg-success-soft border-success-border"
                      : "text-muted bg-paper-3 border-rule"
                  }`}
                >
                  {statusFlags.geminiConfigured
                    ? "Configured"
                    : "Not configured"}
                </span>
              </div>
              <input
                id="gemini-key-input"
                type="password"
                value={apiKeys.gemini}
                onChange={(e) =>
                  setApiKeys({ ...apiKeys, gemini: e.target.value })
                }
                placeholder={
                  statusFlags.geminiConfigured
                    ? "•••••••••••••••• (Leave blank to keep current)"
                    : "Enter Gemini API key"
                }
                className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink placeholder-muted focus:outline-none font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="openai-key-input"
                  className="text-xs font-medium text-ink-2 inline-flex items-center gap-2"
                >
                  <span className="w-5 h-5 rounded-[5px] bg-paper-3 border border-rule inline-flex items-center justify-center text-ink">
                    <OpenAIIcon className="w-3.5 h-3.5" />
                  </span>
                  <span>OpenAI API key</span>
                </label>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-keycap border ${
                    statusFlags.openaiConfigured
                      ? "text-success bg-success-soft border-success-border"
                      : "text-muted bg-paper-3 border-rule"
                  }`}
                >
                  {statusFlags.openaiConfigured
                    ? "Configured"
                    : "Not configured"}
                </span>
              </div>
              <input
                id="openai-key-input"
                type="password"
                value={apiKeys.openai}
                onChange={(e) =>
                  setApiKeys({ ...apiKeys, openai: e.target.value })
                }
                placeholder={
                  statusFlags.openaiConfigured
                    ? "•••••••••••••••• (Leave blank to keep current)"
                    : "Enter OpenAI API key"
                }
                className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink placeholder-muted focus:outline-none font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="anthropic-key-input"
                  className="text-xs font-medium text-ink-2 inline-flex items-center gap-2"
                >
                  <span className="w-5 h-5 rounded-[5px] bg-paper-3 border border-rule inline-flex items-center justify-center text-accent">
                    <AnthropicIcon className="w-3.5 h-3.5" />
                  </span>
                  <span>Anthropic API key</span>
                </label>
                <span
                  className={`text-xs font-medium px-2 py-0.5 rounded-keycap border ${
                    statusFlags.anthropicConfigured
                      ? "text-success bg-success-soft border-success-border"
                      : "text-muted bg-paper-3 border-rule"
                  }`}
                >
                  {statusFlags.anthropicConfigured
                    ? "Configured"
                    : "Not configured"}
                </span>
              </div>
              <input
                id="anthropic-key-input"
                type="password"
                value={apiKeys.anthropic}
                onChange={(e) =>
                  setApiKeys({ ...apiKeys, anthropic: e.target.value })
                }
                placeholder={
                  statusFlags.anthropicConfigured
                    ? "•••••••••••••••• (Leave blank to keep current)"
                    : "Enter Anthropic API key"
                }
                className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink placeholder-muted focus:outline-none font-mono"
              />
            </div>
          </div>
        </div>

        {/* Media Storage Provider */}
        <div className="bg-paper-2 border border-rule rounded-card p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <HardDrive className="w-4 h-4 text-muted" strokeWidth={1.6} />
            <h2 className="text-sm font-medium text-ink">
              Media storage engine
            </h2>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label
                htmlFor="storage-type-select"
                className="text-xs font-medium text-ink-2 block mb-1.5"
              >
                Storage type
              </label>
              <select
                id="storage-type-select"
                value={apiKeys.storageProvider}
                onChange={(e) =>
                  setApiKeys({ ...apiKeys, storageProvider: e.target.value })
                }
                className="w-full h-10 bg-paper-3 border border-rule-2 rounded-control px-3 text-xs text-ink focus:outline-none"
              >
                <option value="local">Local Filesystem (Zero Config)</option>
                <option value="s3">AWS S3 Compatible</option>
                <option value="r2">Cloudflare R2 (Zero Egress)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="storage-path-input"
                className="text-xs font-medium text-ink-2 block mb-1.5"
              >
                Storage volume path
              </label>
              <input
                id="storage-path-input"
                type="text"
                disabled
                value={apiKeys.storagePath}
                className="w-full h-10 bg-paper border border-rule rounded-control px-3 text-xs text-muted font-mono"
              />
            </div>
          </div>
        </div>

        {/* Save Button */}
        <div className="flex items-center justify-end">
          <button
            type="submit"
            className="h-9 inline-flex items-center gap-2 px-5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-xs font-medium transition-colors duration-150"
          >
            {saved ? (
              <Check className="w-3.5 h-3.5" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            <span>{saved ? "Settings saved" : "Save changes"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
