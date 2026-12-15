"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/Button";

export default function AboutContactForm() {
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (submitting) return;
    const form = e.currentTarget;
    setSubmitting(true);
    setSubmitted(false);
    setTimeout(() => {
      setSubmitting(false);
      setSubmitted(true);
      form.reset();
    }, 300);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {submitted && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
        >
          Thank you! Your message has been received by the Sports Society desk.
        </div>
      )}
      <div>
        <label
          htmlFor="contact-name"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted"
        >
          Your Name
        </label>
        <input
          id="contact-name"
          type="text"
          required
          placeholder="e.g. Ahmad Khan"
          className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label
          htmlFor="contact-class"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted"
        >
          Class / Roll Number
        </label>
        <input
          id="contact-class"
          type="text"
          placeholder="e.g. BSCS-3A (Optional)"
          className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <div>
        <label
          htmlFor="contact-msg"
          className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted"
        >
          Message
        </label>
        <textarea
          id="contact-msg"
          rows={4}
          required
          placeholder="How can the Sports Society assist your team?"
          className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
        />
      </div>

      <Button type="submit" variant="primary" loading={submitting} className="w-full sm:w-auto">
        {submitting ? "Sending..." : "Send Message"}
      </Button>
    </form>
  );
}
