import { InputType } from '@nestjs/graphql';
import { PartialType } from '@nestjs/graphql';
import { CreateFindingDto } from './create-finding.dto';

@InputType()
export class UpdateFindingDto extends PartialType(CreateFindingDto) {}
