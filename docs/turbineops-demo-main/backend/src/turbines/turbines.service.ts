import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTurbineDto } from './dto/create-turbine.dto';
import { UpdateTurbineDto } from './dto/update-turbine.dto';

@Injectable()
export class TurbinesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.turbine.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async findOne(id: string) {
    const turbine = await this.prisma.turbine.findUnique({ where: { id } });
    if (!turbine) throw new NotFoundException(`Turbine ${id} not found`);
    return turbine;
  }

  async create(dto: CreateTurbineDto) {
    const existing = await this.prisma.turbine.findFirst({ where: { name: dto.name } });
    if (existing) throw new ConflictException(`Turbine with name "${dto.name}" already exists`);
    return this.prisma.turbine.create({ data: dto });
  }

  async update(id: string, dto: UpdateTurbineDto) {
    await this.findOne(id);
    return this.prisma.turbine.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.turbine.delete({ where: { id } });
    return true;
  }
}
