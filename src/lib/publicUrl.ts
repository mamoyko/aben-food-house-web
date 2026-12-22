// The app's public address. PUBLIC_URL wins; on Railway the generated domain is used if PUBLIC_URL is not set.
export function publicUrl(): string | undefined {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  if (process.env.RAILWAY_PUBLIC_DOMAIN) return `https://${process.env.RAILWAY_PUBLIC_DOMAIN}`;
  return undefined;
}
