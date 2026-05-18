import { Resolver, Query, Mutation, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { TurbinesService } from './turbines.service';
import { TurbineEntity } from './entities/turbine.entity';
import { CreateTurbineDto } from './dto/create-turbine.dto';
import { UpdateTurbineDto } from './dto/update-turbine.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { ROLES } from '../common/constants';

@Resolver(() => TurbineEntity)
@UseGuards(JwtAuthGuard, RolesGuard)
export class TurbinesResolver {
  constructor(private readonly turbinesService: TurbinesService) {}

  @Query(() => [TurbineEntity], { name: 'turbines' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findAll() {
    return this.turbinesService.findAll();
  }

  @Query(() => TurbineEntity, { name: 'turbine' })
  @Roles(ROLES.ADMIN, ROLES.ENGINEER, ROLES.VIEWER)
  findOne(@Args('id', { type: () => ID }) id: string) {
    return this.turbinesService.findOne(id);
  }

  @Mutation(() => TurbineEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  createTurbine(@Args('input') input: CreateTurbineDto) {
    return this.turbinesService.create(input);
  }

  @Mutation(() => TurbineEntity)
  @Roles(ROLES.ADMIN, ROLES.ENGINEER)
  updateTurbine(
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateTurbineDto,
  ) {
    return this.turbinesService.update(id, input);
  }

  @Mutation(() => Boolean)
  @Roles(ROLES.ADMIN)
  deleteTurbine(@Args('id', { type: () => ID }) id: string) {
    return this.turbinesService.remove(id);
  }
}
