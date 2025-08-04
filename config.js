import dotenv from 'dotenv';

dotenv.config();

export const config = {
  cloudflare: {
    apiToken: process.env.CLOUDFLARE_API_TOKEN,
    email: process.env.CLOUDFLARE_EMAIL,
    apiKey: process.env.CLOUDFLARE_API_KEY,
  },
  sourceDomain: process.env.SOURCE_DOMAIN,
  targetDomains: process.env.TARGET_DOMAINS?.split(',').map(d => d.trim()).filter(Boolean) || [],
  dryRun: process.env.DRY_RUN === 'true',
};

export function validateConfig() {
  if (!config.cloudflare.apiToken && (!config.cloudflare.email || !config.cloudflare.apiKey)) {
    throw new Error('Missing Cloudflare credentials. Provide either API_TOKEN or EMAIL + API_KEY');
  }

  if (!config.sourceDomain) {
    throw new Error('SOURCE_DOMAIN is required');
  }

  if (config.targetDomains.length === 0) {
    throw new Error('At least one TARGET_DOMAIN is required');
  }

  return true;
}