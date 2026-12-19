declare module "pdf-parse" {
  export default function pdfParse(
    data: Buffer,
    options?: Record<string, unknown>
  ): Promise<{ text: string; numpages?: number }>;
}

declare module "pdf-parse/lib/pdf-parse.js" {
  export default function pdfParse(
    data: Buffer,
    options?: Record<string, unknown>
  ): Promise<{ text: string; numpages?: number }>;
}
