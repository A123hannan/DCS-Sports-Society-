import { describe, expect, it } from "vitest";
import type { StoredHead } from "@/lib/types";
import { createHeadSessionProof, verifyHeadSessionProof } from "@/lib/heads-store";

describe("sports head session proof", () => {
  const head: StoredHead = {
    id: "head-test",
    name: "Test Head",
    sportId: "cricket",
    designation: "Cricket Head",
    image: "/test.jpg",
    phone: "+92 300 1234567",
    contactEmail: "contact@example.com",
    email: "head.test@dcs.ntu.edu.pk",
    password: "generated-password",
    createdAt: "2026-01-01T00:00:00.000Z",
  };

  it("validates a proof and rejects a proof for another head or issue time", () => {
    const proof = createHeadSessionProof(head, 123456789);

    expect(verifyHeadSessionProof(head, 123456789, proof)).toBe(true);
    expect(verifyHeadSessionProof({ ...head, id: "another-head" }, 123456789, proof)).toBe(false);
    expect(verifyHeadSessionProof(head, 123456790, proof)).toBe(false);
    expect(verifyHeadSessionProof(head, 123456789, "invalid")).toBe(false);
  });
});
