import { Module } from '@nestjs/common';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';
import { CallRepositoryService } from './call-repository.service';
import { IntentClassifierService } from './intent-classifier.service';
import { ScriptService } from './script.service';
import { SimulationService } from './simulation.service';
import { StateMachineService } from './state-machine.service';

@Module({
  controllers: [CallsController],
  providers: [
    CallsService,
    CallRepositoryService,
    IntentClassifierService,
    ScriptService,
    StateMachineService,
    SimulationService,
  ],
})
export class CallsModule {}
