import { DNSCopier } from './copiers/dns-copier.js';
import { ZoneSettingsCopier } from './copiers/zone-settings-copier.js';
import { PageRulesCopier } from './copiers/page-rules-copier.js';
import { FirewallRulesCopier } from './copiers/firewall-rules-copier.js';
import { WAFCopier } from './copiers/waf-copier.js';
import { WorkersRoutesCopier } from './copiers/workers-routes-copier.js';
import { SSLCertificatesCopier } from './copiers/ssl-certificates-copier.js';
import { AccessRulesCopier } from './copiers/access-rules-copier.js';
import { AdvancedRulesCopier } from './copiers/advanced-rules-copier.js';

export class DomainCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
    
    // Initialize all copiers
    this.dnsCopier = new DNSCopier(client, logger);
    this.zoneSettingsCopier = new ZoneSettingsCopier(client, logger);
    this.pageRulesCopier = new PageRulesCopier(client, logger);
    this.firewallRulesCopier = new FirewallRulesCopier(client, logger);
    this.wafCopier = new WAFCopier(client, logger);
    this.workersRoutesCopier = new WorkersRoutesCopier(client, logger);
    this.sslCertificatesCopier = new SSLCertificatesCopier(client, logger);
    this.accessRulesCopier = new AccessRulesCopier(client, logger);
    this.advancedRulesCopier = new AdvancedRulesCopier(client, logger);
  }

  async copyDomain(sourceDomain, targetDomain, dryRun = false, selectedFeatures = null, options = {}) {
    this.logger.section(`Copying from ${sourceDomain} to ${targetDomain}`);
    
    if (dryRun) {
      this.logger.info('Running in DRY RUN mode - no changes will be made');
    }

    try {
      // Get zone IDs
      this.logger.startSpinner('Getting zone information...');
      const sourceZoneId = await this.client.getZoneId(sourceDomain);
      const targetZoneId = await this.client.getZoneId(targetDomain);
      this.logger.success('Zone information retrieved');

      // Define all available features
      const allFeatures = {
        dns: () => this.dnsCopier.copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun, options),
        zoneSettings: () => this.zoneSettingsCopier.copy(sourceZoneId, targetZoneId, dryRun, options),
        pageRules: () => this.pageRulesCopier.copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun, options),
        firewallRules: () => this.firewallRulesCopier.copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun, options),
        waf: () => this.wafCopier.copy(sourceZoneId, targetZoneId, dryRun, options),
        workersRoutes: () => this.workersRoutesCopier.copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun, options),
        ssl: () => this.sslCertificatesCopier.copy(sourceZoneId, targetZoneId, dryRun, options),
        accessRules: () => this.accessRulesCopier.copy(sourceZoneId, targetZoneId, dryRun, options),
        advancedRules: () => this.advancedRulesCopier.copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun, options),
      };

      // Determine which features to copy
      const featuresToCopy = selectedFeatures || Object.keys(allFeatures);

      // Copy each feature
      for (const feature of featuresToCopy) {
        if (allFeatures[feature]) {
          this.logger.divider();
          try {
            await allFeatures[feature]();
          } catch (error) {
            this.logger.error(`Failed to copy ${feature}: ${error.message}`);
            // Continue with other features even if one fails
          }
        } else {
          this.logger.warn(`Unknown feature: ${feature}`);
        }
      }

      this.logger.divider();
      this.logger.success(`Completed copying from ${sourceDomain} to ${targetDomain}`);
      
    } catch (error) {
      this.logger.error(`Failed to copy domain: ${error.message}`);
      throw error;
    }
  }

  async showAvailableSettings(domain) {
    this.logger.section(`Available settings for ${domain}`);
    
    try {
      const zoneId = await this.client.getZoneId(domain);
      const zoneDetails = await this.client.getZoneDetails(zoneId);
      
      this.logger.info(`Zone: ${zoneDetails.name}`);
      this.logger.info(`Status: ${zoneDetails.status}`);
      this.logger.info(`Plan: ${zoneDetails.plan.name}`);
      
      this.logger.divider();
      
      // Show DNS records count
      const dnsRecords = await this.client.getDNSRecords(zoneId);
      this.logger.info(`DNS Records: ${dnsRecords.length}`);
      
      // Show zone settings
      const settings = await this.client.getZoneSettings(zoneId);
      const modifiedSettings = settings.filter(s => s.modified_on);
      this.logger.info(`Zone Settings: ${settings.length} total, ${modifiedSettings.length} modified`);
      
      // Show page rules
      const pageRules = await this.client.getPageRules(zoneId);
      this.logger.info(`Page Rules: ${pageRules.length}`);
      
      // Show firewall rules
      const firewallRules = await this.client.getFirewallRules(zoneId);
      this.logger.info(`Firewall Rules: ${firewallRules.length}`);
      
      // Show WAF packages
      const wafPackages = await this.client.getWAFPackages(zoneId);
      this.logger.info(`WAF Packages: ${wafPackages.length}`);
      
      // Show Workers routes
      const workerRoutes = await this.client.getWorkerRoutes(zoneId);
      this.logger.info(`Workers Routes: ${workerRoutes.length}`);
      
      // Show access rules
      const accessRules = await this.client.getAccessRules(zoneId);
      this.logger.info(`Access Rules: ${accessRules.length}`);
      
      // Show SSL/TLS setting
      const sslSetting = await this.client.getSSLSettings(zoneId);
      this.logger.info(`SSL/TLS Mode: ${sslSetting.value}`);
      
      // Show custom certificates
      const certificates = await this.client.getCustomCertificates(zoneId);
      this.logger.info(`Custom Certificates: ${certificates.length}`);
      
      // Check for advanced rules
      const originRules = await this.client.getOriginRules(zoneId);
      this.logger.info(`Origin Rules: ${originRules?.rules?.length || 0}`);
      
      const transformRules = await this.client.getTransformRules(zoneId);
      this.logger.info(`Transform Rules: ${transformRules?.rules?.length || 0}`);
      
      const redirectRules = await this.client.getRedirectRules(zoneId);
      this.logger.info(`Redirect Rules: ${redirectRules?.rules?.length || 0}`);
      
    } catch (error) {
      this.logger.error(`Failed to show settings: ${error.message}`);
      throw error;
    }
  }
}