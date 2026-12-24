// Splits a description like "Fabric: … Work: … Style: …" into labelled sections for display.
// Text without those labels stays as one section, so plain descriptions render unchanged.
const LABELS = "Fabric|Work|Style|Perfect for|Colour|Care|Fit|Includes|Occasion";
const SPLIT = new RegExp(`\\s*(?=\\b(?:${LABELS})\\s*:)`);
const LABELLED = new RegExp(`^(${LABELS})\\s*:\\s*([\\s\\S]*)$`);

export function describeSections(text: string): Array<{ label: string; text: string }> {
  return text
    .split(/\n+/)
    .flatMap((line) => line.split(SPLIT))
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const match = part.match(LABELLED);
      return match ? { label: match[1], text: match[2].trim() } : { label: "", text: part };
    });
}
