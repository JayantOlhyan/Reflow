"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Search,
  X,
  Video,
  Layers,
  Calendar,
  Scissors,
  Settings,
  Shield,
  FileText,
  ArrowRight,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { SearchResultItem } from "@/types";
import { api } from "@/lib/api";

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function CommandPalette({
  isOpen,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
    } else {
      setQuery("");
      setResults([]);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await api.searchEntities(query.trim());
        setResults(res.results || []);
        setSelectedIndex(0);
      } catch (e) {
        console.warn("Global search failed:", e);
      } finally {
        setLoading(false);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [query]);

  const quickNavItems = [
    {
      title: "Content Library",
      url: "/content",
      icon: <Video className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
    {
      title: "Approvals Center",
      url: "/approvals",
      icon: <Shield className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
    {
      title: "Publishing Queue",
      url: "/publishing",
      icon: <Layers className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
    {
      title: "Content Calendar",
      url: "/calendar",
      icon: <Calendar className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
    {
      title: "Repurpose Studio",
      url: "/repurpose",
      icon: <Scissors className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
    {
      title: "System Settings",
      url: "/settings",
      icon: <Settings className="w-4 h-4 text-muted" strokeWidth={1.6} />,
    },
  ];

  const handleSelect = (url: string) => {
    onClose();
    router.push(url);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      const maxIndex = query ? results.length - 1 : quickNavItems.length - 1;
      setSelectedIndex((prev) => (prev < maxIndex ? prev + 1 : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const maxIndex = query ? results.length - 1 : quickNavItems.length - 1;
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : maxIndex));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (query && results[selectedIndex]) {
        handleSelect(results[selectedIndex].url);
      } else if (!query && quickNavItems[selectedIndex]) {
        handleSelect(quickNavItems[selectedIndex].url);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-canvas/75 backdrop-blur-sm p-4 sm:p-6 md:p-20 flex justify-center items-start"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Workspace search"
        className="w-full max-w-2xl bg-paper-2 border border-rule-2 rounded-panel shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Input Bar */}
        <div className="relative border-b border-rule flex items-center px-4">
          <Search
            className="w-4 h-4 text-muted mr-3 shrink-0"
            strokeWidth={1.6}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search content, clips, carousels, publications"
            aria-label="Search workspace"
            className="w-full py-3.5 bg-transparent text-ink placeholder-muted focus:outline-none text-sm font-normal"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="p-1.5 text-muted hover:text-ink rounded-control"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] text-muted bg-paper-3 border border-rule rounded-keycap font-mono">
              ESC
            </kbd>
          )}
        </div>

        {/* Results / Navigation */}
        <div className="max-h-96 overflow-y-auto p-2">
          {loading ? (
            <div className="py-8 text-center text-sm text-muted">
              Searching workspace…
            </div>
          ) : query ? (
            results.length === 0 ? (
              <div className="py-8 text-center text-sm text-muted">
                No matching results found for &ldquo;{query}&rdquo;
              </div>
            ) : (
              <div className="space-y-1">
                <div className="px-3 py-1.5 text-xs font-medium text-muted">
                  Search results ({results.length})
                </div>
                {results.map((item, idx) => (
                  <button
                    type="button"
                    key={`${item.type}-${item.id}`}
                    onClick={() => handleSelect(item.url)}
                    className={`w-full text-left px-3 py-2.5 rounded-control flex items-center justify-between transition-colors duration-150 ${
                      idx === selectedIndex
                        ? "bg-paper-3 border border-rule-2 text-ink"
                        : "text-ink-2 hover:bg-paper-3/60 border border-transparent"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="p-2 rounded-control bg-paper-3 border border-rule text-muted shrink-0">
                        <FileText className="w-4 h-4" strokeWidth={1.6} />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-medium truncate text-ink">
                          {item.title}
                        </div>
                        <div className="text-xs text-muted truncate">
                          {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-muted shrink-0 ml-2" />
                  </button>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-1">
              <div className="px-3 py-1.5 text-xs font-medium text-muted">
                Quick navigation
              </div>
              {quickNavItems.map((item, idx) => (
                <button
                  type="button"
                  key={item.url}
                  onClick={() => handleSelect(item.url)}
                  className={`w-full text-left px-3 py-2 rounded-control flex items-center justify-between transition-colors duration-150 ${
                    idx === selectedIndex
                      ? "bg-paper-3 border border-rule-2 text-ink"
                      : "text-ink-2 hover:bg-paper-3/60 border border-transparent"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="p-1.5 rounded-control bg-paper-3 border border-rule">
                      {item.icon}
                    </div>
                    <span className="text-sm font-medium">{item.title}</span>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-muted" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
