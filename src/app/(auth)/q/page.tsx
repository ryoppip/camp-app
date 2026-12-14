import type { Metadata } from "next";
import { LiffEntry } from "./liff-entry";

export const metadata: Metadata = { title: "クエストの招待" };

/** LIFF のエンドポイント。liff.line.me から来たら、招待ページへ進める */
export default function LiffEntryPage() {
  return <LiffEntry />;
}
