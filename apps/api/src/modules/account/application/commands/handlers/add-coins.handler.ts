import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { EventStoreService } from '../../../../cqrs/services/event-store.service';
import { AddCoinsCommand } from '../../commands/account.commands';
import { BaseAccountCommandHandler } from './base-account-command.handler';

@CommandHandler(AddCoinsCommand)
export class AddCoinsHandler extends BaseAccountCommandHandler implements ICommandHandler<AddCoinsCommand> {
  constructor(eventStore: EventStoreService) {
    super(eventStore);
  }

  async execute(command: AddCoinsCommand): Promise<void> {
    const { accountId, amount } = command;

    const aggregate = await this.loadAggregate(accountId);
    aggregate.addCoins({ accountId, amount });
    await this.saveAggregate(accountId, aggregate);
  }
}
