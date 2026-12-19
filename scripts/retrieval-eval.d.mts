export interface Question {
  q: string;
  pages: string[];
  paraphrase?: boolean;
}
export interface Row {
  q: string;
  paraphrase: boolean;
  hit: boolean;
  top: string[];
}
export function bm25(docs: { path: string; text: string }[], query: string, k1?: number, b?: number): string[];
export function evaluate(
  questions: Question[],
  search: (q: string) => string[],
  k: number,
): { k: number; total: number; hit: number | null; plain: number | null; paraphrased: number | null; rows: Row[] };
