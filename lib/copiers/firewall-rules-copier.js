import { ErrorHandler } from '../error-handler.js';

export class FirewallRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false) {
    this.logger.info('Copying firewall rules...');
    
    try {
      const rules = await this.client.getFirewallRules(sourceZoneId);
      const filters = await this.client.getFilters(sourceZoneId);
      
      this.logger.info(`Found ${rules.length} firewall rules to copy`);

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

        if (dryRun) {
          this.logger.dryRun(`Would create firewall rule: ${rule.description || 'Unnamed rule'}`);
        } else {
          try {
            await this.client.createFirewallRule(targetZoneId, newRule);
            this.logger.success(`Created firewall rule: ${rule.description || 'Unnamed rule'}`);
          } catch (error) {
            ErrorHandler.logCloudflareError(this.logger, error, `Failed to create firewall rule "${rule.description || 'Unnamed rule'}"`);
          }
        }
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