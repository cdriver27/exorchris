import type { Movie } from "../shared/types";
import { formatRating } from "../shared/format";

export type StoryCardRank = {
  yearRank: number;
  yearTotal: number;
};

const WIDTH = 1080;
const HEIGHT = 1920;

// Outer print frame (2x scale of 540x960 Design 3)
const FRAME_X = 56;
const FRAME_Y = 100;
const FRAME_W = WIDTH - FRAME_X * 2; // 968
const FRAME_H = HEIGHT - FRAME_Y * 2; // 1720
const FRAME_BORDER = 3;

const BAND_H = 96;
const BAND_PAD_X = 40;
const INNER_PAD_X = 48;
const CONTENT_X = FRAME_X + INNER_PAD_X; // 104
const CONTENT_W = FRAME_W - INNER_PAD_X * 2; // 872
const FOOTER_H = 66;

const BG = "#0b0a09";
const FRAME_LINE = "#4a3b2e";
const ORANGE = "#d95f18";
const RANK_ORANGE = "#e06d2b";
const POSTER_FRAME = "#e8dec8";
const BONE = "#f3ece0";
const BODY = "#dfd5c3";
const DENOM = "#a69986";
const FOOTER_LINE = "#2e261f";
const FOOTER_TEXT = "#9e907e";

export function computeYearRank(movie: Movie, allMovies: readonly Movie[]): StoryCardRank | null {
  const sameYear = allMovies.filter((m) => m.watchYear === movie.watchYear);
  if (sameYear.length === 0) return null;
  const sorted = [...sameYear].sort(
    (a, b) => b.rating - a.rating || a.rank - b.rank || a.id - b.id,
  );
  const idx = sorted.findIndex((m) => m.id === movie.id);
  if (idx === -1) return null;
  return { yearRank: idx + 1, yearTotal: sorted.length };
}

function slugify(title: string): string {
  const clean = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return clean || "movie";
}

async function ensureFonts(): Promise<void> {
  if (!("fonts" in document)) return;
  await Promise.allSettled([
    document.fonts.load('700 36px "Cinzel"'),
    document.fonts.load('400 72px "IM Fell English"'),
    document.fonts.load('700 92px "Crimson Pro"'),
    document.fonts.load('500 42px "Crimson Pro"'),
    document.fonts.load('400 30px "Newsreader"'),
    document.fonts.load('500 30px "Newsreader"'),
    document.fonts.load('400 20px "Space Mono"'),
    document.fonts.load('700 21px "Space Mono"'),
  ]);
  await document.fonts.ready;
}

async function loadPoster(movieId: number): Promise<HTMLImageElement | null> {
  try {
    const response = await fetch(`/api/posters/proxy?movieId=${encodeURIComponent(String(movieId))}`, {
      credentials: "same-origin",
    });
    if (!response.ok) return null;
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error("Poster decode failed"));
        img.src = objectUrl;
      });
      return image;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return null;
  }
}

function measureTrackedText(ctx: CanvasRenderingContext2D, text: string, tracking: number): number {
  if (!text) return 0;
  let width = 0;
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    width += ctx.measureText(chars[i]).width;
    if (i < chars.length - 1) width += tracking;
  }
  return width;
}

function drawTrackedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
  align: "left" | "center" | "right" = "left",
): void {
  const totalWidth = measureTrackedText(ctx, text, tracking);
  let cursor = x;
  if (align === "center") cursor = x - totalWidth / 2;
  else if (align === "right") cursor = x - totalWidth;

  ctx.textAlign = "left";
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursor, y);
    cursor += ctx.measureText(chars[i]).width + tracking;
  }
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

function wrapParagraphs(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  fontSize: number,
  hasLead: boolean,
): string[][] {
  const rawParagraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return rawParagraphs.map((paragraph, idx) => {
    const weight = hasLead && idx === 0 ? 500 : 400;
    ctx.font = `${weight} ${fontSize}px "Newsreader", serif`;
    return wrapText(ctx, paragraph, maxWidth);
  });
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const boxRatio = w / h;
  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > boxRatio) {
    sw = img.naturalHeight * boxRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / boxRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
  ctx.restore();
}

