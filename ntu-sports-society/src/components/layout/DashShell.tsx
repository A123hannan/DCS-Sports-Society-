"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface NavItem {
  href: string;
  label: string;
  icon: string;
  badge?: string;
}

export interface DashShellProps {
  title: string;
  subtitle?: string;
  navItems: NavItem[];
  actions?: React.ReactNode;
  children: React.ReactNode;
}

export function DashShell({
  title,
  subtitle,
  navItems,
  actions,
  children,
}: DashShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen bg-bg">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Header bar */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-black tracking-tight text-ink sm:text-3xl">
              {title}
            </h1>
            {subtitle && (
              <p className="mt-1 text-sm text-muted">{subtitle}</p>
            )}
          </div>
          {actions && <div className="flex items-center gap-2.5">{actions}</div>}
        </div>

        {/* Mobile / Tablet Horizontal Tab bar (< 860px) */}
        <div className="mb-6 block min-[860px]:hidden">
          <nav
            aria-label="Dashboard sub navigation"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-xl border border-line bg-surface p-1.5 shadow-sm"
          >
            {navItems.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition-all ${
                    active
                      ? "bg-primary text-white shadow-sm"
                      : "text-ink hover:bg-surface-alt"
                  }`}
                >
                  <span aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                  {item.badge && (
                    <span
                      className={`ml-1 rounded-full px-1.5 py-0.2 text-[10px] ${
                        active ? "bg-white/20 text-white" : "bg-primary-soft text-primary"
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Grid Layout (>= 860px) */}
        <div className="grid grid-cols-1 items-start gap-8 min-[860px]:grid-cols-12">
          {/* Desktop Sidebar */}
          <aside className="sticky top-20 hidden min-[860px]:col-span-3 min-[860px]:block">
            <nav
              aria-label="Dashboard sidebar navigation"
              className="space-y-1 rounded-2xl border border-line bg-surface p-3 shadow-sm"
            >
              {navItems.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-semibold transition-all ${
                      active
                        ? "bg-primary text-white shadow-sm"
                        : "text-ink hover:bg-surface-alt"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-base" aria-hidden="true">
                        {item.icon}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          active
                            ? "bg-white/20 text-white"
                            : "bg-surface-alt text-muted"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </aside>

          {/* Main Content Area */}
          <main className="min-w-0 min-[860px]:col-span-9">{children}</main>
        </div>
      </div>
    </div>
  );
}
