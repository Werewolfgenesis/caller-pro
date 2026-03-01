import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProvidersModule } from '../providers/providers.module';
import { StateMachineModule } from '../state-machine/state-machine.module';
import { SupabaseModule } from '../supabase/supabase.module';
import { CallsController } from './calls.controller';
import { CallsService } from './calls.service';

@Module({
  imports: [AuthModule, SupabaseModule, ProvidersModule, StateMachineModule],
  controllers: [CallsController],
  providers: [CallsService],
})
export class CallsModule {}
