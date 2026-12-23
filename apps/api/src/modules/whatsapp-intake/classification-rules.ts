import { RequestPriority } from '@prisma/client';

/**
 * Simple, auditable keyword classification for inbound WhatsApp messages (chosen over an
 * LLM-based classifier per the product decision: no external AI dependency, fully
 * deterministic, free, and every match can be explained in the ticket's internal notes).
 * Checked in order — the first category whose keyword appears in the (lowercased) message
 * wins. Falls back to GENERAL/MEDIUM when nothing matches. Mirrors the service categories
 * seeded in prisma/seed.ts — keep both in sync when adding a category.
 */
export interface ClassificationRule {
  categoryKey: string;
  keywords: string[];
}

export const CATEGORY_RULES: ClassificationRule[] = [
  {
    categoryKey: 'HVAC',
    keywords: [
      'ac ',
      ' ac',
      'air condition',
      'air conditioner',
      'cooling',
      'not cold',
      'hvac',
      'تكييف',
      'مكيف',
      'تبريد',
    ],
  },
  {
    categoryKey: 'PLUMBING',
    keywords: [
      'leak',
      'water',
      'pipe',
      'drain',
      'toilet',
      'faucet',
      'flooding',
      'تسريب',
      'مياه',
      'سباكة',
      'مجاري',
      'صنبور',
    ],
  },
  {
    categoryKey: 'ELECTRICAL',
    keywords: [
      'power',
      'electric',
      'outlet',
      'breaker',
      'short circuit',
      'no light',
      'كهرباء',
      'كهربائي',
      'انقطاع التيار',
    ],
  },
  {
    categoryKey: 'CARPENTRY',
    keywords: ['door', 'window', 'cabinet', 'lock', 'hinge', 'باب', 'نجارة', 'خزانة', 'قفل'],
  },
  {
    categoryKey: 'PAINTING',
    keywords: ['paint', 'wall crack', 'peeling', 'دهان', 'طلاء', 'تشقق'],
  },
];

export const FALLBACK_CATEGORY_KEY = 'GENERAL';

const URGENT_KEYWORDS = ['urgent', 'emergency', 'asap', 'فوري', 'طارئ', 'عاجل'];
const HIGH_KEYWORDS = ['no power', 'no water', 'not working', 'flood', 'لا يوجد', 'انقطع'];

export interface ClassificationResult {
  categoryKey: string;
  priority: RequestPriority;
  matchedKeyword: string | null;
}

export function classifyMessage(rawText: string): ClassificationResult {
  const text = ` ${rawText.toLowerCase()} `;

  let categoryKey = FALLBACK_CATEGORY_KEY;
  let matchedKeyword: string | null = null;
  for (const rule of CATEGORY_RULES) {
    const hit = rule.keywords.find((k) => text.includes(k));
    if (hit) {
      categoryKey = rule.categoryKey;
      matchedKeyword = hit;
      break;
    }
  }

  let priority: RequestPriority = RequestPriority.MEDIUM;
  if (URGENT_KEYWORDS.some((k) => text.includes(k))) {
    priority = RequestPriority.URGENT;
  } else if (HIGH_KEYWORDS.some((k) => text.includes(k))) {
    priority = RequestPriority.HIGH;
  }

  return { categoryKey, priority, matchedKeyword };
}
