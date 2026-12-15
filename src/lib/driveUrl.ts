// Utilities for handling Google Drive URLs

export function extractDriveId(url: string): string | null {
  if (!url) return null;
  const patterns = [
    /\/file\/d\/([a-zA-Z0-9_-]+)/,
    /\/document\/d\/([a-zA-Z0-9_-]+)/,
    /\/presentation\/d\/([a-zA-Z0-9_-]+)/,
    /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/,
    /[?&]id=([a-zA-Z0-9_-]+)/,
    /\/folders\/([a-zA-Z0-9_-]+)/,
  ];
  for (const re of patterns) {
    const m = url.match(re);
    if (m) return m[1];
  }
  return null;
}

export function drivePreviewUrl(url: string): string {
  const id = extractDriveId(url);
  if (!id) return url;
  // Docs
  if (/\/document\//.test(url)) return `https://docs.google.com/document/d/${id}/preview`;
  if (/\/presentation\//.test(url)) return `https://docs.google.com/presentation/d/${id}/preview`;
  if (/\/spreadsheets\//.test(url)) return `https://docs.google.com/spreadsheets/d/${id}/preview`;
  // Files (including videos)
  return `https://drive.google.com/file/d/${id}/preview`;
}

export function driveThumbnailUrl(url: string, size = 640): string | null {
  const id = extractDriveId(url);
  if (!id) return null;
  return `https://drive.google.com/thumbnail?id=${id}&sz=w${size}`;
}
