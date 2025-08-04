import { DuplicateHandler } from '../duplicate-handler.js';

export class PageRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
    this.duplicateHandler = new DuplicateHandler(client, logger);
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false, options = {}) {
    this.logger.info('Copying page rules...');
    
    const { duplicateHandling = 'skip' } = options;
    
    try {
      const rules = await this.client.getPageRules(sourceZoneId);
      
      this.logger.info(`Found ${rules.length} page rules to copy`);

      // Sort by priority to maintain order
      const sortedRules = rules.sort((a, b) => a.priority - b.priority);

      let processedCount = 0;
      let skippedCount = 0;
      let updatedCount = 0;

      for (const rule of sortedRules) {
        // Update targets to match new domain
        const newTargets = rule.targets.map(target => {
          const constraint = target.constraint;
          let updatedTarget = { ...target };
          
          if (constraint.value.includes(sourceDomain)) {
            updatedTarget.constraint = {
              ...constraint,
              value: constraint.value.replace(sourceDomain, targetDomain)
            };
          }
          
          return updatedTarget;
        });

        const newRule = {
          targets: newTargets,
          actions: rule.actions,
          priority: rule.priority,
          status: rule.status,
        };

        // Check for existing page rules
        const checkResult = await this.duplicateHandler.checkPageRule(targetZoneId, newRule);
        const decision = this.duplicateHandler.handleDuplicate('page rule', checkResult, duplicateHandling);

        if (dryRun) {
          if (decision.proceed) {
            const actionText = decision.action === 'update' ? 'update' : 'create';
            this.logger.dryRun(`Would ${actionText} page rule: ${newTargets[0].constraint.value}`);
          } else {
            this.logger.dryRun(`Would skip page rule: ${newTargets[0].constraint.value} (already exists)`);
            skippedCount++;
          }
        } else {
          if (decision.proceed) {
            try {
              if (decision.action === 'update' && decision.existingId) {
                // Update existing page rule
                await this.client.updatePageRule(targetZoneId, decision.existingId, newRule);
                this.logger.success(`Updated page rule: ${newTargets[0].constraint.value}`);
                updatedCount++;
              } else {
                // Create new page rule
                await this.client.createPageRule(targetZoneId, newRule);
                this.logger.success(`Created page rule: ${newTargets[0].constraint.value}`);
                processedCount++;
              }
            } catch (error) {
              this.logger.error(`Failed to ${decision.action} page rule: ${error.message}`);
            }
          } else {
            skippedCount++;
          }
        }
      }

      // Summary
      if (!dryRun && (processedCount > 0 || skippedCount > 0 || updatedCount > 0)) {
        this.logger.info(`Page Rules Summary: ${processedCount} created, ${updatedCount} updated, ${skippedCount} skipped`);
      }
    } catch (error) {
      this.logger.error(`Failed to copy page rules: ${error.message}`);
      throw error;
    }
  }
}