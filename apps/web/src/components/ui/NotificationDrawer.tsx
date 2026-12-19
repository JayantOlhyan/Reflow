"use client";

import React, { useState, useEffect } from "react";
import {
  Bell,
  X,
  CheckCheck,
  AlertTriangle,
  CheckCircle,
  Info,
  XCircle,
  ArrowRight,
} from "lucide-react";
import Link from "next/link";
import { NotificationItem } from "@/types";
import { api } from "@/lib/api";

interface NotificationDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function NotificationDrawer({
  isOpen,
  onClose,
}: NotificationDrawerProps) {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      loadNotifications();
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  const loadNotifications = async () => {
    try {
      setLoading(true);
      const res = await api.getNotifications(50);
      setNotifications(res.items || []);
      setUnreadCount(res.unread_count || 0);
    } catch (e) {
      console.warn("Failed to load notifications:", e);
    } finally {
      setLoading(false);
    }
  };

  const handleMarkRead = async (id: string) => {
    try {
      await api.markNotificationRead(id);
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (e) {
      console.warn("Failed to mark read:", e);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
      setUnreadCount(0);
    } catch (e) {
      console.warn("Failed to mark all read:", e);
    }
  };

  if (!isOpen) return null;

  const getSeverityIcon = (severity: string) => {
    switch (severity.toUpperCase()) {
      case "SUCCESS":
        return <CheckCircle className="w-4 h-4 text-success" strokeWidth={1.6} />;
      case "WARNING":
        return (
          <AlertTriangle className="w-4 h-4 text-warning" strokeWidth={1.6} />
        );
      case "ERROR":
        return <XCircle className="w-4 h-4 text-error" strokeWidth={1.6} />;
      default:
        return <Info className="w-4 h-4 text-info" strokeWidth={1.6} />;
    }
  };

  const getEntityUrl = (item: NotificationItem) => {
    if (!item.entity_type || !item.entity_id) return null;
    switch (item.entity_type.toLowerCase()) {
      case "content":
        return `/content/${item.entity_id}`;
      case "clip":
        return `/content/${item.entity_id}?tab=clips`;
      case "carousel":
        return `/content/${item.entity_id}?tab=carousels`;
      case "publication":
        return `/publishing?id=${item.entity_id}`;
      case "experiment":
        return `/experiments?id=${item.entity_id}`;
      case "automation":
        return `/automations?id=${item.entity_id}`;
      default:
        return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden bg-canvas/70 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Notifications"
          onClick={(e) => e.stopPropagation()}
          className="w-screen max-w-md bg-paper-2 border-l border-rule-2 shadow-2xl flex flex-col"
        >
          {/* Header */}
          <div className="px-4 h-14 border-b border-rule flex items-center justify-between bg-paper-2">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-muted" strokeWidth={1.6} />
              <h2 className="text-base font-medium text-ink">Notifications</h2>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 text-xs font-medium tabular-nums bg-accent-soft text-accent rounded-full border border-accent-border">
                  {unreadCount} new
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="px-2.5 py-1.5 text-xs text-ink-2 hover:text-ink hover:bg-paper-3 rounded-control transition-colors duration-150 flex items-center gap-1.5"
                  title="Mark all as read"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Mark all read</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Close notifications"
                className="p-1.5 text-muted hover:text-ink hover:bg-paper-3 rounded-control transition-colors duration-150"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {loading ? (
              <div className="text-center py-12 text-muted text-sm">
                Loading notifications…
              </div>
            ) : notifications.length === 0 ? (
              <div className="text-center py-16 text-muted">
                <Bell
                  className="w-8 h-8 mx-auto mb-3 opacity-40"
                  strokeWidth={1.5}
                />
                <p className="text-sm">No notifications yet</p>
              </div>
            ) : (
              notifications.map((n) => {
                const targetUrl = getEntityUrl(n);
                return (
                  <div
                    key={n.id}
                    className={`p-3.5 rounded-card border transition-colors duration-150 flex gap-3 ${
                      n.read
                        ? "bg-paper border-rule opacity-75"
                        : "bg-paper-3 border-rule-2"
                    }`}
                  >
                    <div className="mt-0.5 shrink-0">
                      {getSeverityIcon(n.severity)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-medium text-ink truncate">
                          {n.title}
                        </h4>
                        <span className="text-xs text-muted font-mono tabular-nums whitespace-nowrap">
                          {new Date(n.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-ink-2 mt-1 line-clamp-2 leading-relaxed">
                        {n.message}
                      </p>

                      <div className="mt-2.5 flex items-center justify-between">
                        {targetUrl ? (
                          <Link
                            href={targetUrl}
                            onClick={onClose}
                            className="inline-flex items-center text-xs font-medium text-accent hover:text-accent-hover gap-1 group"
                          >
                            <span>View details</span>
                            <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
                          </Link>
                        ) : (
                          <span />
                        )}

                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => handleMarkRead(n.id)}
                            className="text-xs text-muted hover:text-ink transition-colors duration-150"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
