import { ObjectType, Field, ID, registerEnumType } from '@nestjs/graphql';
import { DataSource } from '@prisma/client';
import { TurbineEntity } from '../../turbines/entities/turbine.entity';

registerEnumType(DataSource, { name: 'DataSource' });

@ObjectType()
export class InspectionEntity {
  @Field(() => ID)
  id!: string;

  @Field()
  date!: Date;

  @Field({ nullable: true })
  inspectorName?: string;

  @Field(() => DataSource)
  dataSource!: DataSource;

  @Field({ nullable: true })
  rawPackageUrl?: string;

  @Field()
  turbineId!: string;

  @Field(() => TurbineEntity, { nullable: true })
  turbine?: TurbineEntity;

  @Field()
  createdAt!: Date;
}
