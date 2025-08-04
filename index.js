#!/usr/bin/env node

import { program } from 'commander';
import chalk from 'chalk';
import { config, validateConfig } from './config.js';
import { CloudflareClient } from './lib/cloudflare-client.js';
import { DomainCopier } from './lib/domain-copier.js';
import { Logger } from './lib/logger.js';

const logger = new Logger();

async function main() {
  program
    .name('cloudflare-cloner')
    .description('Clone all settings from one Cloudflare domain to another')
    .version('1.0.0');

  program
  .command('clone')
  .description('Clone settings from source domain to target domains')
  .option('-s, --source <domain>', 'Source domain to clone from')
  .option('-t, --targets <domains>', 'Target domains to clone to (comma-separated)')
  .option('-d, --dry-run', 'Run in dry mode (show what would be cloned without making changes)')
  .option('-f, --features <features>', 'Specific features to clone (comma-separated)', null)
  .option('--include-account-rules', 'Include account-level access rules (apply to all websites in account)')
  .option('--duplicate-handling <strategy>', 'How to handle existing settings: skip, update, force', 'skip')
  .option('--skip-domain-specific', 'Skip domain-specific DNS records (DKIM, DMARC, verification records)')
    .action(async (options) => {
      try {
        // Override config with command line options if provided
        if (options.source) {
          config.sourceDomain = options.source;
        }
        if (options.targets) {
          config.targetDomains = options.targets.split(',').map(d => d.trim());
        }
        if (options.dryRun !== undefined) {
          config.dryRun = options.dryRun;
        }

        validateConfig();

        const client = new CloudflareClient(config);
        const copier = new DomainCopier(client, logger);

        // Parse selected features if provided
        let selectedFeatures = null;
        if (options.features) {
          selectedFeatures = options.features.split(',').map(f => f.trim());
        }

        // Build options object
        const copyOptions = {
          includeAccountRules: options.includeAccountRules || false,
          duplicateHandling: options.duplicateHandling || 'skip',
          skipDomainSpecific: options.skipDomainSpecific || false,
        };

        console.log(chalk.bold.cyan('\n🚀 Cloudflare Cloner\n'));
        
        if (config.dryRun) {
          console.log(chalk.yellow('🔍 Running in DRY RUN mode - no changes will be made\n'));
        }

        console.log(chalk.gray('Source domain: ') + chalk.white(config.sourceDomain));
        console.log(chalk.gray('Target domains: ') + chalk.white(config.targetDomains.join(', ')));
        console.log(chalk.gray('Features: ') + chalk.white(selectedFeatures ? selectedFeatures.join(', ') : 'all'));
        console.log(chalk.gray('Duplicate handling: ') + chalk.white(copyOptions.duplicateHandling));
        if (copyOptions.includeAccountRules) {
          console.log(chalk.gray('Include account rules: ') + chalk.white('yes'));
        }
        if (copyOptions.skipDomainSpecific) {
          console.log(chalk.gray('Skip domain-specific DNS: ') + chalk.white('yes'));
        }
        console.log();

        // Clone to each target domain
        for (const targetDomain of config.targetDomains) {
          await copier.copyDomain(config.sourceDomain, targetDomain, config.dryRun, selectedFeatures, copyOptions);
          console.log();
        }

        console.log(chalk.bold.green('✨ All done!'));
        
      } catch (error) {
        logger.error(error.message);
        process.exit(1);
      }
    });

  program
    .command('show')
    .description('Show available settings for a domain')
    .argument('<domain>', 'Domain to inspect')
    .action(async (domain) => {
      try {
        const client = new CloudflareClient(config);
        const copier = new DomainCopier(client, logger);

        console.log(chalk.bold.cyan('\n🔍 Cloudflare Domain Inspector\n'));
        
        await copier.showAvailableSettings(domain);
        
      } catch (error) {
        logger.error(error.message);
        process.exit(1);
      }
    });

  program
    .command('list-features')
    .description('List all available features that can be copied')
    .action(() => {
      console.log(chalk.bold.cyan('\n📋 Available Features\n'));
      
      const features = [
        { id: 'dns', name: 'DNS Records', description: 'All DNS records (A, AAAA, CNAME, MX, TXT, etc.)' },
        { id: 'zoneSettings', name: 'Zone Settings', description: 'General zone settings (SSL, minification, caching, etc.)' },
        { id: 'pageRules', name: 'Page Rules', description: 'URL-based rules for caching, redirects, etc.' },
        { id: 'firewallRules', name: 'Firewall Rules', description: 'Custom firewall rules and filters' },
        { id: 'waf', name: 'WAF Rules', description: 'Web Application Firewall rules and settings' },
        { id: 'workersRoutes', name: 'Workers Routes', description: 'Cloudflare Workers routes configuration' },
        { id: 'ssl', name: 'SSL/TLS', description: 'SSL/TLS settings and custom certificates info' },
        { id: 'accessRules', name: 'Access Rules', description: 'IP, ASN, and country-based access rules' },
        { id: 'advancedRules', name: 'Advanced Rules', description: 'Origin, Transform, and Redirect rules' },
      ];

      features.forEach(feature => {
        console.log(chalk.yellow(`${feature.id}`) + chalk.gray(` - ${feature.name}`));
        console.log(chalk.gray(`  ${feature.description}\n`));
      });

              console.log(chalk.gray('Use -f flag with comma-separated feature IDs to clone specific features'));
        console.log(chalk.gray('Example: ') + chalk.white('cloudflare-cloner clone -f dns,pageRules,waf'));
    });

  // Parse command line arguments
  program.parse();

  // Show help if no command provided
  if (!process.argv.slice(2).length) {
    program.outputHelp();
  }
}

// Handle unhandled promise rejections
process.on('unhandledRejection', (error) => {
  logger.error(`Unhandled error: ${error.message}`);
  process.exit(1);
});

main().catch((error) => {
  logger.error(`Fatal error: ${error.message}`);
  process.exit(1);
});