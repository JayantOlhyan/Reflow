"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "../ui/Logo";
import {
  LayoutDashboard,
  FolderOpen,
  Scissors,
  GitBranch,
  Calendar,
  Share2,
  BarChart3,
  Lightbulb,
  Settings,
  Layers,
  Activity,
  ShieldCheck,
  Puzzle,
  Globe,
  Terminal,
  FlaskConical,
  LayoutTemplate,
  Sliders,
} from "lucide-react";

interface NavSection {
  title: string;
  items: {
    name: string;
    href: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    badge?: string;
  }[];
}

interface SidebarProps {
  onNavigate?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ onNavigate }) => {
  const pathname = usePathname();

  const navSections: NavSection[] = [
    {
      title: "Core",
      items: [
        { name: "Overview", href: "/", icon: LayoutDashboard },
        { name: "Content Library", href: "/content", icon: FolderOpen },
      ],
    },
    {
      title: "Create",
      items: [
        { name: "Repurpose Studio", href: "/repurpose", icon: Scissors },
        { name: "Carousel Studio", href: "/carousel", icon: Layers },
        { name: "Templates Studio", href: "/templates", icon: LayoutTemplate },
      ],
    },
    {
      title: "Plan & repurpose",
      items: [
        { name: "Workflows", href: "/workflows", icon: GitBranch },
        { name: "Calendar", href: "/calendar", icon: Calendar },
        { name: "Automations", href: "/automations", icon: Sliders },
        { name: "Experiments", href: "/experiments", icon: FlaskConical },
      ],
    },
    {
      title: "Publish",
      items: [
        { name: "Approvals", href: "/approvals", icon: ShieldCheck },
        { name: "Publishing", href: "/publishing", icon: Layers },
        { name: "Connections", href: "/connections", icon: Share2 },
      ],
    },
    {
      title: "Analyze",
      items: [
        { name: "Analytics", href: "/analytics", icon: BarChart3 },
        { name: "Intelligence", href: "/intelligence", icon: Lightbulb },
      ],
    },
    {
      title: "System",
      items: [
        { name: "Ecosystem Hub", href: "/ecosystem", icon: Globe },
        { name: "Plugins", href: "/plugins", icon: Puzzle },
        { name: "Developers API", href: "/developers", icon: Terminal },
        { name: "System Setup", href: "/setup", icon: ShieldCheck },
        {
          name: "Diagnostics",
          href: "/system",
          icon: Activity,
          badge: "healthy",
        },
        { name: "Settings", href: "/settings", icon: Settings },
      ],
    },
  ];

  return (
    <aside className="w-60 bg-canvas border-r border-rule flex flex-col justify-between h-screen sticky top-0 px-3 py-4 select-none z-30 overflow-y-auto">
      <div className="space-y-4">
        <div className="px-2 pb-1">
          <Link
            href="/"
            onClick={onNavigate}
            aria-label="Reflow home"
            className="inline-flex items-center rounded-control"
          >
            <Logo size="md" showTagline={false} />
          </Link>
        </div>

        <nav aria-label="Workspace navigation" className="space-y-1">
          {navSections.map((section, sectionIdx) => (
            <div key={section.title} className={sectionIdx === 0 ? "" : "pt-3"}>
              <div className="text-xs font-medium text-muted px-3 pb-1.5">
                {section.title}
              </div>
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/" && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.name}
                      href={item.href}
                      onClick={onNavigate}
                      aria-current={isActive ? "page" : undefined}
                      className={`relative flex items-center justify-between h-9 px-3 rounded-control text-[13.5px] font-medium transition-colors duration-150 ${
                        isActive
                          ? "bg-paper-3 text-ink border border-rule-2"
                          : "text-ink-2 hover:text-ink hover:bg-paper-2 border border-transparent"
                      }`}
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-r bg-accent"
                        />
                      )}
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          strokeWidth={1.6}
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? "text-accent" : "text-muted"
                          }`}
                        />
                        <span className="truncate">{item.name}</span>
                      </span>
                      {item.badge === "healthy" && (
                        <span
                          aria-label="Healthy"
                          className="w-1.5 h-1.5 rounded-full bg-success shrink-0"
                        />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
      </div>

      <div className="pt-3 mt-4 border-t border-rule flex items-center gap-2.5 px-2">
        <div className="w-8 h-8 rounded-control bg-paper-3 border border-rule-2 flex items-center justify-center text-ink font-medium text-xs shrink-0">
          JO
        </div>
        <div className="flex flex-col min-w-0">
          <span className="text-[13px] font-medium text-ink leading-tight truncate">
            Jayant Olhyan
          </span>
          <span className="text-xs text-muted truncate">Self-hosted admin</span>
        </div>
      </div>
    </aside>
  );
};
