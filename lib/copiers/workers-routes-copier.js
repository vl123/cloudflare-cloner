export class WorkersRoutesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false) {
    this.logger.info('Copying Workers routes...');
    
    try {
      const routes = await this.client.getWorkerRoutes(sourceZoneId);
      
      this.logger.info(`Found ${routes.length} Workers routes to copy`);

      for (const route of routes) {
        // Update pattern to match new domain
        let newPattern = route.pattern;
        if (route.pattern.includes(sourceDomain)) {
          newPattern = route.pattern.replace(sourceDomain, targetDomain);
        }

        const newRoute = {
          pattern: newPattern,
          script: route.script,
        };

        if (dryRun) {
          this.logger.dryRun(`Would create Workers route: ${newPattern} -> ${route.script || 'disabled'}`);
        } else {
          try {
            await this.client.createWorkerRoute(targetZoneId, newRoute);
            this.logger.success(`Created Workers route: ${newPattern}`);
          } catch (error) {
            this.logger.error(`Failed to create Workers route: ${error.message}`);
          }
        }
      }
    } catch (error) {
      this.logger.error(`Failed to copy Workers routes: ${error.message}`);
      throw error;
    }
  }
}