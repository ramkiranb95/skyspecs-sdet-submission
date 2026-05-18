import { Resolver, Mutation, Query, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { RepairPlansService } from './repair-plans.service';
import { RepairPlanEntity } from './entities/repair-plan.entity';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@Resolver(() => RepairPlanEntity)
@UseGuards(JwtAuthGuard, RolesGuard)
export class RepairPlansResolver {
  constructor(private readonly repairPlansService: RepairPlansService) {}

  @Query(() => RepairPlanEntity, { name: 'repairPlan' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Args('inspectionId', { type: () => ID }) inspectionId: string) {
    return this.repairPlansService.findOne(inspectionId);
  }

  @Mutation(() => RepairPlanEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  generateRepairPlan(@Args('inspectionId', { type: () => ID }) inspectionId: string) {
    return this.repairPlansService.generate(inspectionId);
  }
}
