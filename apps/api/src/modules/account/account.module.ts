import { Module } from '@nestjs/common';
import { AppCqrsModule } from '../cqrs/cqrs.module';
// Command Handlers
import { AddCoinsHandler } from './application/commands/handlers/add-coins.handler';
import { DeductCoinsHandler } from './application/commands/handlers/deduct-coins.handler';
import { TransferCoinsHandler } from './application/commands/handlers/transfer-coins.handler';
// Query Handlers
import { GetAccountCoinsHandler } from './application/queries/handlers/get-account-coins.handler';
import { GetAccountEventsHandler } from './application/queries/handlers/get-account-events.handler';
import { AccountCommandController } from './presentation/controllers/account-command.controller';
import { AccountQueryController } from './presentation/controllers/account-query.controller';

const CommandHandlers = [AddCoinsHandler, DeductCoinsHandler, TransferCoinsHandler];

const QueryHandlers = [GetAccountCoinsHandler, GetAccountEventsHandler];

@Module({
  imports: [AppCqrsModule],
  controllers: [AccountQueryController, AccountCommandController],
  providers: [
    // Command and Query Handlers
    ...CommandHandlers,
    ...QueryHandlers,
  ],
  exports: [],
})
export class AccountModule {}
