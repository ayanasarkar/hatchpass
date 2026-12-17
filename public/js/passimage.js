// Draws the pass onto a canvas and saves it as a PNG. Nothing leaves the browser.
const FONT = '-apple-system, BlinkMacSystemFont, "Inter Local", "Segoe UI", sans-serif';
const INK = "#1d1d1f";
const MUTED = "#5f5f68";
const W = 390, H = 600, EDGE = 16, SCALE = 3;

function loadSVG(svg) {
  // creature.js writes inline SVG; to load it as an image it needs a namespace and a size.
  const sized = svg.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="500" height="550" ');
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Couldn't draw the creature"));
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
  });
}

function rounded(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Shrinks long text to fit, then trims it with an ellipsis.
function write(ctx, text, x, y, max, size, weight = 400, color = INK) {
  let s = size;
  ctx.fillStyle = color;
  ctx.font = `${weight} ${s}px ${FONT}`;
  while (ctx.measureText(text).width > max && s > size * 0.7) ctx.font = `${weight} ${--s}px ${FONT}`;
  let shown = text;
  for (let cut = text.length - 1; cut > 0 && ctx.measureText(shown).width > max; cut--) {
    shown = `${text.slice(0, cut)}…`;
  }
  ctx.fillText(shown, x, y);
}

function wrap(ctx, text, max) {
  const lines = [""];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    const next = last ? `${last} ${word}` : word;
    if (last && ctx.measureText(next).width > max) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  return lines;
}

export async function downloadPass({ event, when, venue, pass, arrived, art, note }) {
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 16px "Inter Local"`))).catch(() => {});
  const picture = await loadSVG(art);

  const canvas = document.createElement("canvas");
  canvas.width = (W + EDGE * 2) * SCALE;
  canvas.height = (H + EDGE * 2) * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);
  ctx.fillStyle = "#e4e0f8";
  ctx.fillRect(0, 0, W + EDGE * 2, H + EDGE * 2);
  ctx.translate(EDGE, EDGE);
  rounded(ctx, 0, 0, W, H, 18);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.clip();

  const sky = ctx.createLinearGradient(0, 0, W, 112);
  sky.addColorStop(0, "#3f338f");
  sky.addColorStop(0.6, "#6a58cc");
  sky.addColorStop(1, "#9a63c4");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 112);
  write(ctx, event, 22, 44, W - 44, 21, 700, "#fff");
  write(ctx, when, 22, 70, W - 44, 13.5, 400, "#fff");
  write(ctx, venue, 22, 91, W - 44, 13.5, 400, "#fff");

  // A soft shadow keeps the cream egg visible on white. Shadow sizes ignore ctx.scale.
  ctx.save();
  ctx.shadowColor = "rgba(32, 22, 80, 0.22)";
  ctx.shadowBlur = 10 * SCALE;
  ctx.shadowOffsetY = 5 * SCALE;
  ctx.drawImage(picture, (W - 150) / 2, 132, 150, 165);
  ctx.restore();

  const label = arrived ? "Checked In" : "Registered";
  const color = arrived ? "#12652f" : "#7d4700";
  ctx.font = `600 13px ${FONT}`;
  const pill = ctx.measureText(label).width + 36;
  rounded(ctx, (W - pill) / 2, 310, pill, 24, 12);
  ctx.fillStyle = arrived ? "#d6f3df" : "#ffe9c2";
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc((W - pill) / 2 + 15, 322, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(label, (W - pill) / 2 + 24, 326.5);

  ctx.font = `400 14px ${FONT}`;
  ctx.fillStyle = MUTED;
  ctx.textAlign = "center";
  wrap(ctx, note, W - 56).forEach((text, i) => ctx.fillText(text, W / 2, 358 + i * 20));
  ctx.textAlign = "left";

  ctx.strokeStyle = "#dcdae8";
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(0, 400);
  ctx.lineTo(W, 400);
  ctx.stroke();

  const field = (name, value, x, y, max) => {
    write(ctx, name, x, y, max, 12, 400, MUTED);
    write(ctx, value, x, y + 20, max, 15, 600);
  };
  field("Name", pass.name, 22, 428, W - 44);
  field("Roll number", pass.roll, 22, 476, 160);
  field("Branch", pass.branch, 202, 476, W - 224);
  field("Email", pass.email, 22, 524, W - 44);

  // A saved picture goes stale, so it says when it was taken.
  const saved = new Date().toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  ctx.textAlign = "center";
  write(ctx, `Saved ${saved}. Live status at ${location.host}`, W / 2, 580, W - 44, 11.5, 400, MUTED);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Couldn't create the image");
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `hatchpass-${pass.roll}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
