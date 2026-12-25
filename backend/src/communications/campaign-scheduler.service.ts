import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { clone, patchAppRows, store, syncAppStoreFromDatabase } from '../data/data-app-store.js';
import type { Row } from '../data/mock-store.js';
import { PlatformPersistenceService } from '../database/platform-persistence.service.js';
import { PrismaService } from '../database/prisma.service.js';
import { CommunicationsService } from './communications.service.js';
import { campaignAudienceValues, dispatchCampaignSchema, type CampaignAudience } from './dto/communications.dto.js';

const CHECK_INTERVAL_MS = 60 * 1000;
/** An older deadline is left alone: nobody wants last month's announcement today. */
const MAX_DELAY_MS = 24 * 60 * 60 * 1000;

const AUDIENCE_LABELS: Record<string, CampaignAudience> = {
  'Tous les utilisateurs': 'all_users',
  'Tous les apprenants': 'all_apprenants',
  'Clients actifs': 'active_clients',
  'Porteurs de projet': 'project_holders',
  'Prestataires vérifiés': 'verified_providers',
};

export function campaignAudience(target: unknown): CampaignAudience | null {
  const value = String(target ?? '').trim();
  return AUDIENCE_LABELS[value] ?? campaignAudienceValues.find((audience) => audience === value) ?? null;
}

export function isCampaignDue(campaign: Row, now: Date) {
  if (campaign.status !== 'scheduled') return false;
  const late = now.getTime() - new Date(String(campaign.scheduledDate ?? '')).getTime();
  return late >= 0 && late <= MAX_DELAY_MS;
}

/** Sends the scheduled campaigns once their date is reached. */
@Injectable()
export class CampaignSchedulerService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CampaignSchedulerService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly platformPersistenceService: PlatformPersistenceService,
    private readonly communicationsService: CommunicationsService,
  ) {}

  onApplicationBootstrap() {
    const enabled = process.env.CAMPAIGN_SCHEDULER === 'true'
      || (process.env.CAMPAIGN_SCHEDULER !== 'false' && process.env.NODE_ENV === 'production');
    if (!enabled) return;
    this.timer = setInterval(() => void this.sendDueCampaigns(), CHECK_INTERVAL_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async sendDueCampaigns(now = new Date()) {
    if (this.running) return { sent: 0 };
    this.running = true;
    let sent = 0;
    try {
      await syncAppStoreFromDatabase(this.prisma);
      for (const campaign of (store.admin_campaigns ?? []).filter((row) => isCampaignDue(row, now)).map(clone)) {
        const payload = dispatchCampaignSchema.safeParse({ ...campaign, target: campaignAudience(campaign.target) });
        if (!payload.success) {
          await this.save(campaign, { status: 'draft' });
          this.logger.warn(`Campaign ${String(campaign.id)} is incomplete and went back to draft.`);
          continue;
        }
        // Recorded first: a restart in the middle never sends the same campaign twice.
        await this.save(campaign, { status: 'sent' });
        const result = await this.communicationsService.dispatchCampaign({ id: 'system', role: 'admin' }, payload.data);
        await this.save(campaign, { sentCount: result.recipients });
        sent += 1;
      }
    } catch (error) {
      this.logger.warn(`Scheduled campaigns failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
    return { sent };
  }

  private async save(campaign: Row, patch: Row) {
    const updated = patchAppRows('admin_campaigns', (row) => String(row.id) === String(campaign.id), patch);
    await this.platformPersistenceService.persistRows({ admin_campaigns: updated }, {
      actorId: 'system',
      reason: 'admin:campaigns:scheduled',
      beforeRowsByTable: { admin_campaigns: [campaign] },
      afterRowsByTable: { admin_campaigns: updated },
    });
  }
}
