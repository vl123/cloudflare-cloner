import { ErrorHandler } from '../error-handler.js';
import { DuplicateHandler } from '../duplicate-handler.js';

export class FirewallRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
    this.duplicateHandler = new DuplicateHandler(client, logger);
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false, options = {}) {
    this.logger.info('Copying firewall rules...');
    
    const { duplicateHandling = 'skip' } = options;
    
    try {
      const rules = await this.client.getFirewallRules(sourceZoneId);
      const filters = await this.client.getFilters(sourceZoneId);
      
      this.logger.info(`Found ${rules.length} firewall rules to copy`);

      let processedCount = 0;
      let skippedCount = 0;
      let updatedCount = 0;

      for (const rule of rules) {
        const filter = filters.find(f => f.id === rule.filter.id);
        
        if (!filter) {
          this.logger.warn(`Filter not found for rule: ${rule.description || 'Unnamed rule'}`);
          continue;
        }

        // Update filter expression to match new domain
        let expression = filter.expression;
        if (expression.includes(sourceDomain)) {
          expression = expression.replace(new RegExp(sourceDomain, 'g'), targetDomain);
        }

        const newRule = {
          filter: {
            expression: expression,
            paused: filter.paused,
            description: filter.description,
          },
          action: rule.action,
          priority: rule.priority,
          paused: rule.paused,
          description: rule.description,
          products: rule.products || ['waf'],
        };

        // Check for existing firewall rules
        const checkResult = await this.duplicateHandler.checkFirewallRule(targetZoneId, newRule);
        const decision = this.duplicateHandler.handleDuplicate('firewall rule', checkResult, duplicateHandling);

        if (dryRun) {
          if (decision.proceed) {
            const actionText = decision.action === 'update' ? 'update' : 'create';
            this.logger.dryRun(`Would ${actionText} firewall rule: ${rule.description || 'Unnamed rule'}`);
          } else {
            this.logger.dryRun(`Would skip firewall rule: ${rule.description || 'Unnamed rule'} (already exists)`);
            skippedCount++;
          }
        } else {
          if (decision.proceed) {
            try {
              // Firewall rules don't support direct updates, only create
              await this.client.createFirewallRule(targetZoneId, newRule);
              this.logger.success(`Created firewall rule: ${rule.description || 'Unnamed rule'}`);
              processedCount++;
            } catch (error) {
              ErrorHandler.logCloudflareError(this.logger, error, `Failed to create firewall rule "${rule.description || 'Unnamed rule'}"`);
            }
          } else {
            skippedCount++;
          }
        }
      }

      // Summary
      if (!dryRun && (processedCount > 0 || skippedCount > 0 || updatedCount > 0)) {
        this.logger.info(`Firewall Rules Summary: ${processedCount} created, ${updatedCount} updated, ${skippedCount} skipped`);
      }
    } catch (error) {
      if (ErrorHandler.isPermissionError(error)) {
        this.logger.warn('Firewall rules skipped - insufficient permissions');
        ErrorHandler.logCloudflareError(this.logger, error, 'API Error');
      } else {
        ErrorHandler.logCloudflareError(this.logger, error, 'Failed to copy firewall rules');
      }
      // Don't throw error to allow other features to continue
    }
  }
}