function drawPosterPlaceholder(
  ctx: CanvasRenderingContext2D,
  title: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = "#14110e";
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = "#4a3b2e";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 18, y + 18, w - 36, h - 36);

  ctx.fillStyle = BONE;
  ctx.font = '400 36px "IM Fell English", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(ctx, title, w - 56).slice(0, 4);
  const lineHeight = 44;
  const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, x + w / 2, startY + idx * lineHeight);
  });
}

function drawFramedPoster(
  ctx: CanvasRenderingContext2D,
  poster: HTMLImageElement | null,
  title: string,
  centerX: number,
  topY: number,
  posterW: number,
  posterH: number,
): number {
  const outerBorder = 4;
  const matGap = 6;
  const plateW = posterW + (outerBorder + matGap) * 2;
  const plateH = posterH + (outerBorder + matGap) * 2;
  const plateX = Math.round(centerX - plateW / 2);

  // Outer bone-parchment frame + matte black inner mat
  ctx.fillStyle = BG;
  ctx.fillRect(plateX, topY, plateW, plateH);
  ctx.strokeStyle = POSTER_FRAME;
  ctx.lineWidth = outerBorder;
  ctx.strokeRect(
    plateX + outerBorder / 2,
    topY + outerBorder / 2,
    plateW - outerBorder,
    plateH - outerBorder,
  );

  const imgX = plateX + outerBorder + matGap;
  const imgY = topY + outerBorder + matGap;
  if (poster) {
    drawCoverImage(ctx, poster, imgX, imgY, posterW, posterH);
  } else {
    drawPosterPlaceholder(ctx, title, imgX, imgY, posterW, posterH);
  }

  return plateH;
}

function layoutReview(
  ctx: CanvasRenderingContext2D,
  description: string,
  maxHeight: number,
  hasLead: boolean,
): {
  fontSize: number;
  lineHeight: number;
  paragraphGap: number;
  paragraphs: string[][];
  totalHeight: number;
} {
  for (let fontSize = 31; fontSize >= 18; fontSize -= 1) {
    const lineHeight = Math.round(fontSize * 1.5);
    const paragraphGap = Math.round(fontSize * 0.65);
    const paragraphs = wrapParagraphs(ctx, description, CONTENT_W, fontSize, hasLead);
    const lineCount = paragraphs.reduce((sum, p) => sum + p.length, 0);
    const totalHeight =
      lineCount * lineHeight + Math.max(0, paragraphs.length - 1) * paragraphGap;
    if (totalHeight <= maxHeight) {
      return { fontSize, lineHeight, paragraphGap, paragraphs, totalHeight };
    }
  }

  const fontSize = 18;
  const lineHeight = 27;
  const paragraphGap = 12;
  const paragraphs = wrapParagraphs(ctx, description, CONTENT_W, fontSize, hasLead);
  const lineCount = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const totalHeight = lineCount * lineHeight + Math.max(0, paragraphs.length - 1) * paragraphGap;
  return { fontSize, lineHeight, paragraphGap, paragraphs, totalHeight };
}

function drawScore(ctx: CanvasRenderingContext2D, rating: number, topY: number): number {
  const scoreText = formatRating(rating);
  const denomText = "/ 10";
  const gap = 10;

  ctx.font = '700 92px "Crimson Pro", serif';
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = '500 42px "Crimson Pro", serif';
  const denomW = ctx.measureText(denomText).width;

  const totalW = scoreW + gap + denomW;
  const startX = (WIDTH - totalW) / 2;
  const baselineY = topY + 72;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = BONE;
  ctx.font = '700 92px "Crimson Pro", serif';
  ctx.fillText(scoreText, startX, baselineY);

  ctx.fillStyle = DENOM;
  ctx.font = '500 42px "Crimson Pro", serif';
  ctx.fillText(denomText, startX + scoreW + gap, baselineY - 2);

  return 82;
}

