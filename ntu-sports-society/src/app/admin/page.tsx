"use client";
import React, { useState } from "react";
import { useAuth } from "@/lib/auth/auth-context";
import { useRouter } from "next/navigation";

// Simple hard‑coded admin credentials (demo only)
const ADMIN_USERNAME = "admin";
const ADMIN_PASSWORD = "admin123";

export default function AdminPage() {
  const { role, setRole } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
      setRole("admin");
      setError(null);
      router.refresh();
    } else {
      setError("Invalid credentials");
    }
  };

  if (role !== "admin") {
    return (
      <div className="mx-auto max-w-md py-12">
        <h1 className="text-2xl font-bold mb-6 text-center">Admin Sign‑In</h1>
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="text"
            placeholder="Username"
            className="w-full rounded border p-2"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
          <input
            type="password"
            placeholder="Password"
            className="w-full rounded border p-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button
            type="submit"
            className="w-full rounded bg-primary px-4 py-2 font-semibold text-white hover:bg-primary/90"
          >
            Sign In
          </button>
        </form>
      </div>
    );
  }

  // Admin dashboard – placeholders for actual management UI
  return (
    <div className="mx-auto max-w-4xl py-10 space-y-8">
      <h1 className="text-3xl font-bold text-center">Admin Portal</h1>
      <section className="border p-6 rounded-lg shadow-sm">
        <h2 className="text-xl font-semibold mb-4">Assign Matches</h2>
        <p className="text-muted">Assign match schedules, set home/away teams, and edit venues.</p>
      </section>
      <section className="border p-6 rounded-lg shadow-sm">
        <h2 className="text-xl font-semibold mb-4">Manage Squads & Team Representatives</h2>
        <p className="text-muted">Create squads, designate captains, and assign a representative for each team.</p>
      </section>
      <section className="border p-6 rounded-lg shadow-sm">
        <h2 className="text-xl font-semibold mb-4">Roles & Permissions</h2>
        <p className="text-muted">Define roles (admin, scorer, team_rep) and grant appropriate authorities.</p>
      </section>
    </div>
  );
}
