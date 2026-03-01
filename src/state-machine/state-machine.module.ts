import { Module } from '@nestjs/common';
import { IntentClassifierService } from './intent-classifier.service';
import { StateMachineService } from './state-machine.service';

@Module({
  providers: [IntentClassifierService, StateMachineService],
  exports: [IntentClassifierService, StateMachineService],
})
export class StateMachineModule {}
