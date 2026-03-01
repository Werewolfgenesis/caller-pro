import { IsISO8601, IsString } from 'class-validator';

export class BookMeetingDto {
  @IsISO8601()
  meetingStart!: string;

  @IsISO8601()
  meetingEnd!: string;

  @IsString()
  meetingLocation!: string;
}
