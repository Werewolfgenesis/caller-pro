import { IsDateString, IsString, MaxLength } from 'class-validator';

export class BookMeetingDto {
  @IsDateString()
  meetingStart!: string;

  @IsDateString()
  meetingEnd!: string;

  @IsString()
  @MaxLength(255)
  meetingLocation!: string;
}
