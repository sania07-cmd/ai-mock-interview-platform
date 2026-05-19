const FILLER_WORDS = ["um", "uh", "like", "you know", "uh huh", "er", "err", "hmm", "well"];

/**
 * Remove filler words, fix spacing, and capitalize transcript
 * @param text Raw transcript from speech recognition
 * @returns Cleaned transcript
 */
export function cleanTranscript(text: string): string {
  if (!text) {
    return "";
  }

  let cleaned = text.toLowerCase().trim();

  // Remove filler words (case-insensitive)
  for (const filler of FILLER_WORDS) {
    const regex = new RegExp(`\\b${filler}\\b`, "gi");
    cleaned = cleaned.replace(regex, "");
  }

  // Remove extra spaces
  cleaned = cleaned.replace(/\s+/g, " ").trim();

  return addBasicPunctuation(cleaned);
}

/**
 * Add basic punctuation: period at end, capitalize first letter
 * @param text Input text
 * @returns Text with basic punctuation
 */
export function addBasicPunctuation(text: string): string {
  if (!text) {
    return "";
  }

  let result = text.trim();

  // Capitalize first letter
  if (result.length > 0) {
    result = result.charAt(0).toUpperCase() + result.slice(1);
  }

  // Add period if missing
  if (result && !result.endsWith(".") && !result.endsWith("?") && !result.endsWith("!")) {
    result += ".";
  }

  return result;
}

/**
 * Placeholder for AI-based enhancement (e.g., Gemini API)
 * Replace with actual AI call in Phase 4
 * @param text Input text
 * @returns Enhanced text (currently returns unchanged)
 */
export async function enhanceWithAI(text: string): Promise<string> {
  // TODO: Replace with Gemini API call in Phase 4
  // For now, return text unchanged
  return text;
}

/**
 * Full pipeline: clean → punctuate → (future AI)
 * @param text Raw transcript
 * @returns Processed text ready for display
 */
export function processTranscript(text: string): string {
  const cleaned = cleanTranscript(text);
  const punctuated = addBasicPunctuation(cleaned);
  return punctuated;
}
