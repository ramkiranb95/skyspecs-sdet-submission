import { Body, Controller, Delete, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { TurbinesService } from './turbines.service';
import { CreateTurbineDto } from './dto/create-turbine.dto';
import { UpdateTurbineDto } from './dto/update-turbine.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@ApiTags('turbines')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('turbines')
export class TurbinesController {
  constructor(private readonly turbinesService: TurbinesService) {}

  @Get()
  @ApiOperation({ summary: 'List all turbines' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll() {
    return this.turbinesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get turbine by id' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Param('id') id: string) {
    return this.turbinesService.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create turbine' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  create(@Body() dto: CreateTurbineDto) {
    return this.turbinesService.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update turbine' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  update(@Param('id') id: string, @Body() dto: UpdateTurbineDto) {
    return this.turbinesService.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete turbine' })
  @Roles(ROLES.ADMIN)
  remove(@Param('id') id: string) {
    return this.turbinesService.remove(id);
  }
}
