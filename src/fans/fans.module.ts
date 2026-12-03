import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Fan } from './entities/fan.entity';
import { FansController } from './fans.controller';
import { FansService } from './fans.service';

@Module({
  imports: [TypeOrmModule.forFeature([Fan])],
  controllers: [FansController],
  providers: [FansService],
  exports: [FansService],
})
export class FansModule {}
