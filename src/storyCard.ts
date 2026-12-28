import type { Movie, OffSeasonMovie } from "../shared/types";
import { formatOffSeasonDate, formatRating } from "../shared/format";

export type StoryCardMovie = Movie | OffSeasonMovie;

function isOffSeasonMovie(movie: StoryCardMovie): movie is OffSeasonMovie {
  return "watchedDate" in movie;
}

const WIDTH = 1080;
const HEIGHT = 1920;
const PAD_X = 88;
const CONTENT_W = WIDTH - PAD_X * 2;
const REVIEW_PAD_X = 96;
const REVIEW_W = WIDTH - REVIEW_PAD_X * 2;

const BG = "#0b0b0e";
const FRAME_LINE = "rgba(144, 134, 193, 0.22)";
const HAIRLINE = "#24242d";
const POSTER_BORDER = "#2a2a34";
const ACCENT = "#9086c1";
const BONE = "#ece7dc";
const BODY = "#d8d3c8";
const MUTED = "#8f8a9a";
const FOOTER_MUTED = "#7a7585";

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
    document.fonts.load('600 28px "Cinzel"'),
    document.fonts.load('600 56px "Grenze"'),
    document.fonts.load('700 80px "Crimson Pro"'),
    document.fonts.load('500 38px "Crimson Pro"'),
    document.fonts.load('400 32px "Inter"'),
    document.fonts.load('500 22px "Inter"'),
    document.fonts.load('600 22px "Inter"'),
  ]);
  await document.fonts.ready;
}

