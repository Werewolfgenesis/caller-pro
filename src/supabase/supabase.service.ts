import {
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SupabaseClient, createClient } from '@supabase/supabase-js';

export interface ProfileRow {
  organization_id: string;
  role: string | null;
}

@Injectable()
export class SupabaseService {
  private readonly logger = new Logger(SupabaseService.name);
  private readonly client: SupabaseClient;

  constructor(private readonly configService: ConfigService) {
    const supabaseUrl = this.getRequiredEnv('SUPABASE_URL');
    const serviceRoleKey = this.getRequiredEnv('SUPABASE_SERVICE_ROLE_KEY');

    this.client = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  get adminClient(): SupabaseClient {
    return this.client;
  }

  async getProfileByUserId(userId: string): Promise<ProfileRow | null> {
    const byId = await this.client
      .from('profiles')
      .select('organization_id, role')
      .eq('id', userId)
      .maybeSingle();

    if (byId.error) {
      this.logger.warn(`profiles lookup by id failed for user ${userId}`);
    }

    if (byId.data) {
      return byId.data as ProfileRow;
    }

    const byUserId = await this.client
      .from('profiles')
      .select('organization_id, role')
      .eq('user_id', userId)
      .maybeSingle();

    if (byUserId.error) {
      this.logger.warn(`profiles lookup by user_id failed for user ${userId}`);
      return null;
    }

    return (byUserId.data as ProfileRow | null) ?? null;
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new InternalServerErrorException(
        `Missing required environment variable: ${key}`,
      );
    }
    return value;
  }
}
