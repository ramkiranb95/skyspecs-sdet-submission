import { InputType } from '@nestjs/graphql';
import { PartialType } from '@nestjs/graphql';
import { CreateTurbineDto } from './create-turbine.dto';

@InputType()
export class UpdateTurbineDto extends PartialType(CreateTurbineDto) {}
