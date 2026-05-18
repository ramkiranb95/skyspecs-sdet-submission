import { ObjectType, Field, ID, Float, registerEnumType } from '@nestjs/graphql';
import { Priority } from '@prisma/client';

registerEnumType(Priority, { name: 'Priority' });

@ObjectType()
export class RepairPlanEntity {
  @Field(() => ID)
  id!: string;

  @Field()
  inspectionId!: string;

  @Field(() => Priority)
  priority!: Priority;

  @Field(() => Float)
  totalEstimatedCost!: number;

  @Field()
  createdAt!: Date;
}
