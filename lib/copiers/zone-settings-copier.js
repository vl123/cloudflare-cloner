export class ZoneSettingsCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  // Settings that should not be copied
  SKIP_SETTINGS = [
    'advanced_ddos',
    'origin_error_page_pass_thru',
    'sort_query_string_for_cache',
    'true_client_ip_header',
    'proxy_read_timeout',
    'fonts',
  ];

  async copy(sourceZoneId, targetZoneId, dryRun = false) {
    this.logger.info('Copying zone settings...');
    
    try {
      const settings = await this.client.getZoneSettings(sourceZoneId);
      
      for (const setting of settings) {
        if (this.SKIP_SETTINGS.includes(setting.id) || !setting.editable) {
          continue;
        }

        if (dryRun) {
          this.logger.dryRun(`Would update setting ${setting.id}: ${JSON.stringify(setting.value)}`);
        } else {
          try {
            await this.client.updateZoneSetting(targetZoneId, setting.id, setting.value);
            this.logger.success(`Updated setting: ${setting.id} = ${JSON.stringify(setting.value)}`);
          } catch (error) {
            this.logger.error(`Failed to update setting ${setting.id}: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy zone settings: ${error.message}`);
      throw error;
    }
  }
}