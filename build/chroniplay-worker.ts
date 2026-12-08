import handler from 'vinext/server/fetch-handler';
import { pruneEngagement } from '../server/engagement-retention';
import { runSalaries } from '../server/commerce-salary';
import { runRent } from '../server/estate-core';

export default {
  fetch: handler.fetch,
  async scheduled(controller: ScheduledController, env: Cloudflare.Env) {
    if (!env.DB) throw new Error('D1 binding is required for engagement retention.');
    await pruneEngagement(env.DB, controller.scheduledTime);
    // Startkapital und Monatsgehalt aus Ressourcen; idempotent je Figur und Monat.
    await runSalaries(env.DB, controller.scheduledTime);
    await runRent(env.DB, controller.scheduledTime);
  },
};
