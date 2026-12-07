/** 招待キーを読みやすく表示する（K7QFM2XP → K7QF-M2XP） */
export function formatInviteCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code;
}

/** 招待リンク（LINE などで共有する用） */
export function inviteUrl(origin: string, code: string): string {
  return `${origin}/join/${code}`;
}
