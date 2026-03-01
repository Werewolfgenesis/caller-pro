import { Injectable, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  CallSessionInsert,
  CallSessionRow,
  CallSessionUpdate,
  LeadRow,
  ProfileRow,
  TranscriptLineInsert,
} from './supabase.types';

@Injectable()
export class SupabaseService {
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

  async getProfileByUserId(userId: string): Promise<ProfileRow | null> {
    const { data, error } = await this.client
      .from('profiles')
      .select('user_id, organization_id, role, full_name')
      .eq('user_id', userId)
      .maybeSingle<ProfileRow>();

    if (error) {
      throw new InternalServerErrorException(`Failed to read profiles: ${error.message}`);
    }
    return data ?? null;
  }

  async getLeadForOrganization(leadId: string, orgId: string): Promise<LeadRow | null> {
    const { data, error } = await this.client
      .from('leads')
      .select('*')
      .eq('id', leadId)
      .eq('organization_id', orgId)
      .maybeSingle<LeadRow>();

    if (error) {
      throw new InternalServerErrorException(`Failed to read leads: ${error.message}`);
    }
    return data ?? null;
  }

  async createCallSession(input: CallSessionInsert): Promise<CallSessionRow> {
    const { data, error } = await this.client
      .from('call_sessions')
      .insert(input)
      .select('*')
      .single<CallSessionRow>();

    if (error || !data) {
      throw new InternalServerErrorException(
        `Failed to create call session: ${error?.message ?? 'Unknown error'}`,
      );
    }
    return data;
  }

  async getCallSessionForOrg(callSessionId: string, orgId: string): Promise<CallSessionRow | null> {
    const { data, error } = await this.client
      .from('call_sessions')
      .select('*')
      .eq('id', callSessionId)
      .eq('organization_id', orgId)
      .maybeSingle<CallSessionRow>();

    if (error) {
      throw new InternalServerErrorException(
        `Failed to read call session: ${error.message}`,
      );
    }
    return data ?? null;
  }

  async getCallSessionById(callSessionId: string): Promise<CallSessionRow | null> {
    const { data, error } = await this.client
      .from('call_sessions')
      .select('*')
      .eq('id', callSessionId)
      .maybeSingle<CallSessionRow>();

    if (error) {
      throw new InternalServerErrorException(
        `Failed to read call session by id: ${error.message}`,
      );
    }
    return data ?? null;
  }

  async updateCallSessionForOrg(
    callSessionId: string,
    orgId: string,
    patch: CallSessionUpdate,
  ): Promise<void> {
    const { error } = await this.client
      .from('call_sessions')
      .update(patch)
      .eq('id', callSessionId)
      .eq('organization_id', orgId);

    if (error) {
      throw new InternalServerErrorException(
        `Failed to update call session: ${error.message}`,
      );
    }
  }

  async updateCallSessionById(callSessionId: string, patch: CallSessionUpdate): Promise<void> {
    const { error } = await this.client
      .from('call_sessions')
      .update(patch)
      .eq('id', callSessionId);

    if (error) {
      throw new InternalServerErrorException(
        `Failed to update call session by id: ${error.message}`,
      );
    }
  }

  async insertTranscriptLine(input: TranscriptLineInsert): Promise<void> {
    const payload = {
      ...input,
      created_at: input.created_at ?? new Date().toISOString(),
    };

    const { error } = await this.client.from('transcript_lines').insert(payload);
    if (error) {
      throw new InternalServerErrorException(
        `Failed to insert transcript line: ${error.message}`,
      );
    }
  }

  private getRequiredEnv(key: string): string {
    const value = this.configService.get<string>(key);
    if (!value) {
      throw new InternalServerErrorException(`Missing required env var: ${key}`);
    }
    return value;
  }
}
