import { IsOptional, IsString } from 'class-validator';

export class TakeoverDto {
  @IsOptional()
  @IsString()
  destination?: string;
}
