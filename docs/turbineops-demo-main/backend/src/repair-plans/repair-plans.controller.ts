import { Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { RepairPlansService } from './repair-plans.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@ApiTags('repair-plans')
@Controller()
export class RepairPlansController {
  constructor(private readonly repairPlansService: RepairPlansService) {}

  @Get('events')
  @ApiOperation({ summary: 'SSE stream — fires plan_generated event when a repair plan is created' })
  sse(@Res() res: Response) {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    res.write('event: ping\ndata: ok\n\n');

    const send = (data: string) => res.write(`event: plan_generated\ndata: ${data}\n\n`);
    const unregister = this.repairPlansService.registerSseClient(send);

    res.on('close', () => unregister());
  }

  @Get('repair-plans')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'List all repair plans' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll() {
    return this.repairPlansService.findAll();
  }

  @Post('repair-plans/:inspectionId/generate')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Generate repair plan for an inspection (fires SSE event)' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  generate(@Param('inspectionId') inspectionId: string) {
    return this.repairPlansService.generate(inspectionId);
  }

  @Get('repair-plans/:inspectionId')
  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @ApiOperation({ summary: 'Get repair plan for an inspection' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Param('inspectionId') inspectionId: string) {
    return this.repairPlansService.findOne(inspectionId);
  }
}
