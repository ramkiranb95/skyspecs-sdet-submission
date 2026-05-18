import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { InspectionsService } from './inspections.service';
import { InspectionEntity } from './entities/inspection.entity';
import { CreateInspectionDto } from './dto/create-inspection.dto';
import { UpdateInspectionDto } from './dto/update-inspection.dto';
import { FilterInspectionDto } from './dto/filter-inspection.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@Resolver(() => InspectionEntity)
@UseGuards(JwtAuthGuard, RolesGuard)
export class InspectionsResolver {
  constructor(private readonly inspectionsService: InspectionsService) {}

  @Query(() => [InspectionEntity], { name: 'inspections' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll(@Args('filter', { nullable: true }) filter?: FilterInspectionDto) {
    return this.inspectionsService.findAll(filter);
  }

  @Query(() => InspectionEntity, { name: 'inspection' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Args('id', { type: () => ID }) id: string) {
    return this.inspectionsService.findOne(id);
  }

  @Mutation(() => InspectionEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  createInspection(@Args('input') input: CreateInspectionDto) {
    return this.inspectionsService.create(input);
  }

  @Mutation(() => InspectionEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  updateInspection(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateInspectionDto,
  ) {
    return this.inspectionsService.update(id, input);
  }

  @Mutation(() => Boolean)
  @Roles(ROLES.ADMIN)
  deleteInspection(@Args('id', { type: () => ID }) id: string) {
    return this.inspectionsService.remove(id);
  }
}
