import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

// 名前から決まる落ち着いた背景色（同じ人は常に同じ色）
const TONES = [
  "bg-forest-soft text-forest",
  "bg-sand text-[#5b4a2c]",
  "bg-[#efe1d3] text-[#8a4f24]",
  "bg-[#e3e7ec] text-[#3d4a5a]",
  "bg-[#e8e4ee] text-[#4f4466]",
] as const;

function toneFor(seed: string) {
  let hash = 0;
  for (const ch of seed) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[hash % TONES.length];
}

export function UserAvatar({
  name,
  src,
  seed,
  className,
}: {
  name: string;
  src?: string | null;
  /** 色を決める値（ユーザー ID など）。省略時は名前 */
  seed?: string;
  className?: string;
}) {
  const initial = Array.from(name.trim())[0] ?? "?";
  return (
    <Avatar className={cn("size-9", className)}>
      {src && <AvatarImage src={src} alt="" />}
      <AvatarFallback className={cn("text-sm font-medium", toneFor(seed ?? name))}>
        {initial}
      </AvatarFallback>
    </Avatar>
  );
}
