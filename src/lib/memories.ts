export const PHOTO_BUCKET = "quest-photos";

/** 1 回に選べる写真の数 */
export const MAX_PHOTOS_PER_UPLOAD = 20;

export type QuestPhoto = {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
  caption: string | null;
  uploadedBy: string | null;
  createdAt: string;
};

export type MemoryNote = {
  id: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  body: string;
  createdAt: string;
};