export async function renderStoryCardCanvas(
  movie: Movie,
  options?: {
    posterOverride?: HTMLImageElement | null;
    rank?: StoryCardRank | null;
  },
): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const poster =
    options?.posterOverride !== undefined ? options.posterOverride : await loadPoster(movie.id);
  const rank = options?.rank && options.rank.yearTotal > 0 ? options.rank : null;

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");

  // Deep matte pitch-black ground
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Outer paperback print frame
  ctx.strokeStyle = FRAME_LINE;
  ctx.lineWidth = FRAME_BORDER;
  ctx.strokeRect(
    FRAME_X + FRAME_BORDER / 2,
    FRAME_Y + FRAME_BORDER / 2,
    FRAME_W - FRAME_BORDER,
    FRAME_H - FRAME_BORDER,
  );

  // Bold burnt-orange top masthead band
  const bandX = FRAME_X + FRAME_BORDER;
  const bandY = FRAME_Y + FRAME_BORDER;
  const bandW = FRAME_W - FRAME_BORDER * 2;
  ctx.fillStyle = ORANGE;
  ctx.fillRect(bandX, bandY, bandW, BAND_H);

  const bandBaselineY = bandY + 62;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = BG;
  ctx.font = '700 36px "Cinzel", serif';
  drawTrackedText(ctx, "EXORCHRIS", bandX + BAND_PAD_X, bandBaselineY, 7.2, "left");

  ctx.font = '700 21px "Space Mono", monospace';
  drawTrackedText(
    ctx,
    `OCT ${movie.octoberDay}, ${movie.watchYear}`,
    bandX + bandW - BAND_PAD_X,
    bandBaselineY - 2,
    2.5,
    "right",
  );

  // Clean print footer bar
  const footerTopY = FRAME_Y + FRAME_H - FRAME_BORDER - FOOTER_H;
  ctx.strokeStyle = FOOTER_LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bandX, footerTopY + 1);
  ctx.lineTo(bandX + bandW, footerTopY + 1);
  ctx.stroke();

  ctx.fillStyle = FOOTER_TEXT;
  ctx.font = '400 20px "Space Mono", monospace';
  ctx.textBaseline = "middle";
  drawTrackedText(ctx, "EXORCHRIS.COM", WIDTH / 2, footerTopY + FOOTER_H / 2 + 1, 4.4, "center");

  const description = movie.description.trim();
  const hasReview = description.length > 0;
  const rawParagraphs = hasReview
    ? description
        .replace(/\r\n/g, "\n")
        .split(/\n+/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];
  const hasLead = rawParagraphs.length >= 2 && rawParagraphs[0].length <= 120;

  // Choose poster dimensions so review always breathes with zero clipping
  let posterW = 324;
  let posterH = 484;
  if (!hasReview) {
    posterW = 480;
    posterH = 720;
  } else if (description.length > 1100) {
    posterW = 240;
    posterH = 360;
  } else if (description.length > 780) {
    posterW = 280;
    posterH = 420;
  } else if (description.length < 220) {
    posterW = 370;
    posterH = 555;
  }

  // Measure title in IM Fell English
  let titleFontSize = 72;
  ctx.font = `400 ${titleFontSize}px "IM Fell English", serif`;
  let titleLines = wrapText(ctx, movie.title, CONTENT_W);
  if (titleLines.length > 2) {
    titleFontSize = 58;
    ctx.font = `400 ${titleFontSize}px "IM Fell English", serif`;
    titleLines = wrapText(ctx, movie.title, CONTENT_W);
  }
  if (titleLines.length > 2) {
    titleFontSize = 48;
    ctx.font = `400 ${titleFontSize}px "IM Fell English", serif`;
    titleLines = wrapText(ctx, movie.title, CONTENT_W);
  }
  const titleLineHeight = Math.round(titleFontSize * 1.08);
  const titleBlockH = titleLines.length * titleLineHeight;

  const posterPlateH = posterH + 20; // 4px border + 6px mat on top & bottom
  const gapPosterToTitle = 28;
  const gapTitleToScore = 16;
  const scoreBlockH = 82;
  const gapScoreToRank = rank ? 14 : 0;
  const rankBlockH = rank ? 24 : 0;
  const gapToDoubleRule = 32;
  const doubleRuleH = 10;
  const gapRuleToReview = 30;

  const zoneTop = bandY + BAND_H + 40;
  const zoneBottom = footerTopY - 28;
  const availableTotal = zoneBottom - zoneTop;

  if (!hasReview) {
    const stackH =
      posterPlateH + gapPosterToTitle + titleBlockH + gapTitleToScore + scoreBlockH + gapScoreToRank + rankBlockH;
    let y = zoneTop + Math.max(0, Math.round((availableTotal - stackH) / 2)) - 10;

    y += drawFramedPoster(ctx, poster, movie.title, WIDTH / 2, y, posterW, posterH);
    y += gapPosterToTitle;

    ctx.fillStyle = BONE;
    ctx.font = `400 ${titleFontSize}px "IM Fell English", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, WIDTH / 2, y + idx * titleLineHeight);
    });

    y += titleBlockH + gapTitleToScore;
    y += drawScore(ctx, movie.rating, y);

    if (rank) {
      y += gapScoreToRank;
      ctx.fillStyle = RANK_ORANGE;
      ctx.font = '700 20px "Space Mono", monospace';
      ctx.textBaseline = "top";
      drawTrackedText(
        ctx,
        `RANK #${rank.yearRank} / ${rank.yearTotal} IN ${movie.watchYear}`,
        WIDTH / 2,
        y,
        3.2,
        "center",
      );
    }

    return canvas;
  }

  // With review: compute available height for review text
  const fixedMetaH =
    posterPlateH +
    gapPosterToTitle +
    titleBlockH +
    gapTitleToScore +
    scoreBlockH +
    gapScoreToRank +
    rankBlockH +
    gapToDoubleRule +
    doubleRuleH +
    gapRuleToReview;
  const maxReviewH = Math.max(180, availableTotal - fixedMetaH);
  const review = layoutReview(ctx, description, maxReviewH, hasLead);

  let y = zoneTop;

  // Poster
  y += drawFramedPoster(ctx, poster, movie.title, WIDTH / 2, y, posterW, posterH);

  // Title
  y += gapPosterToTitle;
  ctx.fillStyle = BONE;
  ctx.font = `400 ${titleFontSize}px "IM Fell English", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, WIDTH / 2, y + idx * titleLineHeight);
  });

  // Score
  y += titleBlockH + gapTitleToScore;
  y += drawScore(ctx, movie.rating, y);

  // In-year rank line (Option 2)
  if (rank) {
    y += gapScoreToRank;
    ctx.fillStyle = RANK_ORANGE;
    ctx.font = '700 20px "Space Mono", monospace';
    ctx.textBaseline = "top";
    drawTrackedText(
      ctx,
      `RANK #${rank.yearRank} / ${rank.yearTotal} IN ${movie.watchYear}`,
      WIDTH / 2,
      y,
      3.2,
      "center",
    );
    y += rankBlockH;
  }

  // Double-hairline print divider (burnt-orange top rule + subtle warm bottom rule)
  y += gapToDoubleRule;
  ctx.strokeStyle = ORANGE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CONTENT_X, y + 1);
  ctx.lineTo(CONTENT_X + CONTENT_W, y + 1);
  ctx.stroke();

  ctx.strokeStyle = FRAME_LINE;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(CONTENT_X, y + doubleRuleH - 1);
  ctx.lineTo(CONTENT_X + CONTENT_W, y + doubleRuleH - 1);
  ctx.stroke();

  // Review body in Newsreader
  y += doubleRuleH + gapRuleToReview;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  review.paragraphs.forEach((lines, pIdx) => {
    const isLead = hasLead && pIdx === 0;
    ctx.fillStyle = isLead ? BONE : BODY;
    ctx.font = `${isLead ? 500 : 400} ${review.fontSize}px "Newsreader", serif`;
    lines.forEach((line) => {
      if (y + review.lineHeight <= zoneBottom + 8) {
        ctx.fillText(line, CONTENT_X, y);
      }
      y += review.lineHeight;
    });
    if (pIdx < review.paragraphs.length - 1) {
      y += review.paragraphGap;
    }
  });

  return canvas;
}

export async function exportStoryCard(
  movie: Movie,
  rank?: StoryCardRank | null,
): Promise<"shared" | "downloaded"> {
  const canvas = await renderStoryCardCanvas(movie, { rank });
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error("Could not render story card."));
      },
      "image/png",
    );
  });

  const filename = `exorchris-${slugify(movie.title)}.png`;
  const file = new File([blob], filename, { type: "image/png" });

  const isTouchDevice =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(pointer: coarse)").matches;

  if (
    isTouchDevice &&
    typeof navigator.canShare === "function" &&
    typeof navigator.share === "function" &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: `${movie.title} — Exorchris`,
      });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return "shared";
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return "downloaded";
}
