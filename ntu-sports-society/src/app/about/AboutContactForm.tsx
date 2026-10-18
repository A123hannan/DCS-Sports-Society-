"use client";

import React from "react";
import { Button } from "@/components/ui/Button";

export default function AboutContactForm() {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        alert("Thank you! Your message has been received.");
      }}
      className="space-y-4"
    >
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

      <Button type="submit" variant="primary" className="w-full sm:w-auto">
        Send Message
      </Button>
    </form>
  );
}
