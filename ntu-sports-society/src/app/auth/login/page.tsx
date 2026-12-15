"use client";
import { useState, Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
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

function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const from = params.get("from") ?? "/";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || redirecting) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = await res.json();

      if (!res.ok) {
        setLoading(false);
        setError(data.error ?? "Login failed.");
        return;
      }

      setLoading(false);
      setRedirecting(true);
      window.dispatchEvent(new Event("auth-changed"));

      const target =
        data.role === "admin"
          ? "/admin"
          : data.role === "scorer"
            ? "/scorer"
            : data.role === "class_rep"
              ? "/rep"
              : data.role === "head"
                ? "/head"
                : from === "/auth/login"
                  ? "/"
                  : from;

      notifyNavigationStart(target);
      router.push(target);
      router.refresh();
    } catch {
      setLoading(false);
      setRedirecting(false);
      setError("Network error while signing in. Please try again.");
    }
  };

  return (
    <div style={styles.page}>
      {/* Animated background blobs */}
      <div style={styles.blob1} />
      <div style={styles.blob2} />
      <div style={styles.blob3} />

      <div style={styles.card}>
        {/* Brand */}
        <div style={styles.brand}>
          <div style={styles.logoWrap}>
            <Image
              src="/Images/DCS Sports society Logo.jpg"
              alt="DCS Sports Society"
              width={72}
              height={72}
              style={{ width: "100%", height: "100%", objectFit: "contain" }}
            />
          </div>
          <h1 style={styles.title}>DCS Sports Society</h1>
          <p style={styles.subtitle}>National Textile University · Faisalabad</p>
        </div>

        {/* Divider */}
        <div style={styles.divider}>
          <span style={styles.dividerLabel}>Sign in to continue</span>
        </div>

        {error && (
          <div style={styles.errorBox} role="alert">
            ⚠️ &nbsp;{error}
          </div>
        )}

        <form onSubmit={handleLogin} style={styles.form}>
          <div style={styles.field}>
            <label htmlFor="email" style={styles.label}>Email Address</label>
            <div style={styles.inputWrap}>
              <span style={styles.inputIcon}>✉️</span>
              <input
                id="email"
                type="email"
                placeholder="Enter your email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={styles.input}
                required
                autoComplete="email"
                autoFocus
              />
            </div>
          </div>

          <div style={styles.field}>
            <label htmlFor="password" style={styles.label}>Password</label>
            <div style={styles.inputWrap}>
              <span style={styles.inputIcon}>🔒</span>
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={styles.input}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                style={styles.eyeBtn}
                title={showPassword ? "Hide password" : "Show password"}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                <EyeIcon show={showPassword} />
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading || redirecting}
            style={{ ...styles.btn, ...(loading || redirecting ? styles.btnDisabled : {}) }}
          >
            {loading || redirecting ? (
              <span style={styles.btnLoading}>
                <span style={styles.spinner} />
                {redirecting ? "Opening portal…" : "Signing in…"}
              </span>
            ) : (
              "Sign In →"
            )}
          </button>
        </form>

        {/* Info cards */}
        <div style={styles.infoGrid}>
          <div style={styles.infoCard}>
            <span style={{ fontSize: "1.25rem" }}>🛡️</span>
            <div>
              <p style={styles.infoTitle}>Admin</p>
              <p style={styles.infoDesc}>Full control</p>
            </div>
          </div>
          <div style={styles.infoCard}>
            <span style={{ fontSize: "1.25rem" }}>📋</span>
            <div>
              <p style={styles.infoTitle}>Scorer</p>
              <p style={styles.infoDesc}>Live scoring</p>
            </div>
          </div>
        </div>

        <p style={styles.foot}>
          NTU DCS Sports Society &copy; {new Date().getFullYear()}
        </p>
        <p style={{ ...styles.foot, marginTop: "0.5rem" }}>
          New here?{" "}
          <Link href="/auth/signup" style={{ color: "#1A6FBF", fontWeight: 700, textDecoration: "none" }}>
            Create an account →
          </Link>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    flex: 1,
    minHeight: "calc(100vh - 120px)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "linear-gradient(145deg, #05192D 0%, #0A3D62 45%, #0B5E94 100%)",
    padding: "1.5rem",
    position: "relative",
    overflow: "hidden",
  },
  blob1: {
    position: "absolute", top: "-15%", right: "-10%",
    width: "600px", height: "600px",
    background: "radial-gradient(circle, rgba(242,169,59,0.12) 0%, transparent 65%)",
    borderRadius: "50%", pointerEvents: "none",
    animation: "pulse 8s ease-in-out infinite",
  },
  blob2: {
    position: "absolute", bottom: "-20%", left: "-10%",
    width: "500px", height: "500px",
    background: "radial-gradient(circle, rgba(255,255,255,0.04) 0%, transparent 65%)",
    borderRadius: "50%", pointerEvents: "none",
  },
  blob3: {
    position: "absolute", top: "40%", left: "30%",
    width: "300px", height: "300px",
    background: "radial-gradient(circle, rgba(242,169,59,0.06) 0%, transparent 65%)",
    borderRadius: "50%", pointerEvents: "none",
  },
  card: {
    background: "rgba(255,255,255,0.97)",
    backdropFilter: "blur(24px)",
    borderRadius: "1.75rem",
    padding: "2.25rem clamp(1.125rem, 4vw, 2.25rem)",
    width: "100%",
    maxWidth: "440px",
    boxShadow: "0 32px 80px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.1)",
    position: "relative",
    zIndex: 1,
  },
  brand: { textAlign: "center", marginBottom: "1.5rem" },
  logoWrap: {
    width: "72px", height: "72px",
    background: "#fff",
    borderRadius: "1.25rem",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: "1rem",
    overflow: "hidden",
    boxShadow: "0 8px 24px rgba(10,61,98,0.35)",
  },
  title: {
    fontSize: "1.5rem", fontWeight: 800, color: "#0A1F33",
    margin: "0 0 0.25rem", letterSpacing: "-0.02em",
  },
  subtitle: { fontSize: "0.8125rem", color: "#4A637D", margin: 0 },
  divider: {
    display: "flex", alignItems: "center", gap: "0.75rem",
    margin: "1.25rem 0",
  },
  dividerLabel: {
    fontSize: "0.75rem", fontWeight: 600, color: "#4A637D",
    textTransform: "uppercase", letterSpacing: "0.06em",
    whiteSpace: "nowrap",
    flex: 1, textAlign: "center",
    borderBottom: "1.5px solid #E5EBEF",
    lineHeight: 0,
    padding: "0 0.75rem",
  },
  errorBox: {
    background: "#FEF2F2", border: "1px solid #FECACA", color: "#B91C1C",
    borderRadius: "0.625rem", padding: "0.75rem 1rem",
    fontSize: "0.875rem", marginBottom: "1rem",
  },
  form: { display: "flex", flexDirection: "column", gap: "1rem" },
  field: { display: "flex", flexDirection: "column", gap: "0.375rem" },
  label: { fontSize: "0.8125rem", fontWeight: 600, color: "#0A1F33" },
  inputWrap: {
    display: "flex", alignItems: "center",
    border: "1.5px solid #C0CAD1", borderRadius: "0.75rem",
    background: "#FAFBFC", overflow: "hidden",
    transition: "border-color 0.2s",
  },
  inputIcon: {
    padding: "0 0.75rem",
    fontSize: "1rem",
    flexShrink: 0,
  },
  input: {
    flex: 1,
    minWidth: 0,
    width: "100%",
    padding: "0.75rem 0.5rem 0.75rem 0",
    border: "none", outline: "none",
    fontSize: "0.9375rem", color: "#0A1F33",
    background: "transparent",
  },
  eyeBtn: {
    background: "none",
    border: "none",
    width: "42px",
    height: "42px",
    flexShrink: 0,
    padding: 0,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    color: "#64748B",
    outline: "none",
  },
  btn: {
    padding: "0.875rem",
    background: "linear-gradient(135deg, #0A3D62 0%, #1565a0 100%)",
    color: "#fff", border: "none", borderRadius: "0.75rem",
    fontSize: "1rem", fontWeight: 700, cursor: "pointer",
    marginTop: "0.5rem",
    boxShadow: "0 6px 18px rgba(10,61,98,0.35)",
    letterSpacing: "0.01em",
    transition: "transform 0.15s, box-shadow 0.15s",
  },
  btnDisabled: { opacity: 0.65, cursor: "not-allowed", transform: "none" },
  btnLoading: { display: "flex", alignItems: "center", gap: "0.5rem", justifyContent: "center" },
  spinner: {
    width: "16px", height: "16px",
    border: "2px solid rgba(255,255,255,0.3)",
    borderTopColor: "#fff",
    borderRadius: "50%",
    animation: "spin 0.7s linear infinite",
    display: "inline-block",
  },
  infoGrid: {
    display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.75rem",
    marginTop: "1.5rem",
  },
  infoCard: {
    display: "flex", alignItems: "center", gap: "0.625rem",
    padding: "0.75rem",
    background: "#F4F6F8", borderRadius: "0.75rem",
    border: "1px solid #E5EBEF",
  },
  infoTitle: { fontSize: "0.8125rem", fontWeight: 700, color: "#0A1F33", margin: 0 },
  infoDesc: { fontSize: "0.6875rem", color: "#4A637D", margin: 0 },
  foot: { textAlign: "center", fontSize: "0.75rem", color: "#4A637D", marginTop: "1.5rem" },
};
