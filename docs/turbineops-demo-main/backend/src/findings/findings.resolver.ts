import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { FindingsService } from './findings.service';
import { FindingEntity } from './entities/finding.entity';
import { CreateFindingDto } from './dto/create-finding.dto';
import { UpdateFindingDto } from './dto/update-finding.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@Resolver(() => FindingEntity)
@UseGuards(JwtAuthGuard, RolesGuard)
export class FindingsResolver {
  constructor(private readonly findingsService: FindingsService) {}

  @Query(() => [FindingEntity], { name: 'findings' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll(
    @Args('inspectionId', { type: () => ID }) inspectionId: string,
    @Args('search', { nullable: true }) search?: string,
  ) {
    return this.findingsService.findAllByInspection(inspectionId, search);
  }

  @Mutation(() => FindingEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  createFinding(@Args('input') input: CreateFindingDto) {
    return this.findingsService.create(input);
  }

  @Mutation(() => FindingEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  updateFinding(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateFindingDto,
  ) {
    return this.findingsService.update(id, input);
  }

  @Mutation(() => Boolean)
  @Roles(ROLES.ADMIN)
  deleteFinding(@Args('id', { type: () => ID }) id: string) {
    return this.findingsService.remove(id);
  }
}
