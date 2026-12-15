// Squad emoji options. The server holds the same list (supabase/migrations),
// generated with `node scripts/emoji-sql.mjs`.

export const SKIN_TONES = ['\u{1F3FB}', '\u{1F3FC}', '\u{1F3FD}', '\u{1F3FE}', '\u{1F3FF}'];

export interface EmojiFamily {
  name: string;
  bases: string[];
  skinTones: boolean;
}

export const EMOJI_FAMILIES: EmojiFamily[] = [
  { name: 'Skin tones', bases: ['💪', '👊', '✊', '🤜', '🙏', '🤝', '👍'], skinTones: true },
  { name: 'Hearts', bases: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎'], skinTones: false },
  { name: 'Circles', bases: ['🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪', '🟤'], skinTones: false },
  { name: 'Squares', bases: ['🟥', '🟧', '🟨', '🟩', '🟦', '🟪', '⬛', '⬜', '🟫'], skinTones: false },
  { name: 'Books', bases: ['📕', '📙', '📗', '📘'], skinTones: false },
  { name: 'Strength', bases: ['🦁', '🐺', '🦅', '🐻', '🦈', '🐂', '🦬', '🐢', '🔥', '⚓', '🛡️', '⚔️', '🏹', '⛰️', '🌋', '🌊', '🌺', '🪨', '👑', '🗝️'], skinTones: false },
];

/** Every allowed emoji, as exact strings. Each variant is its own emoji. */
export function variantsOf(family: EmojiFamily, base: string): string[] {
  return family.skinTones ? [base, ...SKIN_TONES.map((t) => base + t)] : [base];
}

export const ALL_EMOJI: string[] = EMOJI_FAMILIES.flatMap((f) => f.bases.flatMap((b) => variantsOf(f, b)));
