import { Body, Controller, Get, Param, ParseIntPipe, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { InternalServiceGuard } from '../internal-admin/internal-service.guard';
import { SupportService } from './support.service';

class MessageBody {
  @IsString() @Matches(/^[\s\S]*\S[\s\S]*$/) @MaxLength(1500) text: string;
  @IsString() @Matches(/^[a-zA-Z0-9_-]{8,64}$/) key: string;
}

class RatingBody {
  @IsOptional() @IsInt() @Min(1) @Max(5) rating?: number;
}

class StaffReplyBody {
  @IsString() @Matches(/^[\s\S]*\S[\s\S]*$/) @MaxLength(1500) text: string;
}

@Controller('api/customer/me/support')
@UseGuards(JwtAuthGuard)
export class CustomerSupportController {
  constructor(private readonly support: SupportService) {}
  @Get() list(@Req() req: { user: { sub: number } }) { return this.support.list(req.user.sub); }
  @Get(':id') get(@Req() req: { user: { sub: number } }, @Param('id', ParseIntPipe) id: number) { return this.support.get(req.user.sub, id); }
  @Post() create(@Req() req: { user: { sub: number } }, @Body() body: MessageBody) { return this.support.create(req.user.sub, body); }
  @Post(':id/messages') send(@Req() req: { user: { sub: number } }, @Param('id', ParseIntPipe) id: number, @Body() body: MessageBody) {
    return this.support.send(req.user.sub, id, body);
  }
  @Post(':id/visit') visit(@Req() req: { user: { sub: number } }, @Param('id', ParseIntPipe) id: number) { return this.support.visit(req.user.sub, id); }
  @Post(':id/resolve') resolve(@Req() req: { user: { sub: number } }, @Param('id', ParseIntPipe) id: number, @Body() body: RatingBody) {
    return this.support.resolve(req.user.sub, id, body.rating);
  }
}

@Controller('internal/admin/support')
@UseGuards(InternalServiceGuard)
export class InternalSupportController {
  constructor(private readonly support: SupportService) {}
  @Get() list() { return this.support.queue(); }
  @Get(':id') get(@Param('id', ParseIntPipe) id: number) { return this.support.fieldTicket(id); }
  @Post(':id/reply') reply(@Param('id', ParseIntPipe) id: number, @Body() body: StaffReplyBody) { return this.support.staffReply(id, body.text); }
}
