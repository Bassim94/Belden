import { Module } from '@nestjs/common';
import { OccupanciesController } from './occupancies.controller';

@Module({
  controllers: [OccupanciesController],
})
export class OccupanciesModule {}
