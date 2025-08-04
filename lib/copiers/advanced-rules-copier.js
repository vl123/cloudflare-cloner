export class AdvancedRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false) {
    await this.copyOriginRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun);
    await this.copyTransformRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun);
    await this.copyRedirectRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun);
  }

  async copyOriginRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun) {
    this.logger.info('Copying origin rules...');
    
    try {
      const ruleset = await this.client.getOriginRules(sourceZoneId);
      
      if (!ruleset || !ruleset.rules || ruleset.rules.length === 0) {
        this.logger.info('No origin rules found to copy');
        return;
      }

      this.logger.info(`Found ${ruleset.rules.length} origin rules to copy`);

      // Update rules for new domain
      const updatedRules = ruleset.rules.map(rule => ({
        ...rule,
        expression: rule.expression?.replace(new RegExp(sourceDomain, 'g'), targetDomain) || rule.expression,
      }));

      if (dryRun) {
        updatedRules.forEach(rule => {
          this.logger.dryRun(`Would create origin rule: ${rule.description || 'Unnamed rule'}`);
        });
      } else {
        try {
          await this.client.createOriginRuleset(targetZoneId, { rules: updatedRules });
          this.logger.success('Created origin rules');
        } catch (error) {
          this.logger.error(`Failed to create origin rules: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy origin rules: ${error.message}`);
    }
  }

  async copyTransformRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun) {
    this.logger.info('Copying transform rules...');
    
    try {
      const ruleset = await this.client.getTransformRules(sourceZoneId);
      
      if (!ruleset || !ruleset.rules || ruleset.rules.length === 0) {
        this.logger.info('No transform rules found to copy');
        return;
      }

      this.logger.info(`Found ${ruleset.rules.length} transform rules to copy`);

      // Update rules for new domain
      const updatedRules = ruleset.rules.map(rule => ({
        ...rule,
        expression: rule.expression?.replace(new RegExp(sourceDomain, 'g'), targetDomain) || rule.expression,
      }));

      if (dryRun) {
        updatedRules.forEach(rule => {
          this.logger.dryRun(`Would create transform rule: ${rule.description || 'Unnamed rule'}`);
        });
      } else {
        try {
          await this.client.createTransformRuleset(targetZoneId, { rules: updatedRules });
          this.logger.success('Created transform rules');
        } catch (error) {
          this.logger.error(`Failed to create transform rules: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy transform rules: ${error.message}`);
    }
  }

  async copyRedirectRules(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun) {
    this.logger.info('Copying redirect rules...');
    
    try {
      const ruleset = await this.client.getRedirectRules(sourceZoneId);
      
      if (!ruleset || !ruleset.rules || ruleset.rules.length === 0) {
        this.logger.info('No redirect rules found to copy');
        return;
      }

      this.logger.info(`Found ${ruleset.rules.length} redirect rules to copy`);

      // Update rules for new domain
      const updatedRules = ruleset.rules.map(rule => {
        const updatedRule = { ...rule };
        
        // Update expression
        if (rule.expression) {
          updatedRule.expression = rule.expression.replace(new RegExp(sourceDomain, 'g'), targetDomain);
        }
        
        // Update action parameters if they contain domain references
        if (rule.action_parameters?.from_value?.target_url?.value) {
          updatedRule.action_parameters.from_value.target_url.value = 
            rule.action_parameters.from_value.target_url.value.replace(sourceDomain, targetDomain);
        }
        
        return updatedRule;
      });

      if (dryRun) {
        updatedRules.forEach(rule => {
          this.logger.dryRun(`Would create redirect rule: ${rule.description || 'Unnamed rule'}`);
        });
      } else {
        try {
          await this.client.createRedirectRuleset(targetZoneId, { rules: updatedRules });
          this.logger.success('Created redirect rules');
        } catch (error) {
          this.logger.error(`Failed to create redirect rules: ${error.message}`);
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy redirect rules: ${error.message}`);
    }
  }
}