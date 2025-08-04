import { ErrorHandler } from '../error-handler.js';

export class SSLCertificatesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, dryRun = false) {
    this.logger.info('Copying SSL/TLS settings and certificates...');
    
    try {
      // Copy SSL/TLS settings
      const sslSettings = await this.client.getSSLSettings(sourceZoneId);
      
      if (dryRun) {
        this.logger.dryRun(`Would update SSL/TLS mode to: ${sslSettings.value}`);
      } else {
        try {
          await this.client.updateSSLSetting(targetZoneId, sslSettings.value);
          this.logger.success(`Updated SSL/TLS mode to: ${sslSettings.value}`);
        } catch (error) {
          this.logger.error(`Failed to update SSL/TLS settings: ${error.message}`);
        }
      }

      // Copy custom certificates
      const certificates = await this.client.getCustomCertificates(sourceZoneId);
      
      if (certificates.length > 0) {
        this.logger.warn(`Found ${certificates.length} custom certificates. Note: Private keys cannot be exported for security reasons.`);
        this.logger.warn('You will need to manually upload custom certificates to the target domain.');
        
        if (dryRun) {
          certificates.forEach(cert => {
            this.logger.dryRun(`Would need manual upload of certificate: ${cert.hosts.join(', ')}`);
          });
        }
      }
    } catch (error) {
      if (error.response?.status === 400) {
        this.logger.warn('SSL/TLS settings skipped - invalid configuration or incompatible settings');
        this.logger.info('Some SSL settings may require specific certificate configurations');
        ErrorHandler.logCloudflareError(this.logger, error, 'API Error');
      } else if (ErrorHandler.isPermissionError(error)) {
        this.logger.warn('SSL/TLS settings skipped - insufficient permissions');
        ErrorHandler.logCloudflareError(this.logger, error, 'API Error');
      } else {
        ErrorHandler.logCloudflareError(this.logger, error, 'Failed to copy SSL/TLS settings');
      }
      // Don't throw error to allow other features to continue
    }
  }
}