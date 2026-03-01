import {
  BadRequestException,
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Request } from 'express';
import { SupabaseJwtGuard } from '../auth/supabase-jwt.guard';
import { CallsService } from './calls.service';
import { BookMeetingDto } from './dto/book-meeting.dto';
import { MockUserSaysDto } from './dto/mock-user-says.dto';
import { StartCallDto } from './dto/start-call.dto';
import { TakeoverDto } from './dto/takeover.dto';

@UseGuards(SupabaseJwtGuard)
@Controller('v1/calls')
export class CallsController {
  constructor(private readonly callsService: CallsService) {}

  @Post('start')
  start(@Req() request: Request, @Body() body: StartCallDto): Promise<{ callSessionId: string }> {
    if (!request.user) {
      throw new BadRequestException('Authenticated user is missing on request');
    }
    return this.callsService.start(request.user, body);
  }

  @Post(':callSessionId/takeover')
  takeover(
    @Req() request: Request,
    @Param('callSessionId', new ParseUUIDPipe()) callSessionId: string,
    @Body() body: TakeoverDto,
  ): Promise<{ ok: true }> {
    if (!request.user) {
      throw new BadRequestException('Authenticated user is missing on request');
    }
    return this.callsService.takeover(request.user, callSessionId, body);
  }

  @Post(':callSessionId/end')
  end(
    @Req() request: Request,
    @Param('callSessionId', new ParseUUIDPipe()) callSessionId: string,
  ): Promise<{ ok: true }> {
    if (!request.user) {
      throw new BadRequestException('Authenticated user is missing on request');
    }
    return this.callsService.end(request.user, callSessionId);
  }

  @Post(':callSessionId/book-meeting')
  bookMeeting(
    @Req() request: Request,
    @Param('callSessionId', new ParseUUIDPipe()) callSessionId: string,
    @Body() body: BookMeetingDto,
  ): Promise<{ ok: true }> {
    if (!request.user) {
      throw new BadRequestException('Authenticated user is missing on request');
    }
    return this.callsService.bookMeeting(request.user, callSessionId, body);
  }

  @Post(':callSessionId/mock-user-says')
  mockUserSays(
    @Req() request: Request,
    @Param('callSessionId', new ParseUUIDPipe()) callSessionId: string,
    @Body() body: MockUserSaysDto,
  ): Promise<{ ok: true }> {
    if (!request.user) {
      throw new BadRequestException('Authenticated user is missing on request');
    }
    return this.callsService.mockUserSays(request.user, callSessionId, body.text);
  }
}