async function loadPoster(movie: StoryCardMovie): Promise<HTMLImageElement | null> {
  try {
    const query = isOffSeasonMovie(movie)
      ? `offSeasonId=${encodeURIComponent(String(movie.id))}`
      : `movieId=${encodeURIComponent(String(movie.id))}`;
    const response = await fetch(`/api/posters/proxy?${query}`, {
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

function wrapParagraphs(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[][] {
  const rawParagraphs = text
    .replace(/\r\n/g, "\n")
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  return rawParagraphs.map((paragraph) => wrapText(ctx, paragraph, maxWidth));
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
  ctx.fillStyle = "#121218";
  ctx.fillRect(x, y, w, h);

  ctx.strokeStyle = "rgba(144, 134, 193, 0.18)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 18.5, y + 18.5, w - 37, h - 37);

  ctx.fillStyle = ACCENT;
  ctx.font = '600 18px "Cinzel", serif';
  ctx.textBaseline = "middle";
  drawTrackedText(ctx, "EXORCHRIS", x + w / 2, y + 54, 4, "center");

  ctx.fillStyle = BONE;
  ctx.font = '600 38px "Grenze", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lines = wrapText(ctx, title, w - 64).slice(0, 4);
  const lineHeight = 46;
  const startY = y + h / 2 - ((lines.length - 1) * lineHeight) / 2;
  lines.forEach((line, idx) => {
    ctx.fillText(line, x + w / 2, startY + idx * lineHeight);
  });
}

function layoutReview(
  ctx: CanvasRenderingContext2D,
  description: string,
  maxHeight: number,
): { fontSize: number; lineHeight: number; paragraphGap: number; paragraphs: string[][]; totalHeight: number } {
  for (let fontSize = 34; fontSize >= 20; fontSize -= 1) {
    const lineHeight = Math.round(fontSize * 1.48);
    const paragraphGap = Math.round(fontSize * 0.55);
    ctx.font = `400 ${fontSize}px "Inter", sans-serif`;
    const paragraphs = wrapParagraphs(ctx, description, REVIEW_W);
    const lineCount = paragraphs.reduce((sum, p) => sum + p.length, 0);
    const totalHeight =
      lineCount * lineHeight + Math.max(0, paragraphs.length - 1) * paragraphGap;
    if (totalHeight <= maxHeight) {
      return { fontSize, lineHeight, paragraphGap, paragraphs, totalHeight };
    }
  }

  const fontSize = 20;
  const lineHeight = 29;
  const paragraphGap = 11;
  ctx.font = `400 ${fontSize}px "Inter", sans-serif`;
  const paragraphs = wrapParagraphs(ctx, description, REVIEW_W);
  const lineCount = paragraphs.reduce((sum, p) => sum + p.length, 0);
  const totalHeight = lineCount * lineHeight + Math.max(0, paragraphs.length - 1) * paragraphGap;
  return { fontSize, lineHeight, paragraphGap, paragraphs, totalHeight };
}

export async function renderStoryCardCanvas(movie: StoryCardMovie, posterOverride?: HTMLImageElement | null): Promise<HTMLCanvasElement> {
  await ensureFonts();
  const poster = posterOverride !== undefined ? posterOverride : await loadPoster(movie);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is unavailable.");

  // Solid matte obsidian background
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Subtle 1px inner editorial frame
  ctx.strokeStyle = FRAME_LINE;
  ctx.lineWidth = 1;
  ctx.strokeRect(48.5, 48.5, WIDTH - 97, HEIGHT - 97);

  // Top header (inside safe zone)
  const headerY = 128;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = ACCENT;
  ctx.font = '600 28px "Cinzel", serif';
  drawTrackedText(ctx, "EXORCHRIS", PAD_X, headerY, 6, "left");

  ctx.fillStyle = MUTED;
  ctx.font = '600 21px "Inter", sans-serif';
  const dateLabel = isOffSeasonMovie(movie)
    ? formatOffSeasonDate(movie.watchedDate).toUpperCase()
    : `OCT ${movie.octoberDay}, ${movie.watchYear}`;
  drawTrackedText(ctx, dateLabel, WIDTH - PAD_X, headerY - 2, 3.2, "right");

  // Top hairline
  const topRuleY = 158;
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(PAD_X, topRuleY + 0.5);
  ctx.lineTo(WIDTH - PAD_X, topRuleY + 0.5);
  ctx.stroke();

  // Footer
  const footerY = 1808;
  ctx.fillStyle = FOOTER_MUTED;
  ctx.font = '500 21px "Inter", sans-serif';
  ctx.textBaseline = "alphabetic";
  drawTrackedText(ctx, "exorchris.com", WIDTH / 2, footerY, 3.5, "center");

  const description = movie.description.trim();
  const hasReview = description.length > 0;

  // Choose poster size based on review length so the layout breathes
  let posterW = 470;
  let posterH = 705;
  if (!hasReview) {
    posterW = 540;
    posterH = 810;
  } else if (description.length > 650) {
    posterW = 360;
    posterH = 540;
  } else if (description.length > 320) {
    posterW = 410;
    posterH = 615;
  }

  // Measure title
  let titleFontSize = 58;
  ctx.font = `600 ${titleFontSize}px "Grenze", serif`;
  let titleLines = wrapText(ctx, movie.title, CONTENT_W);
  if (titleLines.length > 2) {
    titleFontSize = 48;
    ctx.font = `600 ${titleFontSize}px "Grenze", serif`;
    titleLines = wrapText(ctx, movie.title, CONTENT_W);
  }
  const titleLineHeight = Math.round(titleFontSize * 1.14);
  const titleBlockH = titleLines.length * titleLineHeight;

  const gapPosterToTitle = 46;
  const gapTitleToScore = 24;
  const scoreBlockH = 76;
  const gapScoreToRule = 36;
  const gapRuleToReview = 40;

  const zoneTop = topRuleY + 42;
  const zoneBottom = footerY - 62;
  const availableTotal = zoneBottom - zoneTop;

  if (!hasReview) {
    const stackH = posterH + gapPosterToTitle + titleBlockH + gapTitleToScore + scoreBlockH;
    let y = zoneTop + Math.max(0, Math.round((availableTotal - stackH) / 2)) - 12;

    const posterX = Math.round((WIDTH - posterW) / 2);
    if (poster) drawCoverImage(ctx, poster, posterX, y, posterW, posterH);
    else drawPosterPlaceholder(ctx, movie.title, posterX, y, posterW, posterH);

    ctx.strokeStyle = POSTER_BORDER;
    ctx.lineWidth = 1;
    ctx.strokeRect(posterX + 0.5, y + 0.5, posterW - 1, posterH - 1);

    y += posterH + gapPosterToTitle;
    ctx.fillStyle = BONE;
    ctx.font = `600 ${titleFontSize}px "Grenze", serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    titleLines.forEach((line, idx) => {
      ctx.fillText(line, WIDTH / 2, y + idx * titleLineHeight);
    });

    y += titleBlockH + gapTitleToScore;
    drawScore(ctx, movie.rating, y);
    return canvas;
  }

  // With review: compute available height for review text
  const fixedMetaH =
    posterH + gapPosterToTitle + titleBlockH + gapTitleToScore + scoreBlockH + gapScoreToRule + 1 + gapRuleToReview;
  const maxReviewH = Math.max(160, availableTotal - fixedMetaH);
  const review = layoutReview(ctx, description, maxReviewH);

  const stackH = fixedMetaH + review.totalHeight;
  const extraSpace = Math.max(0, availableTotal - stackH);
  let y = zoneTop + Math.round(extraSpace * 0.32);

  // Poster
  const posterX = Math.round((WIDTH - posterW) / 2);
  if (poster) drawCoverImage(ctx, poster, posterX, y, posterW, posterH);
  else drawPosterPlaceholder(ctx, movie.title, posterX, y, posterW, posterH);

  ctx.strokeStyle = POSTER_BORDER;
  ctx.lineWidth = 1;
  ctx.strokeRect(posterX + 0.5, y + 0.5, posterW - 1, posterH - 1);

  // Title
  y += posterH + gapPosterToTitle;
  ctx.fillStyle = BONE;
  ctx.font = `600 ${titleFontSize}px "Grenze", serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, WIDTH / 2, y + idx * titleLineHeight);
  });

  // Score
  y += titleBlockH + gapTitleToScore;
  drawScore(ctx, movie.rating, y);

  // Divider below score
  y += scoreBlockH + gapScoreToRule;
  ctx.strokeStyle = HAIRLINE;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(REVIEW_PAD_X, y + 0.5);
  ctx.lineTo(WIDTH - REVIEW_PAD_X, y + 0.5);
  ctx.stroke();

  // Review body
  y += 1 + gapRuleToReview;
  ctx.fillStyle = BODY;
  ctx.font = `400 ${review.fontSize}px "Inter", sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  review.paragraphs.forEach((lines, pIdx) => {
    lines.forEach((line) => {
      ctx.fillText(line, REVIEW_PAD_X, y);
      y += review.lineHeight;
    });
    if (pIdx < review.paragraphs.length - 1) {
      y += review.paragraphGap;
    }
  });

  return canvas;
}

function drawScore(ctx: CanvasRenderingContext2D, rating: number, topY: number): void {
  const scoreText = formatRating(rating);
  const denomText = " / 10";

  ctx.font = '700 82px "Crimson Pro", serif';
  const scoreW = ctx.measureText(scoreText).width;
  ctx.font = '500 36px "Crimson Pro", serif';
  const denomW = ctx.measureText(denomText).width;

  const totalW = scoreW + denomW;
  const startX = (WIDTH - totalW) / 2;
  const baselineY = topY + 68;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";

  ctx.fillStyle = BONE;
  ctx.font = '700 82px "Crimson Pro", serif';
  ctx.fillText(scoreText, startX, baselineY);

  ctx.fillStyle = ACCENT;
  ctx.font = '500 36px "Crimson Pro", serif';
  ctx.fillText(denomText, startX + scoreW, baselineY - 2);
}

export async function exportStoryCard(movie: StoryCardMovie): Promise<"shared" | "downloaded"> {
  const canvas = await renderStoryCardCanvas(movie);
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
