import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ElevenLabsInstructionPayload,
  ElevenLabsTranscriptEvent,
} from './elevenlabs.types';

type TranscriptHandler = (event: ElevenLabsTranscriptEvent) => Promise<void>;

@Injectable()
export class ElevenLabsService {
  private readonly logger = new Logger(ElevenLabsService.name);
  private readonly activeSessions = new Set<string>();
  private transcriptHandler?: TranscriptHandler;

  constructor(private readonly configService: ConfigService) {}

  setTranscriptHandler(handler: TranscriptHandler): void {
    this.transcriptHandler = handler;
  }

  async startSession(callSessionId: string): Promise<void> {
    this.activeSessions.add(callSessionId);
    if (this.providerMode() === 'mock') {
      return;
    }

    const apiKey = this.configService.get<string>('ELEVENLABS_API_KEY');
    const agentId = this.configService.get<string>('ELEVENLABS_AGENT_ID');
    if (!apiKey || !agentId) {
      this.logger.warn('ElevenLabs credentials missing, running scaffold-only mode');
      return;
    }

    this.logger.log(
      `TODO: Open ElevenLabs realtime websocket for session ${callSessionId} and agent ${agentId}`,
    );
  }

  async stopSession(callSessionId: string): Promise<void> {
    this.activeSessions.delete(callSessionId);
    if (this.providerMode() === 'mock') {
      return;
    }
    this.logger.log(`TODO: Close ElevenLabs websocket for session ${callSessionId}`);
  }

  async sendInstruction(
    callSessionId: string,
    payload: ElevenLabsInstructionPayload,
  ): Promise<void> {
    if (!this.activeSessions.has(callSessionId)) {
      this.logger.warn(`Ignoring instruction for inactive session ${callSessionId}`);
      return;
    }
    if (this.providerMode() === 'mock') {
      return;
    }
    this.logger.debug(
      `TODO: send instruction to ElevenLabs for ${callSessionId}: ${payload.state}`,
    );
  }

  async ingestMockTranscript(callSessionId: string, text: string): Promise<void> {
    if (this.providerMode() !== 'mock') {
      throw new Error('Mock transcript ingestion is only allowed in mock mode');
    }
    if (!this.activeSessions.has(callSessionId)) {
      this.activeSessions.add(callSessionId);
    }
    await this.emitFinalTranscript({
      callSessionId,
      text,
      confidence: 0.99,
      isFinal: true,
    });
  }

  async emitFinalTranscript(event: ElevenLabsTranscriptEvent): Promise<void> {
    if (!event.isFinal || !this.transcriptHandler) {
      return;
    }
    await this.transcriptHandler(event);
  }

  private providerMode(): 'mock' | 'live' {
    return this.configService.get<string>('PROVIDER_MODE') === 'live' ? 'live' : 'mock';
  }
}
