import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GraphQLModule } from '@nestjs/graphql';
import { ApolloDriver, ApolloDriverConfig } from '@nestjs/apollo';
import { join } from 'path';
import { PrismaModule } from './prisma/prisma.module';
import { MongoModule } from './mongo/mongo.module';
import { AuthModule } from './auth/auth.module';
import { TurbinesModule } from './turbines/turbines.module';
import { InspectionsModule } from './inspections/inspections.module';
import { FindingsModule } from './findings/findings.module';
import { RepairPlansModule } from './repair-plans/repair-plans.module';
import { HealthController } from './health.controller';
import { HealthResolver } from './health.resolver';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),

    GraphQLModule.forRoot<ApolloDriverConfig>({
      driver: ApolloDriver,
      autoSchemaFile: join(process.cwd(), 'src/graphql/schema.gql'),
      sortSchema: true,
      playground: true,
      context: ({ req }: { req: Request }) => ({ req }),
    }),

    PrismaModule,
    MongoModule,
    AuthModule,
    TurbinesModule,
    InspectionsModule,
    FindingsModule,
    RepairPlansModule,
  ],
  controllers: [HealthController],
  providers: [HealthResolver],
})
export class AppModule {}
