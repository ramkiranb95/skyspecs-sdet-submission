import { Body, Controller, Delete, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InspectionsService } from './inspections.service';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateInspectionDto } from './dto/update-inspection.dto';
import { FilterInspectionDto } from './dto/filter-inspection.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@ApiTags('inspections')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inspections')
export class InspectionsController {
  constructor(private readonly inspectionsService: InspectionsService) {}

  @Get()
  @ApiOperation({ summary: 'List inspections with optional filters (date range, turbine, dataSource)' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll(@Query() filter: FilterInspectionDto) {
    return this.inspectionsService.findAll(filter);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get inspection by id (includes findings and repair plan)' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Param('id') id: string) {
    return this.inspectionsService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create inspection (rejects duplicate turbine + date)' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  create(@Body() dto: CreateInspectionDto) {
    return this.inspectionsService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update inspection' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  update(@Param('id') id: string, @Body() dto: UpdateInspectionDto) {
    return this.inspectionsService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete inspection' })
  @Roles(ROLES.ADMIN)
  remove(@Param('id') id: string) {
    return this.inspectionsService.remove(id);
  }
}
