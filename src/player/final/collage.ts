// FR-59: the shareable "Rückblick" image, drawn on the phone (1080×1920,
// story format for WhatsApp / Instagram / email). The avatar is the SVG the
// page already shows, serialized; a profile photo is inlined as a data URL
// (an SVG drawn as an image may not load other files). If the photo can't
// be fetched, the animal version is used.

export type Tile = { value: string; label: string };

export type CollageInput = {
  name: string;
  familyName: string;
  familyHex: string;
  title: string;
  subtitle: string;
  tiles: Tile[];
  lines: string[];
  /** The page's avatar SVG with photo, and the same character without photo. */
  avatar: SVGSVGElement | null;
  avatarFallback: SVGSVGElement | null;
};

const W = 1080;
const H = 1920;
const PINE = "#12372a";
const PINE_DEEP = "#0b261c";
const CREAM = "#f6f1e4";
const GOLD = "#c9a227";
const GOLD_SOFT = "#e3c766";
const TILES_TOP = 1150;
const DISPLAY = '"Bricolage Grotesque Variable", system-ui, sans-serif';

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("image"));
    img.src = src;
  });
}

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url.split("#")[0]);
  if (!response.ok) throw new Error("fetch");
  const blob = await response.blob();
  return await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("read"));
    reader.readAsDataURL(blob);
  });
}

/** The avatar as an image; photo inlined, or the animal if that fails. */
async function avatarImage(svg: SVGSVGElement | null, fallback: SVGSVGElement | null): Promise<HTMLImageElement | null> {
  const render = async (source: SVGSVGElement) => {
    const clone = source.cloneNode(true) as SVGSVGElement;
    clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    for (const image of Array.from(clone.querySelectorAll("image"))) {
      const href = image.getAttribute("href");
      if (href && !href.startsWith("data:")) image.setAttribute("href", await toDataUrl(href));
    }
    const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: "image/svg+xml" });
    const url = URL.createObjectURL(blob);
    try {
      return await loadImage(url);
    } finally {
      URL.revokeObjectURL(url);
    }
  };
  for (const source of [svg, fallback]) {
    if (!source) continue;
    try {
      return await render(source);
    } catch {
      // try the next one
    }
  }
  return null;
}

/** Largest font size ≤ max at which the text fits the width. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, width: number): number {
  let size = max;
  ctx.font = `${weight} ${size}px ${DISPLAY}`;
  while (size > 20 && ctx.measureText(text).width > width) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${DISPLAY}`;
  }
  return size;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function snowflakes(ctx: CanvasRenderingContext2D) {
  // Fixed pseudo-random dots, the same on every phone.
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  ctx.fillStyle = CREAM;
  for (let i = 0; i < 70; i++) {
    ctx.globalAlpha = 0.05 + rnd() * 0.12;
    ctx.beginPath();
    ctx.arc(rnd() * W, rnd() * H, 2 + rnd() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export async function drawCollage(input: CollageInput): Promise<Blob> {
  // Canvas text only uses fonts that are already loaded.
  try {
    await Promise.all([500, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Bricolage Grotesque Variable"`)));
  } catch {
    // falls back to the system font
  }
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "center";

  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, PINE);
  bg.addColorStop(1, PINE_DEEP);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  snowflakes(ctx);

  // Family color glow behind the avatar.
  const glow = ctx.createRadialGradient(W / 2, 500, 40, W / 2, 500, 400);
  glow.addColorStop(0, input.familyHex + "88");
  glow.addColorStop(1, input.familyHex + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 100, W, 840);

  // Header
  ctx.fillStyle = GOLD_SOFT;
  ctx.font = `700 34px ${DISPLAY}`;
  ctx.fillText("MEIN RÜCKBLICK", W / 2, 120);
  ctx.fillStyle = CREAM;
  ctx.font = `800 64px ${DISPLAY}`;
  ctx.fillText("Die Weihnachtsfamilien", W / 2, 196);
  ctx.globalAlpha = 0.75;
  ctx.font = `500 34px ${DISPLAY}`;
  ctx.fillText("12. Dezember 2026", W / 2, 246);
  ctx.globalAlpha = 1;

  // Avatar
  const avatar = await avatarImage(input.avatar, input.avatarFallback);
  if (avatar) {
    const h = 500;
    const w = (avatar.naturalWidth / avatar.naturalHeight) * h || 366;
    ctx.drawImage(avatar, (W - w) / 2, 280, w, h);
  }

  // Name and family
  ctx.fillStyle = CREAM;
  fit(ctx, input.name, 800, 96, W - 140);
  ctx.fillText(input.name, W / 2, 870);
  ctx.font = `700 36px ${DISPLAY}`;
  const pill = input.familyName;
  const pw = ctx.measureText(pill).width + 64;
  ctx.fillStyle = input.familyHex;
  roundRect(ctx, (W - pw) / 2, 898, pw, 62, 31);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillText(pill, W / 2, 941);

  // Title ("Duell-Ass" …)
  ctx.fillStyle = GOLD;
  fit(ctx, input.title, 800, 84, W - 160);
  ctx.fillText(input.title, W / 2, 1056);
  ctx.fillStyle = CREAM;
  ctx.globalAlpha = 0.85;
  fit(ctx, input.subtitle, 500, 36, W - 160);
  ctx.fillText(input.subtitle, W / 2, 1106);
  ctx.globalAlpha = 1;

  // Tiles: 2 columns × up to 3 rows
  const tiles = input.tiles.slice(0, 6);
  const tw = 440;
  const th = 140;
  const gap = 24;
  const left = (W - 2 * tw - gap) / 2;
  tiles.forEach((tile, i) => {
    const x = left + (i % 2) * (tw + gap);
    const y = TILES_TOP + Math.floor(i / 2) * (th + gap);
    ctx.fillStyle = "rgba(246, 241, 228, 0.09)";
    roundRect(ctx, x, y, tw, th, 28);
    ctx.fill();
    ctx.fillStyle = GOLD_SOFT;
    fit(ctx, tile.value, 800, 64, tw - 40);
    ctx.fillText(tile.value, x + tw / 2, y + 74);
    ctx.fillStyle = CREAM;
    ctx.globalAlpha = 0.8;
    fit(ctx, tile.label, 600, 30, tw - 40);
    ctx.fillText(tile.label, x + tw / 2, y + 116);
    ctx.globalAlpha = 1;
  });

  // Extra lines (favourite opponent, topic)
  const rows = Math.ceil(tiles.length / 2);
  let y = TILES_TOP + rows * (th + gap) + 50; // ≤ 1716 with 3 rows
  ctx.fillStyle = CREAM;
  for (const line of input.lines.slice(0, 2)) {
    fit(ctx, line, 600, 36, W - 160);
    ctx.fillText(line, W / 2, y);
    y += 54;
  }

  ctx.fillStyle = GOLD_SOFT;
  ctx.font = `700 34px ${DISPLAY}`;
  ctx.fillText("wfamilien.ch", W / 2, H - 70);

  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/png"),
  );
}
