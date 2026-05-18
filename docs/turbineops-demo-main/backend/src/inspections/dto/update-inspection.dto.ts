import { InputType } from '@nestjs/graphql';
import { PartialType } from '@nestjs/graphql';
import { CreateInspectionDto } from './create-inspection.dto';

@InputType()
export class UpdateInspectionDto extends PartialType(CreateInspectionDto) {}
