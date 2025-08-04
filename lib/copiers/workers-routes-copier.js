import { DuplicateHandler } from '../duplicate-handler.js';

export class WorkersRoutesCopier {
  constructor(client, logger) {
    this.client = client;
    this.logger = logger;
    this.duplicateHandler = new DuplicateHandler(client, logger);
  }

  async copy(sourceZoneId, targetZoneId, sourceDomain, targetDomain, dryRun = false, options = {}) {
    this.logger.info('Copying Workers routes...');
    
    const { duplicateHandling = 'skip' } = options;
    
    try {
      const routes = await this.client.getWorkerRoutes(sourceZoneId);
      
      this.logger.info(`Found ${routes.length} Workers routes to copy`);

      let processedCount = 0;
      let skippedCount = 0;
      let updatedCount = 0;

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

        // Check for existing worker routes
        const checkResult = await this.duplicateHandler.checkWorkerRoute(targetZoneId, newRoute);
        const decision = this.duplicateHandler.handleDuplicate('Workers route', checkResult, duplicateHandling);

        if (dryRun) {
          if (decision.proceed) {
            const actionText = decision.action === 'update' ? 'update' : 'create';
            this.logger.dryRun(`Would ${actionText} Workers route: ${newPattern} -> ${route.script || 'disabled'}`);
          } else {
            this.logger.dryRun(`Would skip Workers route: ${newPattern} (already exists)`);
            skippedCount++;
          }
        } else {
          if (decision.proceed) {
            try {
              if (decision.action === 'update' && decision.existingId) {
                // Update existing worker route
                await this.client.updateWorkerRoute(targetZoneId, decision.existingId, newRoute);
                this.logger.success(`Updated Workers route: ${newPattern}`);
                updatedCount++;
              } else {
                // Create new worker route
                await this.client.createWorkerRoute(targetZoneId, newRoute);
                this.logger.success(`Created Workers route: ${newPattern}`);
                processedCount++;
              }
            } catch (error) {
              this.logger.error(`Failed to ${decision.action} Workers route: ${error.message}`);
            }
          } else {
            skippedCount++;
          }
        }
      }

      // Summary
      if (!dryRun && (processedCount > 0 || skippedCount > 0 || updatedCount > 0)) {
        this.logger.info(`Workers Routes Summary: ${processedCount} created, ${updatedCount} updated, ${skippedCount} skipped`);
      }
    } catch (error) {
      this.logger.error(`Failed to copy Workers routes: ${error.message}`);
      throw error;
    }
  }
}