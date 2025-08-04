import chalk from 'chalk';

export class DNSCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false) {
    this.logger.info('Copying DNS records...');
    
    try {
      const records = await this.client.getDNSRecords(sourceZoneId);
      const validRecords = records.filter(record => !record.name.includes('_domainkey'));

      this.logger.info(`Found ${validRecords.length} DNS records to copy`);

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

        if (dryRun) {
          this.logger.dryRun(`Would create ${record.type} record: ${newName} -> ${newRecord.content}`);
        } else {
          try {
            await this.client.createDNSRecord(targetZoneId, newRecord);
            this.logger.success(`Created ${record.type} record: ${newName}`);
          } catch (error) {
            this.logger.error(`Failed to create ${record.type} record ${newName}: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy DNS records: ${error.message}`);
      throw error;
    }
  }
}