import { IsOptional, IsString, IsUUID } from 'class-validator';

export class StartCallDto {
  @IsUUID()
  leadId!: string;

  @IsOptional()
  @IsString()
  humanTransferNumber?: string;
}
