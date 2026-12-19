"use client";

import React, { useState, useEffect } from "react";
import { Search, Bell, Plus, Scissors, Menu } from "lucide-react";
import Link from "next/link";
import NotificationDrawer from "@/components/ui/NotificationDrawer";
import CommandPalette from "@/components/ui/CommandPalette";
import QuickCreateModal from "@/components/ui/QuickCreateModal";
import { api } from "@/lib/api";

interface HeaderProps {
  onOpenMobileNav?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenMobileNav }) => {
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    fetchUnread();
    const interval = setInterval(fetchUnread, 10000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setIsCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const fetchUnread = async () => {
    try {
      const res = await api.getNotifications(10);
      setUnreadCount(res.unread_count || 0);
    } catch {
      // Ignore background notification fetch errors
    }
  };

  return (
    <>
      <header className="h-14 border-b border-rule bg-canvas/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {onOpenMobileNav && (
            <button
              type="button"
              onClick={onOpenMobileNav}
              aria-label="Open navigation"
              className="lg:hidden h-9 w-9 shrink-0 inline-flex items-center justify-center rounded-control bg-paper-2 border border-rule text-ink-2 hover:text-ink hover:border-rule-2 transition-colors duration-150"
            >
              <Menu className="w-4 h-4" strokeWidth={1.6} />
            </button>
          )}

          {/* Search Command Palette Trigger */}
          <button
            type="button"
            onClick={() => setIsCommandOpen(true)}
            className="relative flex-1 min-w-0 max-w-44 sm:max-w-80 md:max-w-96 h-9 bg-paper-2 border border-rule hover:border-rule-2 rounded-control pl-9 pr-3 text-[13px] text-left text-muted hover:text-ink-2 flex items-center justify-between transition-colors duration-150"
          >
            <Search
              className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2"
              strokeWidth={1.6}
            />
            <span className="truncate">Search</span>
            <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[11px] bg-paper-3 border border-rule rounded-keycap font-mono text-muted">
              ⌘K
            </kbd>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsNotificationOpen(true)}
            aria-label="Notifications"
            title="Notifications"
            className="h-9 w-9 inline-flex items-center justify-center text-ink-2 hover:text-ink rounded-control hover:bg-paper-2 border border-transparent hover:border-rule transition-colors duration-150 relative"
          >
            <Bell className="w-4 h-4" strokeWidth={1.6} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 px-1 min-w-[16px] h-4 inline-flex items-center justify-center text-[10px] font-medium tabular-nums rounded-full bg-accent text-accent-ink">
                {unreadCount > 9 ? "9+" : unreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsQuickCreateOpen(true)}
            className="h-9 inline-flex items-center gap-1.5 px-3 rounded-control bg-paper-3 hover:bg-paper-4 text-ink border border-rule-2 text-[13px] font-medium transition-colors duration-150"
          >
            <Plus className="w-3.5 h-3.5 text-ink-2" strokeWidth={1.75} />
            <span>Create</span>
          </button>

          <Link
            href="/repurpose"
            className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-control bg-primary-fill hover:bg-primary-fill-hover text-primary-ink text-[13px] font-medium transition-[background-color,transform] duration-150 active:scale-[0.98]"
          >
            <Scissors className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span className="hidden sm:inline">Repurpose Studio</span>
            <span className="sm:hidden">Studio</span>
          </Link>
        </div>
      </header>

      {/* Modals & Drawers */}
      <NotificationDrawer
        isOpen={isNotificationOpen}
        onClose={() => setIsNotificationOpen(false)}
      />
      <CommandPalette
        isOpen={isCommandOpen}
        onClose={() => setIsCommandOpen(false)}
      />
      <QuickCreateModal
        isOpen={isQuickCreateOpen}
        onClose={() => setIsQuickCreateOpen(false)}
      />
    </>
  );
};
