"use client";

import { useEffect, useState } from "react";
import { ImageUploadField } from "@/components/admin/ImageUploadField";
import { PhotoLightbox } from "@/components/ui/PhotoLightbox";
import Link from "next/link";

interface HeadRecord {
  id: string;
  name: string;
  sportId: string;
  designation: string;
  image: string;
  phone: string;
  contactEmail: string;
  email: string;
  password: string;
  createdAt: string;
}

interface SportOption {
  id: string;
  name: string;
}

interface HeadForm {
  name: string;
  sportId: string;
  designation: string;
  image: string;
  phone: string;
  contactEmail: string;
}

const emptyForm: HeadForm = {
  name: "",
  sportId: "",
  designation: "",
  image: "",
  phone: "",
  contactEmail: "",
};

export function HeadManagement() {
  const [heads, setHeads] = useState<HeadRecord[]>([]);
  const [sports, setSports] = useState<SportOption[]>([]);
  const [form, setForm] = useState<HeadForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [credentials, setCredentials] = useState<{ name: string; email: string; password: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [needsAdminLogin, setNeedsAdminLogin] = useState(false);
  const [notice, setNotice] = useState("");

  const loadData = async () => {
    setLoading(true);
    try {
      const [headsResponse, sportsResponse] = await Promise.all([
        fetch("/api/admin/heads", { cache: "no-store" }),
        fetch("/api/admin/squads", { cache: "no-store" }),
      ]);
      const [headsResult, sportsResult] = await Promise.all([headsResponse.json(), sportsResponse.json()]);
      if (!headsResponse.ok) {
        if (headsResponse.status === 401 || headsResponse.status === 403) {
          setNeedsAdminLogin(true);
          throw new Error("Your administrator session is missing or expired. Sign in again using the administrator account.");
        }
        throw new Error(headsResult.error || "Could not load sports heads.");
      }
      if (!sportsResponse.ok) throw new Error(sportsResult.error || "Could not load sports.");
      setHeads(headsResult.heads || []);
      setSports(sportsResult.sports || []);
      setNeedsAdminLogin(false);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not load sports head data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const startCreate = () => {
    setFormOpen(true);
    setForm({ ...emptyForm, sportId: sports[0]?.id ?? "" });
    setEditingId(null);
    setPhoto(null);
    setCredentials(null);
    setError("");
    setNotice("");
  };

  const startEdit = (head: HeadRecord) => {
    setFormOpen(true);
    setForm({
      name: head.name,
      sportId: head.sportId,
      designation: head.designation,
      image: head.image,
      phone: head.phone,
      contactEmail: head.contactEmail,
    });
    setEditingId(head.id);
    setPhoto(null);
    setCredentials(null);
    setError("");
    setNotice("");
  };

  const save = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      let image = form.image;
      if (!image && !photo) throw new Error("Upload a photo for the sports head.");
      if (photo) {
        const upload = new FormData();
        upload.set("file", photo);
        const uploadResponse = await fetch("/api/admin/media", { method: "POST", body: upload });
        const uploadResult = await uploadResponse.json();
        if (!uploadResponse.ok || typeof uploadResult.url !== "string") {
          throw new Error(uploadResult.error || "Could not upload the head photo.");
        }
        image = uploadResult.url;
      }
      const response = await fetch("/api/admin/heads", {
        method: editingId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, image, ...(editingId ? { id: editingId } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not save sports head.");
      if (editingId) {
        setNotice(`${form.name} updated.`);
        setEditingId(null);
        setForm(emptyForm);
        setPhoto(null);
        setFormOpen(false);
      } else {
        setCredentials({ name: result.credentials.name, email: result.credentials.email, password: result.credentials.password });
        setNotice("Sports head created. Copy the generated sign-in credentials now.");
        setForm(emptyForm);
        setPhoto(null);
        setFormOpen(false);
      }
      await loadData();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not save sports head.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (head: HeadRecord) => {
    if (!window.confirm(`Delete ${head.name}'s sports head account? This immediately removes portal access.`)) return;
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/heads?id=${encodeURIComponent(head.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not delete sports head.");
      if (editingId === head.id) {
        setEditingId(null);
        setForm(emptyForm);
        setFormOpen(false);
      }
      setNotice(`${head.name} deleted.`);
      await loadData();
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "Could not delete sports head.");
    }
  };

  return (
    <section className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Sports Heads</h2>
          <p className="mt-1 text-sm text-slate-400">Manage sport leads and their sport-scoped tournament portal access.</p>
        </div>
        <button onClick={startCreate} className="min-h-11 rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-950">
          Add Sports Head
        </button>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-900 bg-red-950/50 p-3 text-sm text-red-300">
          <p>{error}</p>
          {needsAdminLogin && (
            <Link
              href="/auth/login?from=%2Fadmin"
              className="mt-2 inline-flex min-h-11 items-center font-bold text-amber-300 underline underline-offset-4"
            >
              Sign in again
            </Link>
          )}
        </div>
      )}
      {notice && <p role="status" className="rounded-xl border border-emerald-900 bg-emerald-950/40 p-3 text-sm text-emerald-300">{notice}</p>}
      {credentials && (
        <aside className="rounded-2xl border border-amber-700 bg-amber-950/30 p-5">
          <h3 className="font-bold text-amber-200">Generated sign-in credentials for {credentials.name}</h3>
          <p className="mt-1 text-sm text-slate-300">This is the head&apos;s permanent portal password. Administrators can also view it in the head&apos;s card below.</p>
          <dl className="mt-3 grid min-w-0 gap-2 text-sm sm:grid-cols-2">
            <div className="min-w-0"><dt className="text-slate-400">Login email</dt><dd className="break-all font-mono text-white">{credentials.email}</dd></div>
            <div><dt className="text-slate-400">Portal password</dt><dd className="break-all font-mono text-white">{credentials.password}</dd></div>
          </dl>
          <button onClick={() => navigator.clipboard?.writeText(`Email: ${credentials.email}\nPassword: ${credentials.password}`)} className="mt-3 min-h-10 rounded-lg border border-amber-700 px-3 text-xs font-bold text-amber-200">
            Copy credentials
          </button>
        </aside>
      )}

      {formOpen && (
        <form onSubmit={save} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <h3 className="font-bold text-white">{editingId ? "Edit sports head" : "New sports head"}</h3>
            <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); setPhoto(null); setError(""); setFormOpen(false); }} className="min-h-10 rounded-lg border border-slate-700 px-3 text-sm text-slate-300">
                Close form
            </button>
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Full name
              <input required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm normal-case text-white" />
            </label>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Sport
              <select required value={form.sportId} onChange={(event) => setForm({ ...form, sportId: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm normal-case text-white">
                {sports.map((sport) => <option key={sport.id} value={sport.id}>{sport.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Designation
              <input required maxLength={120} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} placeholder="e.g. Cricket Head" className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm normal-case text-white" />
            </label>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Phone number
              <input required type="tel" maxLength={40} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm normal-case text-white" />
            </label>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-300 md:col-span-2">
              Contact email
              <input required type="email" maxLength={254} value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} className="mt-1.5 min-h-11 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 text-sm normal-case text-white" />
            </label>
          </div>
          <ImageUploadField label="Head photo" value={form.image} onFileChange={setPhoto} />
          <div className="flex flex-wrap gap-2">
            <button disabled={saving || loading} className="min-h-11 rounded-xl bg-amber-400 px-5 font-bold text-slate-950 disabled:opacity-60">
              {saving ? "Saving…" : editingId ? "Save changes" : "Create head"}
            </button>
            {editingId && <button type="button" onClick={() => { setEditingId(null); setForm(emptyForm); setPhoto(null); }} className="min-h-11 rounded-xl border border-slate-700 px-4 text-sm font-bold text-slate-300">Cancel</button>}
          </div>
        </form>
      )}

      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {loading ? <p className="text-sm text-slate-400">Loading sports heads…</p> : heads.map((head) => (
          <article key={head.id} className="min-w-0 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
            <div className="flex min-w-0 items-start gap-4">
              {head.image ? <PhotoLightbox src={head.image} alt={`${head.name} photo`} className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-800" imageClassName="object-contain" sizes="64px" /> : <div className="h-16 w-16 shrink-0 rounded-xl bg-slate-800" />}
              <div className="min-w-0 flex-1">
                <h3 className="break-words font-bold text-white">{head.name}</h3>
                <p className="mt-0.5 text-sm text-amber-300">{head.designation}</p>
                <p className="text-xs text-slate-400">{sports.find((sport) => sport.id === head.sportId)?.name ?? head.sportId}</p>
              </div>
            </div>
            <div className="mt-4 space-y-1 break-all text-sm text-slate-300">
              <p>{head.phone}</p>
              <p>{head.contactEmail}</p>
              <p className="text-xs text-slate-500">Portal login: {head.email}</p>
              <p className="pt-1 text-xs font-semibold text-amber-300">Portal password (admin only)</p>
              <p className="break-all font-mono text-sm text-white">{head.password}</p>
            </div>
            <div className="mt-4 flex gap-2">
              <button onClick={() => startEdit(head)} className="min-h-10 flex-1 rounded-lg border border-slate-700 px-3 text-sm font-bold text-slate-200">Edit</button>
              <button onClick={() => void remove(head)} className="min-h-10 rounded-lg border border-red-900 px-3 text-sm font-bold text-red-300">Delete</button>
            </div>
          </article>
        ))}
        {!loading && heads.length === 0 && <p className="text-sm text-slate-400">No sports heads have been added yet.</p>}
      </div>
    </section>
  );
}
