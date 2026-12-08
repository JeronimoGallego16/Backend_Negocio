import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';

@Injectable()
export class MatchStateEvents extends EventEmitter {
  changed(matchId: number, state: string): void {
    this.emit('changed', matchId, state);
  }
}
