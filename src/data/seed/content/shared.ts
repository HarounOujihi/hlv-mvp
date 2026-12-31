export interface Trilingual {
  fr: string;
  en: string;
  ar: string;
}

export interface TrilingualQuestion {
  prompt: Trilingual;
  options: Trilingual[];
  correct: number[];
  explanation: Trilingual;
}

export const T = (fr: string, en: string, ar: string): Trilingual => ({ fr, en, ar });

/** FR-only question: [prompt, options, correct indexes, explanation]. */
export type FrQuestion = [prompt: string, options: string[], correct: number[], explanation: string];
