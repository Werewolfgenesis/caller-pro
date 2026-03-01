import { Injectable, Logger } from '@nestjs/common';
import { CallRepositoryService } from './call-repository.service';
import { CallState, CallStatus } from './call-types';
import { StateMachineService } from './state-machine.service';

@Injectable()
export class SimulationService {
  private readonly logger = new Logger(SimulationService.name);
  private readonly timers = new Map<string, NodeJS.Timeout[]>();

  constructor(
    private readonly repo: CallRepositoryService,
    private readonly stateMachine: StateMachineService,
  ) {}

  async start(callSessionId: string, organizationId: string): Promise<void> {
    const call = await this.repo.getCallOrThrow(callSessionId, organizationId);
    await this.stateMachine.runBotFlowUntilUserNeeded(call);

    const awarenessAnswers = ['Да, каза ми, че ще звъннете.', 'Не, не е споменавал.'];
    const scheduleAnswers = [
      'вторник 16:00',
      'не ми е удобно, по-късно',
      'ще говоря с петър първо',
      'четвъртък 11:00',
    ];

    const timers: NodeJS.Timeout[] = [];
    timers.push(
      setTimeout(() => {
        void this.simulateUserTurn(callSessionId, organizationId, awarenessAnswers);
      }, 1500),
    );
    timers.push(
      setTimeout(() => {
        void this.simulateUserTurn(callSessionId, organizationId, scheduleAnswers);
      }, 4500),
    );
    timers.push(
      setTimeout(() => {
        void this.simulateUserTurn(callSessionId, organizationId, ['утре 15:30', 'става']);
      }, 8000),
    );

    this.timers.set(callSessionId, timers);
  }

  cancel(callSessionId: string): void {
    const timers = this.timers.get(callSessionId);
    if (!timers) {
      return;
    }
    timers.forEach((timer) => clearTimeout(timer));
    this.timers.delete(callSessionId);
    this.stateMachine.clearInMemoryState(callSessionId);
  }

  private async simulateUserTurn(
    callSessionId: string,
    organizationId: string,
    variants: string[],
  ): Promise<void> {
    try {
      const call = await this.repo.getCallOrThrow(callSessionId, organizationId);
      if (call.status === CallStatus.ENDED || call.current_state === CallState.END) {
        this.cancel(callSessionId);
        return;
      }

      const text = this.pick(variants, callSessionId + call.current_state);
      await this.stateMachine.handleUserMessage(call, text);
    } catch (error) {
      this.logger.warn(
        `Simulation step failed for call ${callSessionId}: ${(error as Error).message}`,
      );
    }
  }

  private pick(variants: string[], seedInput: string): string {
    let hash = 0;
    for (let i = 0; i < seedInput.length; i += 1) {
      hash = (hash << 5) - hash + seedInput.charCodeAt(i);
      hash |= 0;
    }
    return variants[Math.abs(hash) % variants.length] ?? variants[0];
  }
}
