import axios from 'axios';

export class CloudflareClient {
  constructor(config) {
    this.config = config;
    this.baseURL = 'https://api.cloudflare.com/client/v4';
    
    const headers = {
      'Content-Type': 'application/json',
    };

    if (config.cloudflare.apiToken) {
      headers['Authorization'] = `Bearer ${config.cloudflare.apiToken}`;
    } else {
      headers['X-Auth-Email'] = config.cloudflare.email;
      headers['X-Auth-Key'] = config.cloudflare.apiKey;
    }

    this.client = axios.create({
      baseURL: this.baseURL,
      headers,
    });
  }

  async getZoneId(domain) {
    try {
      const response = await this.client.get('/zones', {
        params: { name: domain }
      });
      
      if (response.data.result.length === 0) {
        throw new Error(`Zone not found for domain: ${domain}`);
      }
      
      return response.data.result[0].id;
    } catch (error) {
      throw new Error(`Failed to get zone ID for ${domain}: ${error.message}`);
    }
  }

  async getZoneDetails(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}`);
    return response.data.result;
  }

  // DNS Records
  async getDNSRecords(zoneId) {
    const records = [];
    let page = 1;
    let hasMore = true;

    while (hasMore) {
      const response = await this.client.get(`/zones/${zoneId}/dns_records`, {
        params: { page, per_page: 100 }
      });
      
      records.push(...response.data.result);
      hasMore = response.data.result_info.page < response.data.result_info.total_pages;
      page++;
    }

    return records;
  }

  async createDNSRecord(zoneId, record) {
    const data = {
      type: record.type,
      name: record.name,
      content: record.content,
      ttl: record.ttl,
      priority: record.priority,
      proxied: record.proxied,
    };

    // Clean up undefined fields
    Object.keys(data).forEach(key => data[key] === undefined && delete data[key]);

    return await this.client.post(`/zones/${zoneId}/dns_records`, data);
  }

  async updateDNSRecord(zoneId, recordId, record) {
    const data = {
      type: record.type,
      name: record.name,
      content: record.content,
      ttl: record.ttl,
      priority: record.priority,
      proxied: record.proxied,
    };

    // Clean up undefined fields
    Object.keys(data).forEach(key => data[key] === undefined && delete data[key]);

    return await this.client.put(`/zones/${zoneId}/dns_records/${recordId}`, data);
  }

  // Zone Settings
  async getZoneSettings(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/settings`);
    return response.data.result;
  }

  async updateZoneSetting(zoneId, settingId, value) {
    return await this.client.patch(`/zones/${zoneId}/settings/${settingId}`, { value });
  }

  // Page Rules
  async getPageRules(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/pagerules`);
    return response.data.result;
  }

  async createPageRule(zoneId, rule) {
    const data = {
      targets: rule.targets,
      actions: rule.actions,
      priority: rule.priority,
      status: rule.status,
    };
    return await this.client.post(`/zones/${zoneId}/pagerules`, data);
  }

  async updatePageRule(zoneId, ruleId, rule) {
    const data = {
      targets: rule.targets,
      actions: rule.actions,
      priority: rule.priority,
      status: rule.status,
    };
    return await this.client.put(`/zones/${zoneId}/pagerules/${ruleId}`, data);
  }

  // Firewall Rules
  async getFirewallRules(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/firewall/rules`);
    return response.data.result;
  }

  async createFirewallRule(zoneId, rule) {
    const filters = await this.getFilters(zoneId);
    const filter = filters.find(f => f.expression === rule.filter.expression);
    
    let filterId;
    if (filter) {
      filterId = filter.id;
    } else {
      const filterResponse = await this.createFilter(zoneId, rule.filter);
      filterId = filterResponse.data.result.id;
    }

    const data = {
      filter: { id: filterId },
      action: rule.action,
      priority: rule.priority || 1,
      paused: rule.paused || false,
      description: rule.description,
    };

    // Only add products if they exist and are not ['waf'] (deprecated)
    if (rule.products && rule.products.length > 0 && !rule.products.includes('waf')) {
      data.products = rule.products;
    }

    // Clean up undefined fields
    Object.keys(data).forEach(key => {
      if (data[key] === undefined || data[key] === null) {
        delete data[key];
      }
    });

    return await this.client.post(`/zones/${zoneId}/firewall/rules`, [data]);
  }

  async getFilters(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/filters`);
    return response.data.result;
  }

  async createFilter(zoneId, filter) {
    const data = {
      expression: filter.expression,
      paused: filter.paused || false,
      description: filter.description,
    };

    // Clean up undefined fields
    Object.keys(data).forEach(key => {
      if (data[key] === undefined || data[key] === null) {
        delete data[key];
      }
    });

    return await this.client.post(`/zones/${zoneId}/filters`, data);
  }

  // WAF Rules
  async getWAFPackages(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/firewall/waf/packages`);
    return response.data.result;
  }

  async getWAFRules(zoneId, packageId) {
    const response = await this.client.get(`/zones/${zoneId}/firewall/waf/packages/${packageId}/rules`);
    return response.data.result;
  }

  async updateWAFRule(zoneId, packageId, ruleId, mode) {
    return await this.client.patch(`/zones/${zoneId}/firewall/waf/packages/${packageId}/rules/${ruleId}`, {
      mode
    });
  }

  // Workers Routes
  async getWorkerRoutes(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/workers/routes`);
    return response.data.result;
  }

  async createWorkerRoute(zoneId, route) {
    return await this.client.post(`/zones/${zoneId}/workers/routes`, {
      pattern: route.pattern,
      script: route.script,
    });
  }

  async updateWorkerRoute(zoneId, routeId, route) {
    return await this.client.put(`/zones/${zoneId}/workers/routes/${routeId}`, {
      pattern: route.pattern,
      script: route.script,
    });
  }

  // Custom Certificates
  async getCustomCertificates(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/custom_certificates`);
    return response.data.result;
  }

  async uploadCustomCertificate(zoneId, cert) {
    return await this.client.post(`/zones/${zoneId}/custom_certificates`, {
      certificate: cert.certificate,
      private_key: cert.private_key,
      bundle_method: cert.bundle_method,
    });
  }

  // Rate Limiting Rules
  async getRateLimitRules(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/rate_limits`);
    return response.data.result;
  }

  async createRateLimitRule(zoneId, rule) {
    return await this.client.post(`/zones/${zoneId}/rate_limits`, rule);
  }

  // Load Balancers
  async getLoadBalancers(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/load_balancers`);
    return response.data.result;
  }

  async createLoadBalancer(zoneId, lb) {
    return await this.client.post(`/zones/${zoneId}/load_balancers`, lb);
  }

  // Custom Error Pages
  async getCustomPages(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/custom_pages`);
    return response.data.result;
  }

  async updateCustomPage(zoneId, pageId, content) {
    return await this.client.put(`/zones/${zoneId}/custom_pages/${pageId}`, {
      url: content.url,
      state: content.state,
    });
  }

  // Access Rules
  async getAccessRules(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/firewall/access_rules/rules`);
    return response.data.result;
  }

  async createAccessRule(zoneId, rule) {
    return await this.client.post(`/zones/${zoneId}/firewall/access_rules/rules`, {
      mode: rule.mode,
      configuration: rule.configuration,
      notes: rule.notes,
    });
  }

  // SSL/TLS Settings
  async getSSLSettings(zoneId) {
    const response = await this.client.get(`/zones/${zoneId}/settings/ssl`);
    return response.data.result;
  }

  async updateSSLSetting(zoneId, value) {
    return await this.client.patch(`/zones/${zoneId}/settings/ssl`, { value });
  }

  // Origin Rules
  async getOriginRules(zoneId) {
    try {
      const response = await this.client.get(`/zones/${zoneId}/rulesets/phases/http_request_origin/entrypoint`);
      return response.data.result;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createOriginRuleset(zoneId, rules) {
    return await this.client.put(`/zones/${zoneId}/rulesets/phases/http_request_origin/entrypoint`, {
      rules: rules.rules,
    });
  }

  // Transform Rules
  async getTransformRules(zoneId) {
    try {
      const response = await this.client.get(`/zones/${zoneId}/rulesets/phases/http_request_transform/entrypoint`);
      return response.data.result;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createTransformRuleset(zoneId, rules) {
    return await this.client.put(`/zones/${zoneId}/rulesets/phases/http_request_transform/entrypoint`, {
      rules: rules.rules,
    });
  }

  // Redirect Rules
  async getRedirectRules(zoneId) {
    try {
      const response = await this.client.get(`/zones/${zoneId}/rulesets/phases/http_request_dynamic_redirect/entrypoint`);
      return response.data.result;
    } catch (error) {
      if (error.response?.status === 404) {
        return null;
      }
      throw error;
    }
  }

  async createRedirectRuleset(zoneId, rules) {
    return await this.client.put(`/zones/${zoneId}/rulesets/phases/http_request_dynamic_redirect/entrypoint`, {
      rules: rules.rules,
    });
  }

  // Custom Rules (Modern replacement for Firewall Rules)
  async getCustomRules(zoneId) {
    try {
      const response = await this.client.get(`/zones/${zoneId}/rulesets/phases/http_request_firewall_custom/entrypoint`);
      return response.data.result;
    } catch (error) {
      if (error.response?.status === 404) {
        return null; // No custom rules ruleset exists yet
      }
      throw error;
    }
  }

  async createCustomRule(zoneId, rule) {
    // First, get or create the custom rules ruleset
    let ruleset = await this.getCustomRules(zoneId);
    
    if (!ruleset) {
      // Create the entry point ruleset for custom rules
      const createResponse = await this.client.post(`/zones/${zoneId}/rulesets`, {
        name: 'Custom Rules',
        description: 'Zone-level custom rules',
        kind: 'zone',
        phase: 'http_request_firewall_custom',
        rules: []
      });
      ruleset = createResponse.data.result;
    }

    // Map legacy firewall rule actions to custom rule actions
    let mappedAction = rule.action;
    let actionParameters = null;

    if (rule.action === 'skip') {
      // Skip action requires action_parameters
      actionParameters = {
        ruleset: 'current' // Skip remaining rules in current ruleset
      };
    } else if (rule.action === 'allow') {
      // Allow action becomes skip with current ruleset
      mappedAction = 'skip';
      actionParameters = {
        ruleset: 'current'
      };
    }

    // Add the rule to the ruleset
    const ruleData = {
      description: rule.description,
      expression: rule.expression,
      action: mappedAction,
      enabled: !rule.paused
    };

    // Add action parameters if needed
    if (actionParameters) {
      ruleData.action_parameters = actionParameters;
    }

    // Clean up undefined fields
    Object.keys(ruleData).forEach(key => {
      if (ruleData[key] === undefined || ruleData[key] === null) {
        delete ruleData[key];
      }
    });

    return await this.client.post(`/zones/${zoneId}/rulesets/${ruleset.id}/rules`, ruleData);
  }

  async updateCustomRule(zoneId, rulesetId, ruleId, rule) {
    // Map legacy firewall rule actions to custom rule actions
    let mappedAction = rule.action;
    let actionParameters = null;

    if (rule.action === 'skip') {
      // Skip action requires action_parameters
      actionParameters = {
        ruleset: 'current' // Skip remaining rules in current ruleset
      };
    } else if (rule.action === 'allow') {
      // Allow action becomes skip with current ruleset
      mappedAction = 'skip';
      actionParameters = {
        ruleset: 'current'
      };
    }

    const ruleData = {
      description: rule.description,
      expression: rule.expression,
      action: mappedAction,
      enabled: !rule.paused
    };

    // Add action parameters if needed
    if (actionParameters) {
      ruleData.action_parameters = actionParameters;
    }

    // Clean up undefined fields
    Object.keys(ruleData).forEach(key => {
      if (ruleData[key] === undefined || ruleData[key] === null) {
        delete ruleData[key];
      }
    });

    return await this.client.patch(`/zones/${zoneId}/rulesets/${rulesetId}/rules/${ruleId}`, ruleData);
  }
}