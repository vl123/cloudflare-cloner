#!/usr/bin/env node

// Example of using the Cloudflare Domain Copier programmatically

import { CloudflareClient } from './lib/cloudflare-client.js';
import { DomainCopier } from './lib/domain-copier.js';
import { Logger } from './lib/logger.js';

async function example() {
  // Configuration
  const config = {
    cloudflare: {
      apiToken: 'your_api_token_here',
      // OR use email + key
      // email: 'your_email@example.com',
      // apiKey: 'your_api_key_here',
    },
    sourceDomain: 'source-domain.com',
    targetDomains: ['target1.com', 'target2.com'],
    dryRun: true, // Set to false to actually make changes
  };

  // Initialize components
  const logger = new Logger();
  const client = new CloudflareClient(config);
  const copier = new DomainCopier(client, logger);

  try {
    // Example 1: Copy all settings
    console.log('Example 1: Copying all settings');
    for (const targetDomain of config.targetDomains) {
      await copier.copyDomain(config.sourceDomain, targetDomain, config.dryRun);
    }

    // Example 2: Copy only specific features
    console.log('\nExample 2: Copying only DNS and Page Rules');
    const selectedFeatures = ['dns', 'pageRules'];
    await copier.copyDomain(
      config.sourceDomain, 
      config.targetDomains[0], 
      config.dryRun, 
      selectedFeatures
    );

    // Example 3: Copy access rules including account-level rules
    console.log('\nExample 3: Copying access rules including account-level');
    const optionsWithAccountRules = { includeAccountRules: true };
    await copier.copyDomain(
      config.sourceDomain, 
      config.targetDomains[0], 
      config.dryRun, 
      ['accessRules'],
      optionsWithAccountRules
    );

    // Example 4: Show available settings for a domain
    console.log('\nExample 4: Showing available settings');
    await copier.showAvailableSettings(config.sourceDomain);

  } catch (error) {
    logger.error(`Error: ${error.message}`);
    process.exit(1);
  }
}

// Run the example
example();