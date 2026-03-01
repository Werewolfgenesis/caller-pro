import { IsUUID } from 'class-validator';

export class StartCallDto {
  @IsUUID()
  leadId!: string;
}
