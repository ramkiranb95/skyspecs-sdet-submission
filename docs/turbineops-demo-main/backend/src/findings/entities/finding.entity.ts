import { ObjectType, Field, ID, Float, Int } from '@nestjs/graphql';
import { FindingCategory } from '@prisma/client';

@ObjectType()
export class FindingEntity {
  @Field(() => ID)
  id!: string;

  @Field(() => FindingCategory)
  category!: FindingCategory;

  @Field(() => Int)
  severity!: number;

  @Field(() => Float)
  estimatedCost!: number;

  @Field({ nullable: true })
  notes?: string;

  @Field()
  inspectionId!: string;

  @Field()
  createdAt!: Date;
}
