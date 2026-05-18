import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MongoService } from '../mongo/mongo.service';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateInspectionDto } from './dto/update-inspection.dto';
import { FilterInspectionDto } from './dto/filter-inspection.dto';

@Injectable()
export class InspectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mongo: MongoService,
  ) {}

  async findAll(filter?: FilterInspectionDto) {
    return this.prisma.inspection.findMany({
      where: {
        ...(filter?.turbineId && { turbineId: filter.turbineId }),
        ...(filter?.dataSource && { dataSource: filter.dataSource }),
        ...(filter?.dateFrom || filter?.dateTo
          ? {
              date: {
                ...(filter.dateFrom && { gte: new Date(filter.dateFrom) }),
                ...(filter.dateTo && { lte: new Date(filter.dateTo) }),
              },
            }
          : {}),
      },
      include: { turbine: true },
      orderBy: { date: 'desc' },
    });
  }

  async findOne(id: string) {
    const inspection = await this.prisma.inspection.findUnique({
      where: { id },
      include: { turbine: true, findings: true, repairPlan: true },
    });
    if (!inspection) throw new NotFoundException(`Inspection ${id} not found`);
    return inspection;
  }

  async create(dto: CreateInspectionDto) {
    const turbine = await this.prisma.turbine.findUnique({ where: { id: dto.turbineId } });
    if (!turbine) throw new NotFoundException(`Turbine ${dto.turbineId} not found`);

    const overlap = await this.prisma.inspection.findFirst({
      where: {
        turbineId: dto.turbineId,
        date: new Date(dto.date),
      },
    });
    if (overlap) {
      throw new ConflictException(
        `An inspection already exists for turbine "${turbine.name}" on ${dto.date}`,
      );
    }

    const inspection = await this.prisma.inspection.create({
      data: {
        date: new Date(dto.date),
        inspectorName: dto.inspectorName,
        dataSource: dto.dataSource,
        rawPackageUrl: dto.rawPackageUrl,
        turbineId: dto.turbineId,
      },
      include: { turbine: true },
    });

    await this.mongo.log({
      kind: 'INSPECTION_CREATED',
      inspectionId: inspection.id,
      turbineId: inspection.turbineId,
      payload: { dataSource: inspection.dataSource, date: inspection.date },
      at: new Date(),
    });

    return inspection;
  }

  async update(id: string, dto: UpdateInspectionDto) {
    await this.findOne(id);

    if (dto.turbineId || dto.date) {
      const inspection = await this.prisma.inspection.findUnique({ where: { id } });
      const targetTurbineId = dto.turbineId ?? inspection!.turbineId;
      const targetDate = dto.date ? new Date(dto.date) : inspection!.date;

      const overlap = await this.prisma.inspection.findFirst({
        where: {
          turbineId: targetTurbineId,
          date: targetDate,
          NOT: { id },
        },
      });
      if (overlap) {
        throw new ConflictException(
          `An inspection already exists for this turbine on that date`,
        );
      }
    }

    const updated = await this.prisma.inspection.update({
      where: { id },
      data: {
        ...(dto.date && { date: new Date(dto.date) }),
        ...(dto.inspectorName !== undefined && { inspectorName: dto.inspectorName }),
        ...(dto.dataSource && { dataSource: dto.dataSource }),
        ...(dto.rawPackageUrl !== undefined && { rawPackageUrl: dto.rawPackageUrl }),
        ...(dto.turbineId && { turbineId: dto.turbineId }),
      },
      include: { turbine: true },
    });

    await this.mongo.log({
      kind: 'INSPECTION_UPDATED',
      inspectionId: updated.id,
      turbineId: updated.turbineId,
      payload: { changes: dto },
      at: new Date(),
    });

    return updated;
  }

  async remove(id: string) {
    const inspection = await this.findOne(id);
    await this.prisma.inspection.delete({ where: { id } });

    await this.mongo.log({
      kind: 'INSPECTION_DELETED',
      inspectionId: id,
      turbineId: inspection.turbineId,
      at: new Date(),
    });

    return true;
  }
}
