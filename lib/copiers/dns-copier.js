import chalk from 'chalk';
import { DuplicateHandler } from '../duplicate-handler.js';

export class DNSCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
    this.duplicateHandler = new DuplicateHandler(client, logger);
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false, options = {}) {
    this.logger.info('Copying DNS records...');
    
    const { duplicateHandling = 'skip' } = options;
    
    try {
      const records = await this.client.getDNSRecords(sourceZoneId);
      
      // Filter out domain-specific records if requested
      const { skipDomainSpecific = false } = options;
      let validRecords = records;
      
      if (skipDomainSpecific) {
        const originalCount = records.length;
        validRecords = records.filter(record => {
          // Skip DKIM records
          if (record.name.includes('_domainkey')) return false;
          // Skip DMARC records (they reference the domain)
          if (record.name.includes('_dmarc')) return false;
          // Skip domain verification records
          if (record.type === 'TXT' && (
            record.content.includes('google-site-verification=') ||
            record.content.includes('facebook-domain-verification=') ||
            record.content.includes('MS=') ||
            record.content.includes('v=msv1')
          )) return false;
          
          return true;
        });
        
        const skippedCount = originalCount - validRecords.length;
        if (skippedCount > 0) {
          this.logger.info(`Skipped ${skippedCount} domain-specific records (DKIM, DMARC, verification)`);
        }
      }

      this.logger.info(`Found ${validRecords.length} DNS records to copy`);

      let processedCount = 0;
      let skippedCount = 0;
      let updatedCount = 0;

      for (const record of validRecords) {
        // Adjust the record name for the target domain
        let newName = record.name;
        if (record.name === sourceDomain) {
          newName = targetDomain;
        } else if (record.name.endsWith(`.${sourceDomain}`)) {
          newName = record.name.replace(`.${sourceDomain}`, `.${targetDomain}`);
        }

        const newRecord = {
          type: record.type,
          name: newName,
          content: record.content,
          ttl: record.ttl,
          priority: record.priority,
          proxied: record.proxied,
        };

        // Adjust content for MX and CNAME records that point to the source domain
        if ((record.type === 'MX' || record.type === 'CNAME') && record.content.includes(sourceDomain)) {
          newRecord.content = record.content.replace(sourceDomain, targetDomain);
        }

        // Check for existing records
        const checkResult = await this.duplicateHandler.checkDNSRecord(targetZoneId, newRecord);
        const decision = this.duplicateHandler.handleDuplicate(`${record.type} record`, checkResult, duplicateHandling);

        if (dryRun) {
          if (decision.proceed) {
            const actionText = decision.action === 'update' ? 'update' : 'create';
            this.logger.dryRun(`Would ${actionText} ${record.type} record: ${newName} -> ${newRecord.content}`);
          } else {
            this.logger.dryRun(`Would skip ${record.type} record: ${newName} (already exists)`);
            skippedCount++;
          }
        } else {
          if (decision.proceed) {
            try {
              if (decision.action === 'update' && decision.existingId) {
                // Update existing record
                await this.client.updateDNSRecord(targetZoneId, decision.existingId, newRecord);
                this.logger.success(`Updated ${record.type} record: ${newName}`);
                updatedCount++;
              } else {
                // Create new record
                await this.client.createDNSRecord(targetZoneId, newRecord);
                this.logger.success(`Created ${record.type} record: ${newName}`);
                processedCount++;
              }
            } catch (error) {
              this.logger.error(`Failed to ${decision.action} ${record.type} record ${newName}: ${error.message}`);
            }
          } else {
            skippedCount++;
          }
        }
      }

      // Summary
      if (!dryRun && (processedCount > 0 || skippedCount > 0 || updatedCount > 0)) {
        this.logger.info(`DNS Summary: ${processedCount} created, ${updatedCount} updated, ${skippedCount} skipped`);
      }
    } catch (error) {
      this.logger.error(`Failed to copy DNS records: ${error.message}`);
      throw error;
    }
  }
}