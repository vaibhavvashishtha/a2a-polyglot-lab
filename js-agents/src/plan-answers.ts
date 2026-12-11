// The Catalogue team's answer rule, TypeScript port of python-plans/plan_answers.py. Plain code, no model.
// The Session 7 lesson in one file: never answer without a record to cite. No record -> NO_RECORD.
// A question plan data can't answer -> OUT_OF_SCOPE. Two plans match -> an answer, but with low confidence.
import { readFileSync } from 'node:fs';

const PLANS: any[] = JSON.parse(readFileSync(new URL('../../data/plans.json', import.meta.url), 'utf8')).plans;
const TARIFFS = PLANS.filter((p) => p.category === 'prepaid' || p.category === 'postpaid');

// The Session 7 scope guard: questions plan data can't answer, however good a citation looks.
const SCOPE: [RegExp, string][] = [
  [/\b(jio|airtel|vi|bsnl)\b/, 'Compares with another operator: plan data covers Vyom only.'],
  [/\bwill (the|it|they|there|prices?)\b|\bgo(ing)? up\b|\bnext (week|month|year)\b/, 'Asks about the future: plan data covers current plans only.'],
  [/\b(best|better|recommend|should (i|they|the customer))\b/, 'Asks for advice: the agent decides, the panel gives facts.'],
  [/\b(bill|account|balance|charged|refund)\b/, "Asks about the customer's own account: that needs the billing system."],
];

// Which field the question asks about, first match wins. Default: the plan's data allowance.
const FIELDS: [RegExp, string, string][] = [
  [/\bafter\b/, 'data.after', 'after the daily data'],
  [/per day|a day|daily/, 'data.perDayGB', 'GB a day'],
  [/monthly|a month|per month/, 'data.monthlyGB', 'GB a month'],
  [/how long|valid|validity/, 'validityDays', 'days'],
  [/\b5g\b/, 'fiveG', '5G'],
  [/price|cost/, 'priceINR', 'rupees'],
];

export type Citation = { recordId: string; version: number; field: string; value: unknown };
export type Result =
  | { outcome: 'ANSWER'; text: string; citations: Citation[]; confidence: number; note?: string }
  | { outcome: 'NO_RECORD' | 'OUT_OF_SCOPE'; reason: string };

function value(plan: any, path: string): any {
  let v = plan;
  for (const part of path.split('.')) {
    if (v === null || typeof v !== 'object' || !(part in v)) return undefined;
    v = v[part];
  }
  return v;
}

/** Structured lookup, not search: a plan matches on its id, its full name, or its price (and prepaid/postpaid). */
function retrieve(q: string): any[] {
  const numbers = new Set((q.replace(/,/g, '').match(/\d+/g) ?? []).map(Number));
  const category = q.includes('prepaid') ? 'prepaid' : q.includes('postpaid') ? 'postpaid' : null;
  return TARIFFS.filter((p) => q.includes(p.id.toLowerCase()) || q.includes(p.name.toLowerCase())
    || (numbers.has(p.priceINR) && (category === null || p.category === category)));
}

function sentence(plan: any, field: string, unit: string): [string, any] {
  let v = value(plan, field);
  if (v === undefined && field === 'data.perDayGB') { // postpaid plans count data by the month
    [field, unit] = ['data.monthlyGB', 'GB a month'];
    v = value(plan, field);
  }
  if (v === undefined) return ['', undefined];
  if (field === 'fiveG') return [`${plan.name} ${v ? 'includes' : 'does not include'} 5G.`, v];
  if (field === 'data.after') return [`After the daily data, ${plan.name} runs at ${v}.`, v];
  if (field === 'validityDays') return [`${plan.name} is valid for ${v} days.`, v];
  if (field === 'priceINR') return [`${plan.name} costs ₹${v}.`, v];
  return [`${plan.name} gives ${v} ${unit}.`, v];
}

export function answer(question: string): Result {
  const q = question.toLowerCase();
  for (const [pattern, reason] of SCOPE) if (pattern.test(q)) return { outcome: 'OUT_OF_SCOPE', reason };

  const plans = retrieve(q);
  if (!plans.length) return { outcome: 'NO_RECORD', reason: 'No plan record matches this question, so there is nothing to cite. The panel shows nothing rather than guess.' };

  const [, field, unit] = FIELDS.find(([pattern]) => pattern.test(q)) ?? [null, 'data.perDayGB', 'GB a day'];
  const sentences: string[] = [];
  const citations: Citation[] = [];
  for (const plan of plans) {
    const [t, v] = sentence(plan, field, unit);
    if (!t) continue;
    sentences.push(t);
    citations.push({ recordId: plan.id, version: plan.version, field: value(plan, field) !== undefined ? field : 'data.monthlyGB', value: v });
  }
  if (!citations.length) return { outcome: 'NO_RECORD', reason: `${plans[0].id} has no ${field}, so there is nothing to cite.` };
  if (citations.length > 1) {
    return { outcome: 'ANSWER', text: 'Two plans match: ' + sentences.join(' '), citations, confidence: 0.55, note: 'Ambiguous: ask which plan the customer has.' };
  }
  return { outcome: 'ANSWER', text: sentences[0], citations, confidence: 0.9 };
}
