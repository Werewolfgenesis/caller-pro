import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { JwtSupabaseGuard } from '../auth/jwt-supabase.guard';
import { BookMeetingDto } from './dto/book-meeting.dto';
import { StartCallDto } from './dto/start-call.dto';
import { UserMessageDto } from './dto/user-message.dto';
import { CallsService } from './calls.service';

@UseGuards(JwtSupabaseGuard)
@Controller('v1/calls')
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Post('start')
  start(
    @Req() req: Request,
    @Body() dto: StartCallDto,
    @Query('simulate') simulate?: string,
  ): Promise<{ callSessionId: string }> {
    return this.callsService.startCall(req.authContext!, dto.leadId, simulate);
  }

  @Post(':id/takeover')
  takeover(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ ok: true }> {
    return this.callsService.takeover(req.authContext!, id);
  }

  @Post(':id/end')
  end(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
  ): Promise<{ ok: true }> {
    return this.callsService.end(req.authContext!, id);
  }

  @Post(':id/book-meeting')
  bookMeeting(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: BookMeetingDto,
  ): Promise<{ ok: true }> {
    return this.callsService.bookMeeting(req.authContext!, id, dto);
  }

  @Post(':id/user-message')
  userMessage(
    @Req() req: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() dto: UserMessageDto,
  ): Promise<{ ok: true }> {
    return this.callsService.userMessage(req.authContext!, id, dto.text);
  }
}
