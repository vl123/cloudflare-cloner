import { ErrorHandler } from '../error-handler.js';

export class AccessRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, dryRun = false, options = {}) {
    this.logger.info('Copying access rules...');
    
    const { includeAccountRules = false } = options;
    
    try {
      const rules = await this.client.getAccessRules(sourceZoneId);
      
      // Filter out account-level rules unless explicitly requested
      const filteredRules = rules.filter(rule => {
        const isAccountLevel = rule.scope?.type === 'account' || rule.scope?.type === 'user';
        if (isAccountLevel && !includeAccountRules) {
          return false;
        }
        return true;
      });

      const skippedCount = rules.length - filteredRules.length;
      
      this.logger.info(`Found ${rules.length} access rules (${filteredRules.length} zone-specific, ${skippedCount} account-level)`);
      
      if (skippedCount > 0 && !includeAccountRules) {
        this.logger.info(`Skipping ${skippedCount} account-level rules (use --include-account-rules to copy them)`);
      }

      for (const rule of filteredRules) {
        const newRule = {
          mode: rule.mode,
          configuration: rule.configuration,
          notes: rule.notes,
        };

        const scopeInfo = rule.scope?.type === 'account' || rule.scope?.type === 'user' ? ' [account-level]' : '';
        
        if (dryRun) {
          this.logger.dryRun(`Would create access rule: ${rule.configuration.value} (${rule.mode})${scopeInfo}`);
        } else {
          try {
            await this.client.createAccessRule(targetZoneId, newRule);
            this.logger.success(`Created access rule: ${rule.configuration.value} (${rule.mode})${scopeInfo}`);
          } catch (error) {
            // Skip duplicate errors
            if (error.response?.data?.errors?.[0]?.code === 10009) {
              this.logger.warn(`Access rule already exists: ${rule.configuration.value}`);
            } else {
              ErrorHandler.logCloudflareError(this.logger, error, `Failed to create access rule ${rule.configuration.value}`);
            }
          }
        }
      }
    } catch (error) {
      if (ErrorHandler.isPermissionError(error)) {
        this.logger.warn('Access rules skipped - insufficient permissions');
        ErrorHandler.logCloudflareError(this.logger, error, 'API Error');
      } else {
        ErrorHandler.logCloudflareError(this.logger, error, 'Failed to copy access rules');
      }
      // Don't throw error to allow other features to continue
    }
  }
}