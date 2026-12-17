"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

/** ホーム画面に追加したアプリ（PWA）として開いているか */
function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

const noop = () => () => {};

/** 戻ってきたと見なす時間（これより前に出かけた記録は使わない） */
const FRESH_MS = 60 * 60 * 1000;

/**
 * ほかのサイトへ出かけて、戻ってきたことを知る。
 * - ふつうのブラウザでは同じタブで開く（ブラウザの戻るボタンで戻れる）。ページを開き直しても分かるよう、
 *   出かけたことは sessionStorage に残す
 * - ホーム画面のアプリでは別の画面で開き、閉じて戻ったときに分かる
 */
export function useAwayReturn<T extends object>(key: string, onReturn?: (data: T) => void) {
  // サーバーでは「別の画面で開く」として描画し、ブラウザで判定し直す
  const sameTab = useSyncExternalStore(
    noop,
    () => !isStandalone(),
    () => false,
  );
  const [returned, setReturned] = useState(false);

  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== "visible") return;
      try {
        const raw = window.sessionStorage.getItem(key);
        if (!raw) return;
        const data = JSON.parse(raw) as T & { at: number };
        if (Date.now() - data.at > FRESH_MS) {
          window.sessionStorage.removeItem(key);
          return;
        }
        setReturned(true);
        onReturn?.(data);
      } catch {
        // sessionStorage が使えないときは、戻ってきたことは分からなくてよい
      }
    };
    const timer = window.setTimeout(check, 0);
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", check);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
    // onReturn は描画のたびに変わるので、key が変わったときだけ付け直す
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  /** リンクを押したときに呼ぶ */
  const leave = useCallback(
    (data: T) => {
      try {
        window.sessionStorage.setItem(key, JSON.stringify({ ...data, at: Date.now() }));
      } catch {
        // 保存できなくても、リンクはそのまま開く
      }
    },
    [key],
  );

  /** 取り込みが終わった・やめたときに呼ぶ */
  const clear = useCallback(() => {
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // 何もしない
    }
    setReturned(false);
  }, [key]);

  /** リンクに付ける属性（同じタブか、別の画面か） */
  const linkProps = sameTab ? {} : { target: "_blank", rel: "noopener noreferrer" };

  return { returned, leave, clear, linkProps, sameTab };
}
