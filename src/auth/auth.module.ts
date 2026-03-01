import { Module } from '@nestjs/common';
import { JwtSupabaseGuard } from './jwt-supabase.guard';

@Module({
  providers: [JwtSupabaseGuard],
  exports: [JwtSupabaseGuard],
})
export class AuthModule {}
