export class DuplicateHandler {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  // Check for existing DNS records
  async checkDNSRecord(zoneId, record) {
    try {
      const existingRecords = await this.client.getDNSRecords(zoneId);
      
      // Record types that can have multiple entries with the same name
      const multipleAllowedTypes = ['NS', 'TXT', 'MX'];
      
      if (multipleAllowedTypes.includes(record.type)) {
        // For these types, only consider it a duplicate if name AND content match
        const duplicate = existingRecords.find(existing => 
          existing.type === record.type && 
          existing.name === record.name &&
          existing.content === record.content
        );
        
        if (duplicate) {
          // Check if all other properties match too
          const isIdentical = 
            duplicate.ttl === record.ttl &&
            duplicate.proxied === record.proxied &&
            (record.type !== 'MX' || duplicate.priority === record.priority);
          
          return { exists: true, identical: isIdentical, record: duplicate };
        }
        
        return { exists: false };
      } else {
        // For other types (A, AAAA, CNAME, etc.), same name means duplicate
        const duplicate = existingRecords.find(existing => 
          existing.type === record.type && 
          existing.name === record.name
        );
        
        if (duplicate) {
          // Check if content is the same
          if (duplicate.content === record.content) {
            return { exists: true, identical: true, record: duplicate };
          } else {
            return { exists: true, identical: false, record: duplicate };
          }
        }
        
        return { exists: false };
      }
    } catch (error) {
      this.logger.error(`Failed to check existing DNS records: ${error.message}`);
      return { exists: false };
    }
  }

  // Check for existing page rules
  async checkPageRule(zoneId, rule) {
    try {
      const existingRules = await this.client.getPageRules(zoneId);
      const duplicate = existingRules.find(existing => {
        // Compare targets
        if (existing.targets.length !== rule.targets.length) return false;
        
        return existing.targets.every((target, index) => 
          target.constraint.value === rule.targets[index].constraint.value
        );
      });
      
      if (duplicate) {
        // Check if actions are the same
        const actionsMatch = JSON.stringify(duplicate.actions) === JSON.stringify(rule.actions);
        return { exists: true, identical: actionsMatch, rule: duplicate };
      }
      
      return { exists: false };
    } catch (error) {
      this.logger.error(`Failed to check existing page rules: ${error.message}`);
      return { exists: false };
    }
  }

  // Check for existing firewall rules
  async checkFirewallRule(zoneId, rule) {
    try {
      const existingRules = await this.client.getFirewallRules(zoneId);
      const filters = await this.client.getFilters(zoneId);
      
      const duplicate = existingRules.find(existing => {
        const existingFilter = filters.find(f => f.id === existing.filter.id);
        return existingFilter?.expression === rule.filter.expression;
      });
      
      if (duplicate) {
        return { exists: true, identical: duplicate.action === rule.action, rule: duplicate };
      }
      
      return { exists: false };
    } catch (error) {
      this.logger.error(`Failed to check existing firewall rules: ${error.message}`);
      return { exists: false };
    }
  }

  // Check for existing custom rules (modern replacement for firewall rules)
  async checkCustomRule(zoneId, newRule) {
    try {
      const ruleset = await this.client.getCustomRules(zoneId);
      
      if (!ruleset || !ruleset.rules) {
        return { exists: false };
      }

      const matchingRule = ruleset.rules.find(
        (r) => r.expression === newRule.expression && r.action === newRule.action
      );

      if (!matchingRule) {
        return { exists: false };
      }

      // For custom rules, if the expression and action match, consider them identical
      const isIdentical = 
        matchingRule.description === newRule.description &&
        matchingRule.enabled === (!newRule.paused);

      return {
        exists: true,
        identical: isIdentical,
        existingId: matchingRule.id,
        existingRule: matchingRule,
        rulesetId: ruleset.id,
      };
    } catch (error) {
      this.logger.error(`Failed to check existing custom rules: ${error.message}`);
      return { exists: false };
    }
  }

  // Check for existing workers routes
  async checkWorkerRoute(zoneId, route) {
    try {
      const existingRoutes = await this.client.getWorkerRoutes(zoneId);
      const duplicate = existingRoutes.find(existing => 
        existing.pattern === route.pattern
      );
      
      if (duplicate) {
        return { exists: true, identical: duplicate.script === route.script, route: duplicate };
      }
      
      return { exists: false };
    } catch (error) {
      this.logger.error(`Failed to check existing worker routes: ${error.message}`);
      return { exists: false };
    }
  }

  // Handle duplicate based on strategy
  handleDuplicate(type, checkResult, strategy = 'skip') {
    const { exists, identical, record } = checkResult;
    
    if (!exists) {
      return { action: 'create', proceed: true };
    }

    switch (strategy) {
      case 'skip':
        if (identical) {
          this.logger.info(`Skipping identical ${type}: already exists`);
          return { action: 'skip', proceed: false };
        } else {
          this.logger.warn(`Skipping conflicting ${type}: different configuration exists`);
          return { action: 'skip', proceed: false };
        }

      case 'update':
        if (identical) {
          this.logger.info(`Skipping identical ${type}: already exists`);
          return { action: 'skip', proceed: false };
        } else {
          this.logger.info(`Updating existing ${type}: different configuration found`);
          return { action: 'update', proceed: true, existingId: record.id };
        }

      case 'force':
        if (identical) {
          this.logger.info(`Skipping identical ${type}: already exists`);
          return { action: 'skip', proceed: false };
        } else {
          this.logger.warn(`Creating duplicate ${type}: forcing creation despite existing rule`);
          return { action: 'create', proceed: true };
        }

      default:
        return { action: 'skip', proceed: false };
    }
  }
}