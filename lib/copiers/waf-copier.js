export class WAFCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, dryRun = false) {
    this.logger.info('Copying WAF settings...');
    
    try {
      const packages = await this.client.getWAFPackages(sourceZoneId);
      
      for (const pkg of packages) {
        this.logger.info(`Processing WAF package: ${pkg.name}`);
        
        const rules = await this.client.getWAFRules(sourceZoneId, pkg.id);
        const modifiedRules = rules.filter(rule => rule.mode !== rule.default_mode);
        
        if (modifiedRules.length === 0) {
          continue;
        }

        this.logger.info(`Found ${modifiedRules.length} modified WAF rules in package ${pkg.name}`);

        // Get target zone packages
        const targetPackages = await this.client.getWAFPackages(targetZoneId);
        const targetPackage = targetPackages.find(p => p.name === pkg.name);
        
        if (!targetPackage) {
          this.logger.warn(`WAF package ${pkg.name} not found in target zone`);
          continue;
        }

        for (const rule of modifiedRules) {
          if (dryRun) {
            this.logger.dryRun(`Would update WAF rule ${rule.id} to mode: ${rule.mode}`);
          } else {
            try {
              await this.client.updateWAFRule(targetZoneId, targetPackage.id, rule.id, rule.mode);
              this.logger.success(`Updated WAF rule ${rule.id} to mode: ${rule.mode}`);
            } catch (error) {
              this.logger.error(`Failed to update WAF rule ${rule.id}: ${error.message}`);
            }
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy WAF settings: ${error.message}`);
      throw error;
    }
  }
}