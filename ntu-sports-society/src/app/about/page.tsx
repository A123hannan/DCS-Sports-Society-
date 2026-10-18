import React from "react";
import { getCommittee, getContactDetails } from "@/lib/portal-data";
import { getPublicHeads } from "@/lib/heads-store";
import { getSports } from "@/lib/data";
import { Card } from "@/components/ui/Card";
import { AboutLeadership } from "@/components/layout/AboutLeadership";
import AboutContactForm from "./AboutContactForm";

export const dynamic = "force-dynamic";

export default function AboutPage() {
  const committee = getCommittee();
  const heads = getPublicHeads();
  const sportsById = Object.fromEntries(getSports().map((sport) => [sport.id, sport.name]));
  const contact = getContactDetails();

  const pillars = [
    {
      title: "Five days, six sports",
      desc: "Days 1 to 4 run the knockout preliminary rounds. Day 5 is dedicated exclusively to Finals Day.",
    },
    {
      title: "Men and women, separately",
      desc: "Every sport features parallel tournaments for men and women, ensuring equal competitive representation.",
    },
    {
      title: "All 31 classes",
      desc: "BSCS, SE, AI and CET classes from 1st, 3rd, 5th, and 7th semesters compete for departmental glory.",
    },
    {
      title: "Fair, clash-free play",
      desc: "Engine-validated schedule guarantees no player clashes and a minimum 60-minute rest between matches.",
    },
  ];

  const faqs = [
    {
      q: "How do I find my team's matches?",
      a: "Open the Schedule page, select Men or Women, and filter by your class or sport. You can also sign in to your Team Dashboard for a personalized match agenda.",
    },
    {
      q: "Why can't my team play back to back?",
      a: "To protect student athlete wellness and ensure competitive fairness, every team rests at least 60 minutes after concluding a match, in any sport.",
    },
    {
      q: "When are later rounds scheduled?",
      a: "Round 1 is fixed in advance. Later rounds keep provisional time slots until both winning teams emerge, at which point the match slot is dynamically resolved and locked in.",
    },
    {
      q: "Who do I contact about a score or fixture dispute?",
      a: "Reach out to the Sports Society desk at the Department of Computer Science, or submit an inquiry through the contact form below.",
    },
  ];

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Header */}
      <section className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            About the Society
          </span>
          <h1 className="mt-4 font-display text-4xl font-extrabold tracking-tight text-ink sm:text-5xl">
            Sport brings the department together.
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-muted">
            {contact.aboutDescription}
          </p>
        </div>
      </section>

      {/* Four Pillars */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {pillars.map((pillar, idx) => (
            <Card key={idx} hover className="p-5">
              <div className="font-display text-lg font-bold text-ink mb-2">
                {pillar.title}
              </div>
              <p className="text-sm leading-relaxed text-muted">
                {pillar.desc}
              </p>
            </Card>
          ))}
        </div>
      </section>

      <AboutLeadership
        committee={committee}
        heads={heads}
        sportsById={sportsById}
      />

      {/* FAQ Accordion */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl mb-6">
            Frequently Asked Questions
          </h2>
          <div className="space-y-3">
            {faqs.map((faq, idx) => (
              <details
                key={idx}
                className="group rounded-2xl border border-line bg-surface p-5 transition-colors open:bg-surface-alt/40"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between font-display text-base font-bold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg">
                  <span>{faq.q}</span>
                  <span className="ml-4 text-lg font-bold text-primary transition-transform group-open:rotate-45">
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted border-t border-line/40 pt-3">
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-6">
          <h2 className="font-display text-2xl font-bold text-ink sm:text-3xl">
            Contact the Society
          </h2>
          <p className="mt-1 text-sm text-muted">
            Have questions or feedback? Reach out to the committee desk.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Info Card */}
          <div className="lg:col-span-5">
            <Card className="h-full p-6 space-y-6">
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">
                  Email
                </div>
                <div className="mt-1 text-sm font-semibold text-ink">
                  [Email address placeholder]
                </div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">
                  Instagram
                </div>
                <div className="mt-1 text-sm font-semibold text-ink">
                  [Instagram handle placeholder]
                </div>
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-wider text-muted">
                  WhatsApp Helpline
                </div>
                <div className="mt-1 text-sm font-semibold text-ink">
                  [WhatsApp number placeholder]
                </div>
              </div>
              <div className="border-t border-surface-alt pt-4">
                <div className="text-xs font-bold uppercase tracking-wider text-muted">
                  Physical Office
                </div>
                <p className="mt-1 text-sm text-ink leading-relaxed">
                  Sports Society Desk, Department of Computer Science, <br />
                  National Textile University, Sheikhupura Road, Faisalabad.
                </p>
              </div>
            </Card>
          </div>

          {/* Form Card */}
          <div className="lg:col-span-7">
            <Card className="p-6">
              <AboutContactForm />
            </Card>
          </div>
        </div>
      </section>
    </div>
  );
}
