"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Cloudflare Turnstile（ロボットではないことの確認）。
 * フォームの中に置くと、確認の結果を captchaToken という名前で一緒に送る。
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY が未設定なら何も出さない（Supabase 側の CAPTCHA も無効にしておく）。
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

/** CAPTCHA を使う設定か（使うなら、確認が終わるまで送信ボタンを押せないようにする） */
export const CAPTCHA_ENABLED = Boolean(SITE_KEY);
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

type Turnstile = {
  render: (
    el: HTMLElement,
    options: {
      sitekey: string;
      language?: string;
      size?: "normal" | "flexible" | "compact";
      callback: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let scriptPromise: Promise<Turnstile> | null = null;

function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject());
    script.onerror = () => {
      scriptPromise = null;
      reject();
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/** resetKey が変わるたびに確認をやり直す（トークンは1回しか使えないため、送信の結果を渡す） */
export function Captcha({
  resetKey,
  onTokenChange,
}: {
  resetKey?: unknown;
  /** 確認が済んで送信できる状態になったか */
  onTokenChange?: (ready: boolean) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);
  const [token, setTokenState] = useState("");
  const [failed, setFailed] = useState(false);
  const onChangeRef = useRef(onTokenChange);
  useEffect(() => {
    onChangeRef.current = onTokenChange;
  });
  const setToken = useCallback((value: string) => {
    setTokenState(value);
    if (value) setFailed(false);
    onChangeRef.current?.(Boolean(value));
  }, []);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current || widgetRef.current) return;
        widgetRef.current = turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          language: "ja",
          size: "flexible",
          callback: setToken,
          "expired-callback": () => setToken(""),
          "error-callback": () => {
            setToken("");
            setFailed(true);
          },
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widgetRef.current && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [setToken]);

  useEffect(() => {
    if (widgetRef.current && window.turnstile) {
      window.turnstile.reset(widgetRef.current);
      setToken("");
    }
  }, [resetKey, setToken]);

  if (!SITE_KEY) return null;
  return (
    <div>
      <div ref={containerRef} className="min-h-[65px]" />
      {failed && (
        <p className="mt-1 text-xs text-destructive">
          確認を読み込めませんでした。ページを再読み込みしてください。
        </p>
      )}
      <input type="hidden" name="captchaToken" value={token} />
    </div>
  );
}
