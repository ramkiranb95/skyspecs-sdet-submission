import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { FindingsService } from './findings.service';
import { CreateFindingDto } from './dto/create-finding.dto';
import { UpdateFindingDto } from './dto/update-finding.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@ApiTags('findings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller()
export class FindingsController {
  constructor(private readonly findingsService: FindingsService) {}

  @Get('inspections/:inspectionId/findings')
  @ApiOperation({ summary: 'List findings for an inspection (text search on notes)' })
  @ApiQuery({ name: 'search', required: false })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll(@Param('inspectionId') inspectionId: string, @Query('search') search?: string) {
    return this.findingsService.findAllByInspection(inspectionId, search);
  }

  @Post('inspections/:inspectionId/findings')
  @ApiOperation({ summary: 'Add finding to inspection (enforces severity rule)' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  create(@Param('inspectionId') inspectionId: string, @Body() dto: CreateFindingDto) {
    return this.findingsService.create({ ...dto, inspectionId });
  }

  @Put('findings/:id')
  @ApiOperation({ summary: 'Update finding' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  update(@Param('id') id: string, @Body() dto: UpdateFindingDto) {
    return this.findingsService.update(id, dto);
  }

  @Delete('findings/:id')
  @ApiOperation({ summary: 'Delete finding' })
  @Roles(ROLES.ADMIN)
  remove(@Param('id') id: string) {
    return this.findingsService.remove(id);
  }
}
