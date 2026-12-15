"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";

interface ContactData {
  email: string;
  instagram: string;
  whatsapp: string;
  phone: string;
  office: string;
  timings: string;
  aboutDescription: string;
}

export default function ContactPage() {
  const [contact, setContact] = useState<ContactData>({
    email: "sports.society@dcs.ntu.edu.pk",
    instagram: "@ntu_dcs_sports",
    whatsapp: "+92 300 8654321",
    phone: "+92 41 9230081 Ext. 142",
    office: "DCS Sports Society Desk, Department of Computer Science, National Textile University, Faisalabad.",
    timings: "Monday – Friday: 9:00 AM – 5:00 PM",
    aboutDescription: "Run by students of the Department of Computer Science, National Textile University, Faisalabad.",
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleInquirySubmit = (e: React.FormEvent<HTMLFormElement>) => {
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

  useEffect(() => {
    fetch("/api/content", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.ok && data.contact) {
          setContact(data.contact);
        }
      })
      .catch((e) => console.warn("Failed to fetch contact details:", e));
  }, []);

  const emailHref = `mailto:${contact.email.trim()}`;
  const instagramValue = contact.instagram.trim();
  const instagramHref = /^https?:\/\//i.test(instagramValue)
    ? instagramValue
    : `https://www.instagram.com/${instagramValue.replace(/^@/, "")}/`;
  const whatsappDigits = contact.whatsapp.replace(/[^\d]/g, "");
  const whatsappNormalized = whatsappDigits.startsWith("0")
    ? `92${whatsappDigits.slice(1)}`
    : whatsappDigits;
  const whatsappHref = `https://wa.me/${whatsappNormalized}`;
  const phoneMain = contact.phone.split(/ext\.?/i)[0].trim();
  const phoneHref = `tel:${phoneMain.replace(/(?!^\+)[^\d]/g, "")}`;

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
      <div className="max-w-2xl">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
          Get in Touch
        </span>
        <h1 className="mt-3 font-display text-4xl font-extrabold tracking-tight text-ink">
          Contact NTU Sports Society
        </h1>
        <p className="mt-2 text-base text-muted">
          Need information regarding fixtures, squad registrations, or tournament rules?
          Our committee members are here to help.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <Card className="h-full p-6 space-y-6">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted">
                Official Email
              </div>
              <a
                href={emailHref}
                className="mt-1 inline-block break-all text-sm font-semibold text-primary hover:underline"
              >
                {contact.email}
              </a>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted">
                Instagram
              </div>
              <a
                href={instagramHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block break-all text-sm font-semibold text-primary hover:underline"
              >
                {contact.instagram}
              </a>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted">
                WhatsApp Coordinator
              </div>
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-1 inline-block text-sm font-semibold text-primary hover:underline"
              >
                {contact.whatsapp}
              </a>
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-muted">
                Phone / Ext.
              </div>
              <a
                href={phoneHref}
                className="mt-1 inline-block text-sm font-semibold text-primary hover:underline"
              >
                {contact.phone}
              </a>
            </div>
            <div className="border-t border-surface-alt pt-4">
              <div className="text-xs font-bold uppercase tracking-wider text-muted">
                Office & Timings
              </div>
              <p className="mt-1 text-sm text-ink leading-relaxed">
                {contact.office}
              </p>
              <p className="mt-1 text-xs text-muted">
                🕒 {contact.timings}
              </p>
            </div>
            <div className="border-t border-surface-alt pt-4">
              <Link
                href="/about#committee"
                className="text-xs font-bold text-primary hover:underline"
              >
                Meet the Executive Committee →
              </Link>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card className="p-6">
            <h2 className="font-display text-xl font-bold text-ink mb-4">
              Send us a message
            </h2>
            <form onSubmit={handleInquirySubmit} className="space-y-4">
              {submitted && (
                <div
                  role="status"
                  className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800"
                >
                  Message submitted! The committee will respond shortly.
                </div>
              )}
              <div>
                <label
                  htmlFor="contact-name"
                  className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
                >
                  Full Name
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  placeholder="e.g. Usman Tariq"
                  className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-email"
                  className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
                >
                  Email Address
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  placeholder="name@student.ntu.edu.pk"
                  className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-team"
                  className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
                >
                  Class / Team Affiliation
                </label>
                <input
                  id="contact-team"
                  type="text"
                  placeholder="e.g. BSCS-5A"
                  className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div>
                <label
                  htmlFor="contact-body"
                  className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
                >
                  Message
                </label>
                <textarea
                  id="contact-body"
                  rows={4}
                  required
                  placeholder="What is your query or fixture feedback?"
                  className="w-full rounded-xl border border-line bg-surface-alt px-4 py-2.5 text-sm text-ink transition-all focus:border-primary focus:bg-surface focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <Button type="submit" variant="primary" loading={submitting}>
                {submitting ? "Submitting..." : "Submit Inquiry"}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
