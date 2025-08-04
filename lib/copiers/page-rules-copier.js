export class PageRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false) {
    this.logger.info('Copying page rules...');
    
    try {
      const rules = await this.client.getPageRules(sourceZoneId);
      
      this.logger.info(`Found ${rules.length} page rules to copy`);

      // Sort by priority to maintain order
      const sortedRules = rules.sort((a, b) => a.priority - b.priority);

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

        if (dryRun) {
          this.logger.dryRun(`Would create page rule: ${newTargets[0].constraint.value}`);
        } else {
          try {
            await this.client.createPageRule(targetZoneId, newRule);
            this.logger.success(`Created page rule: ${newTargets[0].constraint.value}`);
          } catch (error) {
            this.logger.error(`Failed to create page rule: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy page rules: ${error.message}`);
      throw error;
    }
  }
}