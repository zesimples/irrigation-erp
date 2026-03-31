import { Module } from '@nestjs/common';
import { StateMachineController } from './state-machine.controller';
import { StateMachineService } from './state-machine.service';

@Module({
  providers: [StateMachineService],
  controllers: [StateMachineController],
  exports: [StateMachineService],
})
export class StateMachineModule {}
