export class AccessRulesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, dryRun = false) {
    this.logger.info('Copying access rules...');
    
    try {
      const rules = await this.client.getAccessRules(sourceZoneId);
      
      this.logger.info(`Found ${rules.length} access rules to copy`);

      for (const rule of rules) {
        const newRule = {
          mode: rule.mode,
          configuration: rule.configuration,
          notes: rule.notes,
        };

        if (dryRun) {
          this.logger.dryRun(`Would create access rule: ${rule.configuration.value} (${rule.mode})`);
        } else {
          try {
            await this.client.createAccessRule(targetZoneId, newRule);
            this.logger.success(`Created access rule: ${rule.configuration.value} (${rule.mode})`);
          } catch (error) {
            // Skip duplicate errors
            if (error.response?.data?.errors?.[0]?.code === 10009) {
              this.logger.warn(`Access rule already exists: ${rule.configuration.value}`);
            } else {
              this.logger.error(`Failed to create access rule: ${error.message}`);
            }
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy access rules: ${error.message}`);
      throw error;
    }
  }
}