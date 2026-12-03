import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApplicationErrors } from '../common/errors/application-error';
import { Fan } from './entities/fan.entity';

@Injectable()
export class FansService {
  constructor(@InjectRepository(Fan) private readonly fans: Repository<Fan>) {}

  async create(userId: number): Promise<Fan> {
    try {
      await this.fans.insert({ userId: String(userId), isActive: true });
    } catch (error: unknown) {
      if (ApplicationErrors.isDuplicateKeyViolation(error)) {
        throw ApplicationErrors.conflict('Fan already exists for this user');
      }
      throw error;
    }
    return this.findOwn(userId);
  }

  async findOwn(userId: number): Promise<Fan> {
    const fan = await this.fans.findOneBy({ userId: String(userId) });
    if (!fan) throw ApplicationErrors.notFound('Fan not found for this user');
    return fan;
  }

  async setActive(userId: number, isActive: boolean): Promise<Fan> {
    const fan = await this.findOwn(userId);
    fan.isActive = isActive;
    return this.fans.save(fan);
  }
}
