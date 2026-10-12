"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useAuth, type UserRole } from "@/lib/auth/auth-context";

const ROLES: { id: UserRole; label: string; desc: string; icon: string }[] = [
  {
    id: "visitor",
    label: "Visitor / Student",
    desc: "Read-only access to schedules, results, brackets, and champions.",
    icon: "👀",
  },
  {
    id: "team_rep",
    label: "Team Representative",
    desc: "View class matches, squad status, and team day timeline.",
    icon: "🏃",
  },
  {
    id: "scorer",
    label: "Match Scorer",
    desc: "Enter live scores and mark completed matches on court/pitch.",
    icon: "📝",
  },
  {
    id: "admin",
    label: "Society Admin",
    desc: "Full tournament control, schedule manager, settings, and dynamic resolution.",
    icon: "⚙️",
  },
];

export function RoleSwitcher() {
  const { role, teamId, setRole, setTeamId, isRoleModalOpen, setIsRoleModalOpen } = useAuth();
  const [tempTeam, setTempTeam] = useState(teamId);

  const activeRoleConfig = ROLES.find((r) => r.id === role) ?? ROLES[0];

  return (
    <>
      {/* Trigger button in header */}
      <button
        type="button"
        onClick={() => setIsRoleModalOpen(true)}
        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-line bg-surface-alt px-3 py-1 text-xs font-bold text-ink shadow-2xs hover:bg-line transition-all active:scale-95"
        title="Demo sign-in: switch user role"
      >
        <span aria-hidden="true">{activeRoleConfig.icon}</span>
        <span className="hidden sm:inline">Role:</span>
        <span className="text-primary">{activeRoleConfig.label.split("/")[0].trim()}</span>
      </button>

      {/* Interactive Modal */}
      {isRoleModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs animate-in fade-in duration-150"
        >
          <div className="w-full max-w-md rounded-3xl border border-line bg-surface p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-surface-alt pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-ink">
                  Demo Sign-In & Role Switcher
                </h3>
                <p className="text-xs text-muted">
                  Choose a simulated persona to test the portal and dashboards.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsRoleModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-surface-alt text-muted hover:text-ink font-bold"
              >
                ✕
              </button>
            </div>

            {/* Role Radio Cards */}
            <div className="space-y-2.5">
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRole(r.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 transition-all flex items-start gap-3 ${
                    role === r.id
                      ? "border-primary bg-primary-soft/60 ring-1 ring-primary"
                      : "border-line bg-surface hover:bg-surface-alt/70"
                  }`}
                >
                  <span className="text-xl select-none" aria-hidden="true">
                    {r.icon}
                  </span>
                  <div className="flex-1">
                    <div className="font-display text-sm font-bold text-ink flex items-center justify-between">
                      <span>{r.label}</span>
                      {role === r.id && (
                        <span className="text-xs font-extrabold text-primary">Active</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted leading-relaxed">
                      {r.desc}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            {/* Team Rep specific team picker */}
            {role === "team_rep" && (
              <div className="rounded-xl bg-surface-alt p-3.5 space-y-2">
                <label
                  htmlFor="rep-team-id"
                  className="block text-xs font-bold uppercase tracking-wider text-muted"
                >
                  My Class Team ID
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="rep-team-id"
                    type="text"
                    value={tempTeam}
                    onChange={(e) => setTempTeam(e.target.value)}
                    placeholder="e.g. bscs-5a-m"
                    className="flex-1 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
                  />
                  <button
                    type="button"
                    onClick={() => setTeamId(tempTeam)}
                    className="rounded-lg bg-primary px-3 py-1.5 text-xs font-bold text-white hover:bg-[#09664E]"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {/* Quick Navigation Links */}
            <div className="flex items-center justify-between border-t border-surface-alt pt-4 text-xs font-bold">
              <div className="flex items-center gap-3">
                {role === "team_rep" && (
                  <Link
                    href="/dashboard"
                    onClick={() => setIsRoleModalOpen(false)}
                    className="text-primary hover:underline"
                  >
                    Go to Team Dashboard →
                  </Link>
                )}
                {role === "admin" && (
                  <Link
                    href="/admin"
                    onClick={() => setIsRoleModalOpen(false)}
                    className="text-primary hover:underline"
                  >
                    Go to Admin Control →
                  </Link>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsRoleModalOpen(false)}
                className="rounded-xl bg-primary px-4 py-2 font-bold text-white hover:bg-[#09664E]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
