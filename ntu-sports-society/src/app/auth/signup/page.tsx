"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Spinner } from "@/components/ui/Spinner";
import { notifyNavigationStart } from "@/components/layout/NavigationProgress";

function EyeIcon({ show }: { show: boolean }) {
  if (show) {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
        <line x1="1" y1="1" x2="23" y2="23" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function SignUpPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password, role: "visitor" }),
      });

      const data = await res.json();
      setLoading(false);

      if (!res.ok) {
        setError(data.error ?? "Sign-up failed. Please try again.");
        return;
      }

      setSuccess(true);
      window.dispatchEvent(new Event("auth-changed"));
      // Redirect after short delay so user sees success message
      setTimeout(() => {
        notifyNavigationStart("/");
        router.push("/");
        router.refresh();
      }, 900);
    } catch {
      setLoading(false);
      setError("Network error while creating account. Please try again.");
    }
  };

  return (
    <div style={S.page}>
      <div style={S.blob1} />
      <div style={S.blob2} />

      <div style={S.card}>
        {/* Brand */}
        <div style={S.brand}>
          <Image
            src="/Images/DCS Sports society Logo.jpg"
            alt="DCS Sports Society"
            width={56}
            height={56}
            style={{ borderRadius: "0.875rem", objectFit: "cover" }}
          />
          <div>
            <h1 style={S.title}>Create Account</h1>
            <p style={S.sub}>DCS Sports Society · NTU Faisalabad</p>
          </div>
        </div>

        {/* Success */}
        {success && (
          <div style={S.successBox}>
            ✅ &nbsp;Account created! Redirecting…
          </div>
        )}

        {/* Error */}
        {error && (
          <div style={S.errorBox} role="alert">
            ⚠️ &nbsp;{error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={S.form}>
          {/* Full Name */}
          <div style={S.field}>
            <label htmlFor="name" style={S.label}>Full Name</label>
            <div style={S.inputWrap}>
              <span style={S.icon}>👤</span>
              <input
                id="name"
                type="text"
                placeholder="e.g. Ahmad Khan"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={S.input}
                required
                autoFocus
              />
            </div>
          </div>

          {/* Email */}
          <div style={S.field}>
            <label htmlFor="email" style={S.label}>Email Address</label>
            <div style={S.inputWrap}>
              <span style={S.icon}>✉️</span>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={S.input}
                required
                autoComplete="email"
              />
            </div>
          </div>

          {/* Password */}
          <div style={S.field}>
            <label htmlFor="password" style={S.label}>Password</label>
            <div style={S.inputWrap}>
              <span style={S.icon}>🔒</span>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Min. 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={S.input}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={S.eyeBtn}
                title={showPassword ? "Hide password" : "Show password"}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <EyeIcon show={showPassword} />
              </button>
            </div>
          </div>

          {/* Confirm Password */}
          <div style={S.field}>
            <label htmlFor="confirm" style={S.label}>Confirm Password</label>
            <div style={S.inputWrap}>
              <span style={S.icon}>🔒</span>
              <input
                id="confirm"
                type={showConfirm ? "text" : "password"}
                placeholder="Repeat your password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                style={S.input}
                required
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                style={S.eyeBtn}
                title={showConfirm ? "Hide password" : "Show password"}
                aria-label={showConfirm ? "Hide password" : "Show password"}
              >
                <EyeIcon show={showConfirm} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || success}
            style={{
              ...S.btn,
              ...(loading || success ? S.btnDisabled : {}),
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "0.5rem",
            }}
          >
            {(loading || success) && <Spinner size="sm" />}
            <span>
              {loading ? "Creating account…" : success ? "Opening portal…" : "Create Account →"}
            </span>
          </button>
        </form>

        <p style={S.foot}>
          Already have an account?{" "}
          <Link href="/auth/login" style={S.link}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}

const S: Record<string, React.CSSProperties> = {
  page: {
    flex: 1,
    minHeight: "calc(100vh - 120px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background:
      "linear-gradient(145deg, #05192D 0%, #0A3D62 45%, #1565a0 100%)",
    padding: "2rem 1rem",
    position: "relative",
    overflow: "hidden",
  },
  blob1: {
    position: "absolute", top: "-15%", right: "-10%",
    width: "550px", height: "550px",
    background: "radial-gradient(circle, rgba(242,169,59,0.12) 0%, transparent 65%)",
    borderRadius: "50%", pointerEvents: "none",
  },
  blob2: {
    position: "absolute", bottom: "-15%", left: "-10%",
    width: "400px", height: "400px",
    background: "radial-gradient(circle, rgba(255,255,255,0.04) 0%, transparent 65%)",
    borderRadius: "50%", pointerEvents: "none",
  },
  card: {
    background: "rgba(255,255,255,0.98)",
    backdropFilter: "blur(24px)",
    borderRadius: "1.75rem",
    padding: "2.25rem 2rem",
    width: "100%",
    maxWidth: "460px",
    boxShadow: "0 32px 80px rgba(0,0,0,0.4)",
    position: "relative",
    zIndex: 1,
  },
  brand: {
    display: "flex",
    alignItems: "center",
    gap: "1rem",
    marginBottom: "1.5rem",
    paddingBottom: "1.25rem",
    borderBottom: "1.5px solid #E5EBEF",
  },
  title: { fontSize: "1.375rem", fontWeight: 800, color: "#0A1F33", margin: 0 },
  sub: { fontSize: "0.8rem", color: "#4A637D", margin: "0.2rem 0 0" },
  successBox: {
    background: "#F0FDF4", border: "1px solid #BBF7D0", color: "#15803D",
    borderRadius: "0.625rem", padding: "0.75rem 1rem",
    fontSize: "0.875rem", marginBottom: "1rem",
  },
  errorBox: {
    background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C",
    borderRadius: "0.625rem", padding: "0.75rem 1rem",
    fontSize: "0.875rem", marginBottom: "1rem",
  },
  form: { display: "flex", flexDirection: "column", gap: "0.875rem" },
  field: { display: "flex", flexDirection: "column", gap: "0.375rem" },
  label: { fontSize: "0.8125rem", fontWeight: 600, color: "#0A1F33" },
  inputWrap: {
    display: "flex", alignItems: "center",
    border: "1.5px solid #C0CAD1", borderRadius: "0.75rem",
    background: "#FAFBFC", overflow: "hidden",
  },
  icon: { padding: "0 0.75rem", fontSize: "1rem", flexShrink: 0 },
  input: {
    flex: 1, padding: "0.7rem 0.75rem 0.7rem 0",
    border: "none", outline: "none",
    fontSize: "0.9375rem", color: "#0A1F33",
    background: "transparent",
  },
  eyeBtn: {
    background: "none",
    border: "none",
    padding: "0 0.75rem",
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#64748B",
    outline: "none",
  },
  btn: {
    padding: "0.875rem",
    background: "linear-gradient(135deg, #1A6FBF 0%, #1565a0 100%)",
    color: "#fff", border: "none", borderRadius: "0.75rem",
    fontSize: "1rem", fontWeight: 700, cursor: "pointer",
    marginTop: "0.5rem",
    boxShadow: "0 6px 18px rgba(26,111,191,0.35)",
    transition: "transform 0.15s, opacity 0.15s",
  },
  btnDisabled: { opacity: 0.65, cursor: "not-allowed" },
  foot: {
    textAlign: "center", fontSize: "0.875rem",
    color: "#4A637D", marginTop: "1.25rem",
  },
  link: { color: "#1A6FBF", fontWeight: 700, textDecoration: "none" },
};
