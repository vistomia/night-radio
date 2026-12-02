export function formatDuration(totalSeconds) {
  if (
    typeof totalSeconds !== "number" ||
    Number.isNaN(totalSeconds) ||
    totalSeconds < 0
  ) {
    return "0:00";
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

export function getInitials(username) {
  const clean = (username || "GN").replace(/^@/, "").trim();
  if (!clean) return "GN";
  return clean.slice(0, 2).toUpperCase();
}

export function parseAudioDetails(otherDetails) {
  if (!otherDetails) return {};
  if (typeof otherDetails === "object") return otherDetails;
  try {
    const parsed = JSON.parse(otherDetails);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function getAudioThumbnail(audio) {
  const details = parseAudioDetails(audio?.other_details);
  if (
    typeof details.thumbnail === "string" &&
    /^https?:\/\//i.test(details.thumbnail)
  ) {
    return details.thumbnail;
  }
  return null;
}

export function getRoleLabel(type) {
  switch (type) {
    case "admin":
      return "Admin / DJ";
    case "validator":
      return "Validador / DJ";
    default:
      return "Ouvinte";
  }
}

const BASE64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";

function decodeBase64(input) {
  if (typeof globalThis.atob === "function") {
    return globalThis.atob(input);
  }
  const str = String(input).replace(/=+$/, "");
  let output = "";
  for (
    let bc = 0, bs = 0, buffer, idx = 0;
    (buffer = str.charAt(idx++));
    ~buffer && ((bs = bc % 4 ? bs * 64 + buffer : buffer), bc++ % 4)
      ? (output += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6))))
      : 0
  ) {
    buffer = BASE64_CHARS.indexOf(buffer);
  }
  return output;
}

export function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    const decoded = decodeBase64(padded);
    return JSON.parse(decoded);
  } catch {
    return null;
  }
}
