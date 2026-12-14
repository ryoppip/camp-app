"use client";

/** ルートのレイアウトでエラーが起きたとき。CSS が読めないこともあるので、見た目はここで書く */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="ja">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#faf8f3",
          color: "#2b2b2b",
          fontFamily: "sans-serif",
          textAlign: "center",
          padding: 24,
        }}
      >
        <title>エラー | CAMP GUILD</title>
        <div style={{ maxWidth: 360 }}>
          <p style={{ fontSize: 12, letterSpacing: "0.2em", color: "#c8743a" }}>ERROR</p>
          <h1 style={{ fontSize: 22, margin: "12px 0" }}>うまく表示できませんでした</h1>
          <p style={{ fontSize: 14, lineHeight: 1.7, color: "#6b6b6b" }}>
            少し待ってから、もう一度お試しください。
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              marginTop: 24,
              width: "100%",
              height: 48,
              border: 0,
              borderRadius: 10,
              background: "#2f4a3a",
              color: "#faf8f3",
              fontSize: 16,
            }}
          >
            もう一度読み込む
          </button>
        </div>
      </body>
    </html>
  );
}
