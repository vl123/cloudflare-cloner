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

        // Check for IP list variables that might not exist on target zone
        const hasIPListVariables = expression.includes('$uptimerobot_ipv4') || expression.match(/\$[a-zA-Z_][a-zA-Z0-9_]*/);
        if (hasIPListVariables) {
          this.logger.warn(`Firewall rule "${rule.description || 'Unnamed rule'}" uses IP list variables that may not exist on target zone`);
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
        };

        // Only add products if they exist and are not deprecated 'waf'
        if (rule.products && rule.products.length > 0 && !rule.products.includes('waf')) {
          newRule.products = rule.products;
        }

        // Clean up undefined fields that can cause API errors
        Object.keys(newRule).forEach(key => {
          if (newRule[key] === undefined || newRule[key] === null) {
            delete newRule[key];
          }
        });
        
        Object.keys(newRule.filter).forEach(key => {
          if (newRule.filter[key] === undefined || newRule.filter[key] === null) {
            delete newRule.filter[key];
          }
        });

        // Check for existing firewall rules
        const checkResult = await this.duplicateHandler.checkFirewallRule(targetZoneId, newRule);
        const decision = this.duplicateHandler.handleDuplicate('firewall rule', checkResult, duplicateHandling);

        if (dryRun) {
          if (decision.proceed) {
            const actionText = decision.action === 'update' ? 'update' : 'create';
            this.logger.dryRun(`Would ${actionText} firewall rule: ${rule.description || 'Unnamed rule'} (${expression})`);
          } else {
            this.logger.dryRun(`Would skip firewall rule: ${rule.description || 'Unnamed rule'} (already exists)`);
            skippedCount++;
          }
          
          // Also check if we would use custom rules fallback for dry run
          if (hasIPListVariables) {
            this.logger.dryRun(`Note: This rule uses IP lists and may require Custom Rules API on target zone`);
          }
        } else {
          if (decision.proceed) {
            try {
              // Firewall rules don't support direct updates, only create
              await this.client.createFirewallRule(targetZoneId, newRule);
              this.logger.success(`Created firewall rule: ${rule.description || 'Unnamed rule'}`);
              processedCount++;
            } catch (error) {
              if (error.response?.data?.errors?.[0]?.code === 10014) {
                // Legacy API failed, try modern Custom Rules API
                this.logger.info(`Legacy firewall rules not supported, trying modern Custom Rules API...`);
                
                try {
                  // Convert to custom rule format
                  const customRule = {
                    description: rule.description || 'Unnamed rule',
                    expression: expression,
                    action: rule.action,
                    paused: rule.paused || false
                  };

                  // Check for duplicates using custom rules API
                  const customCheckResult = await this.duplicateHandler.checkCustomRule(targetZoneId, customRule);
                  const customDecision = this.duplicateHandler.handleDuplicate('custom rule', customCheckResult, duplicateHandling);

                  if (customDecision.proceed) {
                    if (customDecision.action === 'update' && customCheckResult.rulesetId && customCheckResult.existingId) {
                      await this.client.updateCustomRule(targetZoneId, customCheckResult.rulesetId, customCheckResult.existingId, customRule);
                      this.logger.success(`Updated custom rule: ${rule.description || 'Unnamed rule'}`);
                      updatedCount++;
                    } else {
                      await this.client.createCustomRule(targetZoneId, customRule);
                      this.logger.success(`Created custom rule: ${rule.description || 'Unnamed rule'}`);
                      processedCount++;
                    }
                  } else {
                    skippedCount++;
                  }
                } catch (customError) {
                  this.logger.error(`Both legacy and modern APIs failed for rule "${rule.description || 'Unnamed rule'}"`);
                  ErrorHandler.logCloudflareError(this.logger, customError, 'Custom Rules API error');
                }
              } else {
                // Log the actual rule data for debugging other errors
                this.logger.error(`Rule data: ${JSON.stringify(newRule, null, 2)}`);
                ErrorHandler.logCloudflareError(this.logger, error, `Failed to create firewall rule "${rule.description || 'Unnamed rule'}"`);
              }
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